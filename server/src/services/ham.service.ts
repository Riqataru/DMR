import type { Asset, AssetStatus, DeviceType, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { ApiError } from '../lib/errors.js';
import type { z } from 'zod';
import type {
  checkInSchema,
  checkOutSchema,
  maintenanceSchema,
  RegisterAssetInput,
  statusChangeSchema,
  transferSchema,
} from '../lib/validators.js';
import { createAsset, getAsset, upsertUser } from './asset.service.js';
import { logEvent, nextAssetTag } from './assetEvents.service.js';

// ---------------------------------------------------------------------------
// Hardware Asset Management (HAM)
//  - lifecycle actions: register, check-out / check-in, transfer, status, dispose
//  - maintenance log (manual + completed REPAIR DMRs)
//  - finance: straight-line depreciation & book value
//  - warranty tracking and the HAM overview analytics
// ---------------------------------------------------------------------------

const DAY = 24 * 60 * 60 * 1000;
const YEAR = 365.25 * DAY;
export const WARRANTY_SOON_DAYS = 90;

type CheckOutInput = z.infer<typeof checkOutSchema>;
type CheckInInput = z.infer<typeof checkInSchema>;
type TransferInput = z.infer<typeof transferSchema>;
type StatusInput = z.infer<typeof statusChangeSchema>;
type MaintenanceInput = z.infer<typeof maintenanceSchema>;

// ---------------------------------------------------------------- finance --

export interface Depreciation {
  method: 'STRAIGHT_LINE';
  cost: number;
  salvage: number;
  lifeYears: number;
  ageYears: number;
  annual: number;
  accumulated: number;
  bookValue: number;
  percent: number; // 0..100 depreciated
  fullyDepreciated: boolean;
  schedule: { year: number; label: string; opening: number; depreciation: number; closing: number }[];
}

/** Straight-line depreciation from purchase date (null if cost/date unknown). */
export function depreciation(
  a: Pick<Asset, 'purchaseCost' | 'purchaseDate' | 'usefulLifeYears' | 'salvageValue'>,
  at = new Date(),
): Depreciation | null {
  if (a.purchaseCost == null || !a.purchaseDate) return null;
  const cost = a.purchaseCost;
  const salvage = Math.min(a.salvageValue ?? 0, cost);
  const lifeYears = a.usefulLifeYears ?? 4;
  const annual = (cost - salvage) / lifeYears;
  const ageYears = Math.max(0, (at.getTime() - new Date(a.purchaseDate).getTime()) / YEAR);
  const accumulated = Math.min(cost - salvage, annual * ageYears);
  const bookValue = cost - accumulated;
  const startYear = new Date(a.purchaseDate).getFullYear();
  const schedule = Array.from({ length: lifeYears }, (_, i) => {
    const opening = cost - annual * i;
    return { year: i + 1, label: String(startYear + i), opening, depreciation: annual, closing: opening - annual };
  });
  return {
    method: 'STRAIGHT_LINE',
    cost,
    salvage,
    lifeYears,
    ageYears: Math.round(ageYears * 100) / 100,
    annual,
    accumulated,
    bookValue,
    percent: cost - salvage > 0 ? Math.round((accumulated / (cost - salvage)) * 1000) / 10 : 100,
    fullyDepreciated: accumulated >= cost - salvage,
    schedule,
  };
}

export type WarrantyState = 'NONE' | 'ACTIVE' | 'EXPIRING' | 'EXPIRED';
export function warranty(a: Pick<Asset, 'warrantyExpiry'>, at = new Date()) {
  if (!a.warrantyExpiry) return { state: 'NONE' as WarrantyState, daysLeft: null as number | null };
  const daysLeft = Math.ceil((new Date(a.warrantyExpiry).getTime() - at.getTime()) / DAY);
  const state: WarrantyState = daysLeft < 0 ? 'EXPIRED' : daysLeft <= WARRANTY_SOON_DAYS ? 'EXPIRING' : 'ACTIVE';
  return { state, daysLeft };
}

// --------------------------------------------------------------- profile --

/** Asset 360°: specs + custody + maintenance + timeline + finance. */
export async function getAssetProfile(id: string) {
  const asset = await getAsset(id);
  const [assignments, maintenance, events, components] = await Promise.all([
    prisma.assetAssignment.findMany({ where: { assetId: id }, include: { user: true }, orderBy: { assignedAt: 'desc' } }),
    prisma.maintenanceLog.findMany({
      where: { assetId: id },
      include: { dmrRequest: { select: { id: true, requestNumber: true } } },
      orderBy: { performedAt: 'desc' },
    }),
    prisma.assetEvent.findMany({ where: { assetId: id }, orderBy: { at: 'desc' }, take: 200 }),
    prisma.asset.findMany({
      where: { parentId: id },
      select: { id: true, computerName: true, deviceType: true, model: true, serialNumber: true, status: true },
      orderBy: { computerName: 'asc' },
    }),
  ]);
  const maintenanceCost = maintenance.reduce((s, m) => s + (m.cost ?? 0), 0);
  return {
    asset,
    assignments,
    maintenance,
    events,
    components,
    finance: { depreciation: depreciation(asset), maintenanceCost },
    warranty: warranty(asset),
  };
}

// ---------------------------------------------------------------- actions --

/** Receive hardware into the register (default: IN_STOCK). The computer name
 *  is the visible identity; the internal tag column is auto-assigned. */
export async function registerAsset(input: RegisterAssetInput, by: string) {
  const assetTag = input.assetTag ?? (await nextAssetTag());
  return createAsset(
    { ...input, assetTag, computerName: input.computerName as string, status: input.status ?? (input.user ? 'ACTIVE' : 'IN_STOCK') },
    by,
    'Received into register',
  );
}

async function openAssignment(assetId: string) {
  return prisma.assetAssignment.findFirst({ where: { assetId, returnedAt: null }, include: { user: true } });
}

const TERMINAL: AssetStatus[] = ['DISPOSED', 'LOST'];

export async function checkOut(assetId: string, input: CheckOutInput, by: string) {
  const asset = await getAsset(assetId);
  if (TERMINAL.includes(asset.status)) throw new ApiError(409, `Asset is ${asset.status} and cannot be deployed`);
  const current = await openAssignment(assetId);
  if (current) throw new ApiError(409, `Already checked out to ${current.user.userName} — check it in first`);

  let userId = input.userId ?? null;
  if (!userId && input.user) userId = (await upsertUser(input.user, asset.branchId))?.id ?? null;
  if (!userId) throw new ApiError(400, 'Choose an existing user or enter the new holder (name / Global ID)');
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new ApiError(404, 'User not found');

  await prisma.$transaction([
    prisma.assetAssignment.create({
      data: {
        assetId,
        userId,
        assignedBy: by,
        dueBack: input.dueBack ?? null,
        conditionOut: input.condition ?? null,
        notes: input.notes ?? null,
      },
    }),
    prisma.asset.update({
      where: { id: assetId },
      data: { userId, status: 'ACTIVE', deployedAt: asset.deployedAt ?? new Date() },
    }),
  ]);
  await logEvent(assetId, 'CHECK_OUT', `Checked out to ${user.userName}${user.globalId ? ` (${user.globalId})` : ''}`, by, {
    userId,
    condition: input.condition ?? null,
    dueBack: input.dueBack ?? null,
  });
  return getAssetProfile(assetId);
}

export async function checkIn(assetId: string, input: CheckInInput, by: string) {
  const asset = await getAsset(assetId);
  const current = await openAssignment(assetId);
  if (!current && !asset.userId) throw new ApiError(409, 'Asset is not checked out');
  const holder = current?.user.userName ?? asset.user?.userName ?? 'holder';

  await prisma.$transaction([
    ...(current
      ? [
          prisma.assetAssignment.update({
            where: { id: current.id },
            data: { returnedAt: new Date(), returnedBy: by, conditionIn: input.condition ?? null, notes: input.notes ?? current.notes },
          }),
        ]
      : []),
    prisma.asset.update({ where: { id: assetId }, data: { userId: null, status: input.nextStatus } }),
  ]);
  await logEvent(assetId, 'CHECK_IN', `Returned by ${holder} → ${input.nextStatus.replace('_', ' ')}`, by, {
    condition: input.condition ?? null,
    nextStatus: input.nextStatus,
  });
  return getAssetProfile(assetId);
}

export async function transfer(assetId: string, input: TransferInput, by: string) {
  const asset = await getAsset(assetId);
  const target = await prisma.branch.findUnique({ where: { id: input.branchId } });
  if (!target) throw new ApiError(404, 'Branch not found');
  await prisma.asset.update({
    where: { id: assetId },
    data: { branchId: target.id, location: input.location ?? asset.location },
  });
  const from = asset.branch?.name ?? 'unassigned';
  await logEvent(assetId, 'TRANSFER', `Moved ${from} → ${target.name}${input.location ? ` (${input.location})` : ''}`, by, {
    from: asset.branchId,
    to: target.id,
    notes: input.notes ?? null,
  });
  return getAssetProfile(assetId);
}

export async function changeStatus(assetId: string, input: StatusInput, by: string) {
  const asset = await getAsset(assetId);
  if (asset.status === input.status) throw new ApiError(409, `Asset is already ${input.status}`);
  const data: Prisma.AssetUncheckedUpdateInput = { status: input.status };
  const leaving = ['IN_STOCK', 'RETIRED', 'DISPOSED', 'LOST'].includes(input.status);
  if (input.status === 'DISPOSED') {
    data.disposedAt = new Date();
    data.disposalMethod = input.disposalMethod ?? null;
  }
  if (leaving) data.userId = null; // nobody holds a unit sitting in stock / disposed
  await prisma.$transaction([
    ...(leaving
      ? [prisma.assetAssignment.updateMany({ where: { assetId, returnedAt: null }, data: { returnedAt: new Date(), returnedBy: by } })]
      : []),
    prisma.asset.update({ where: { id: assetId }, data }),
  ]);
  const type = input.status === 'DISPOSED' ? 'DISPOSED' : 'STATUS_CHANGE';
  const extra = input.status === 'DISPOSED' && input.disposalMethod ? ` via ${input.disposalMethod}` : '';
  await logEvent(assetId, type, `Status ${asset.status} → ${input.status}${extra}${input.reason ? ` — ${input.reason}` : ''}`, by, {
    from: asset.status,
    to: input.status,
    reason: input.reason ?? null,
  });
  return getAssetProfile(assetId);
}

export async function addMaintenance(assetId: string, input: MaintenanceInput, by: string, dmrRequestId?: string | null) {
  const asset = await getAsset(assetId);
  const log = await prisma.maintenanceLog.create({
    data: {
      assetId,
      dmrRequestId: dmrRequestId ?? null,
      type: input.type,
      performedAt: input.performedAt ?? new Date(),
      description: input.description,
      vendor: input.vendor ?? null,
      cost: input.cost ?? null,
      performedBy: input.performedBy ?? by,
      downtimeHours: input.downtimeHours ?? null,
      nextDueAt: input.nextDueAt ?? null,
    },
  });
  if (input.markInRepair && asset.status !== 'IN_REPAIR') {
    await prisma.asset.update({ where: { id: assetId }, data: { status: 'IN_REPAIR' } });
    await logEvent(assetId, 'STATUS_CHANGE', `Status ${asset.status} → IN_REPAIR`, by, { from: asset.status, to: 'IN_REPAIR' });
  }
  const cost = input.cost ? ` · Rp ${Math.round(input.cost).toLocaleString('id-ID')}` : '';
  await logEvent(assetId, 'MAINTENANCE', `${input.type}: ${input.description}${cost}`, by, { maintenanceId: log.id });
  return log;
}

export async function deleteMaintenance(assetId: string, logId: string) {
  const log = await prisma.maintenanceLog.findFirst({ where: { id: logId, assetId } });
  if (!log) throw new ApiError(404, 'Maintenance entry not found');
  await prisma.maintenanceLog.delete({ where: { id: logId } });
  return { ok: true };
}

export async function addNote(assetId: string, note: string, by: string) {
  await getAsset(assetId);
  await logEvent(assetId, 'NOTE', note, by);
  return { ok: true };
}

/** Attach a component (monitor, UPS, dock…) to a parent asset, or detach (parentId null). */
export async function setParent(childId: string, parentId: string | null, by: string) {
  const child = await getAsset(childId);
  if (parentId) {
    if (parentId === childId) throw new ApiError(400, 'An asset cannot contain itself');
    const parent = await getAsset(parentId);
    if (parent.parentId === childId) throw new ApiError(400, 'Circular component link');
    await prisma.asset.update({ where: { id: childId }, data: { parentId } });
    await logEvent(childId, 'UPDATED', `Attached to ${parent.computerName}`, by, { parentId });
    await logEvent(parentId, 'UPDATED', `Component ${child.computerName} attached`, by, { childId });
  } else if (child.parentId) {
    await prisma.asset.update({ where: { id: childId }, data: { parentId: null } });
    await logEvent(childId, 'UPDATED', 'Detached from parent asset', by, { parentId: child.parentId });
    await logEvent(child.parentId, 'UPDATED', `Component ${child.computerName} detached`, by, { childId });
  }
  return { ok: true };
}

/** Minimal projection for printable QR labels. */
export async function labels(ids: string[]) {
  return prisma.asset.findMany({
    where: ids.length ? { id: { in: ids } } : {},
    select: {
      id: true, computerName: true, deviceType: true, model: true, manufacturer: true,
      serialNumber: true, purchaseDate: true, branch: { select: { name: true } }, user: { select: { userName: true } },
    },
    orderBy: { computerName: 'asc' },
    take: 500,
  });
}

// --------------------------------------------------------------- overview --

/** Everything the HAM overview page needs, computed in one pass. */
export async function overview() {
  const now = new Date();
  const assets = await prisma.asset.findMany({
    select: {
      id: true, computerName: true, deviceType: true, status: true, model: true, manufacturer: true,
      purchaseDate: true, purchaseCost: true, usefulLifeYears: true, salvageValue: true, warrantyExpiry: true,
      userId: true, branch: { select: { name: true } },
    },
  });

  const byCategory: Record<string, number> = {};
  const byStatus: Record<string, number> = {};
  const byBranch: Record<string, number> = {};
  const byModel: Record<string, number> = {};
  const aging = { '< 1 yr': 0, '1–3 yrs': 0, '3–5 yrs': 0, '5+ yrs': 0, Unknown: 0 };
  let totalCost = 0;
  let bookValue = 0;
  let fullyDepreciated = 0;
  let expiring = 0;
  let expired = 0;
  let noWarranty = 0;
  const warrantySoon: { id: string; computerName: string; model: string | null; branch: string | null; warrantyExpiry: Date; daysLeft: number }[] = [];
  const inService = (s: AssetStatus) => !['DISPOSED', 'LOST'].includes(s);

  for (const a of assets) {
    const cat = (a.deviceType ?? 'OTHER') as DeviceType;
    byCategory[cat] = (byCategory[cat] ?? 0) + 1;
    byStatus[a.status] = (byStatus[a.status] ?? 0) + 1;
    if (!inService(a.status)) continue;
    const br = a.branch?.name ?? 'Unassigned';
    byBranch[br] = (byBranch[br] ?? 0) + 1;
    if (a.model) {
      const brand = a.manufacturer && !a.model.toLowerCase().startsWith(a.manufacturer.toLowerCase()) ? a.manufacturer : null;
      const key = [brand, a.model].filter(Boolean).join(' ');
      byModel[key] = (byModel[key] ?? 0) + 1;
    }
    if (a.purchaseDate) {
      const age = (now.getTime() - a.purchaseDate.getTime()) / YEAR;
      aging[age < 1 ? '< 1 yr' : age < 3 ? '1–3 yrs' : age < 5 ? '3–5 yrs' : '5+ yrs']++;
    } else aging.Unknown++;
    const dep = depreciation(a, now);
    if (dep) {
      totalCost += dep.cost;
      bookValue += dep.bookValue;
      if (dep.fullyDepreciated) fullyDepreciated++;
    }
    const w = warranty(a, now);
    if (w.state === 'NONE') noWarranty++;
    if (w.state === 'EXPIRED') expired++;
    if (w.state === 'EXPIRING' && a.warrantyExpiry) {
      expiring++;
      warrantySoon.push({
        id: a.id, computerName: a.computerName, model: a.model,
        branch: a.branch?.name ?? null, warrantyExpiry: a.warrantyExpiry, daysLeft: w.daysLeft ?? 0,
      });
    }
  }
  warrantySoon.sort((x, y) => x.daysLeft - y.daysLeft);

  // Maintenance spend: last 12 months, bucketed by month
  const since = new Date(now.getFullYear(), now.getMonth() - 11, 1);
  const logs = await prisma.maintenanceLog.findMany({
    where: { performedAt: { gte: since } },
    select: { performedAt: true, cost: true, type: true },
  });
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(since.getFullYear(), since.getMonth() + i, 1);
    return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: d.toLocaleString('en', { month: 'short' }), cost: 0, count: 0 };
  });
  let maintenanceYtd = 0;
  for (const l of logs) {
    const key = `${l.performedAt.getFullYear()}-${String(l.performedAt.getMonth() + 1).padStart(2, '0')}`;
    const m = months.find((x) => x.key === key);
    if (m) {
      m.cost += l.cost ?? 0;
      m.count++;
    }
    if (l.performedAt.getFullYear() === now.getFullYear()) maintenanceYtd += l.cost ?? 0;
  }

  const [openAssignments, overdue, upcomingMaintenance, recentEvents] = await Promise.all([
    prisma.assetAssignment.count({ where: { returnedAt: null } }),
    prisma.assetAssignment.count({ where: { returnedAt: null, dueBack: { lt: now } } }),
    prisma.maintenanceLog.findMany({
      where: { nextDueAt: { gte: now, lte: new Date(now.getTime() + 60 * DAY) } },
      include: { asset: { select: { id: true, computerName: true } } },
      orderBy: { nextDueAt: 'asc' },
      take: 8,
    }),
    prisma.assetEvent.findMany({
      orderBy: { at: 'desc' },
      take: 12,
      include: { asset: { select: { id: true, computerName: true } } },
    }),
  ]);

  const sortDesc = (o: Record<string, number>, n = 50) =>
    Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, count]) => ({ name, count }));

  return {
    totals: {
      assets: assets.length,
      inService: assets.filter((a) => inService(a.status)).length,
      deployed: byStatus.ACTIVE ?? 0,
      inStock: byStatus.IN_STOCK ?? 0,
      inRepair: byStatus.IN_REPAIR ?? 0,
      disposed: byStatus.DISPOSED ?? 0,
      totalCost,
      bookValue,
      fullyDepreciated,
      maintenanceYtd,
      openAssignments,
      overdueReturns: overdue,
    },
    warranty: { expiring, expired, none: noWarranty, soon: warrantySoon.slice(0, 10), windowDays: WARRANTY_SOON_DAYS },
    byCategory: sortDesc(byCategory),
    byStatus: sortDesc(byStatus),
    byBranch: sortDesc(byBranch, 10),
    topModels: sortDesc(byModel, 6),
    aging: Object.entries(aging).map(([name, count]) => ({ name, count })),
    maintenanceByMonth: months,
    upcomingMaintenance,
    recentEvents,
  };
}
