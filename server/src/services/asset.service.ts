import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { ApiError } from '../lib/errors.js';
import type { AssetInput, AssetQuery, UserInput } from '../lib/validators.js';
import { changedFields, FIELD_LABELS, logEvent, nextAssetTag } from './assetEvents.service.js';
import { linkAssetToReceipt } from './procurement.service.js';

const assetInclude = {
  user: { include: { branch: true } },
  branch: true,
  dmrRequests: { orderBy: { requestDate: 'desc' as const } },
  parent: { select: { id: true, computerName: true, deviceType: true } },
  procurement: true,
  _count: { select: { components: true, maintenance: true, assignments: true } },
};

const DAY = 24 * 60 * 60 * 1000;

/** Upsert the identity block (User) by Global ID / e-mail - the AD sync keys. */
export async function upsertUser(input: UserInput | null | undefined, branchId?: string | null) {
  if (!input) return undefined;
  const data = {
    globalId: input.globalId || null,
    userName: input.userName || 'Unknown',
    email: input.email || null,
    windowLogin: input.windowLogin || null,
    loginPassword: input.loginPassword || null,
    department: input.department || null,
    branchId: input.branchId ?? branchId ?? null,
  };
  if (data.globalId) {
    return prisma.user.upsert({
      where: { globalId: data.globalId },
      update: data,
      create: data,
    });
  }
  if (data.email) {
    return prisma.user.upsert({ where: { email: data.email }, update: data, create: data });
  }
  if (!data.userName || data.userName === 'Unknown') return undefined;
  return prisma.user.create({ data });
}

export async function listAssets(query: AssetQuery) {
  const { page, pageSize, search, branch, status, category, warranty } = query;
  const now = new Date();
  const where: Prisma.AssetWhereInput = {
    ...(status ? { status } : {}),
    ...(category ? { deviceType: category } : {}),
    ...(warranty === 'expiring' ? { warrantyExpiry: { gte: now, lte: new Date(now.getTime() + 90 * DAY) } } : {}),
    ...(warranty === 'expired' ? { warrantyExpiry: { lt: now } } : {}),
    ...(branch ? { OR: [{ branch: { name: branch } }, { branch: { code: branch } }, { user: { branch: { name: branch } } }] } : {}),
    ...(search
      ? {
          OR: [
            { computerName: { contains: search, mode: 'insensitive' } },
            { assetTag: { contains: search, mode: 'insensitive' } },
            { model: { contains: search, mode: 'insensitive' } },
            { serialNumber: { contains: search, mode: 'insensitive' } },
            { ipAddress: { contains: search, mode: 'insensitive' } },
            { user: { userName: { contains: search, mode: 'insensitive' } } },
            { user: { globalId: { contains: search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };
  const [total, items] = await prisma.$transaction([
    prisma.asset.count({ where }),
    prisma.asset.findMany({
      where,
      include: assetInclude,
      orderBy: { computerName: 'asc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  return { items, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function getAsset(id: string) {
  const asset = await prisma.asset.findUnique({ where: { id }, include: assetInclude });
  if (!asset) throw new ApiError(404, `Asset ${id} not found`);
  return asset;
}

/** Split the flat payload into asset columns + nested user payload. */
function splitAssetInput(input: AssetInput) {
  const { user, ...assetFields } = input;
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(assetFields)) {
    if (v === '' || v === undefined) continue; // empty string means "not provided"
    clean[k] = v;
  }
  if (clean.printers !== undefined) clean.printers = clean.printers as Prisma.InputJsonValue;
  if (clean.software !== undefined) clean.software = clean.software as Prisma.InputJsonValue;
  return { clean, user };
}

export async function createAsset(input: AssetInput, by?: string | null, origin = 'Registered') {
  const { clean, user } = splitAssetInput(input);
  stripFinancials(clean);
  const existing = await prisma.asset.findUnique({ where: { computerName: input.computerName } });
  if (existing) throw new ApiError(409, `Computer Name "${input.computerName}" already exists`);
  if (clean.assetTag) {
    const tagged = await prisma.asset.findUnique({ where: { assetTag: String(clean.assetTag) } });
    if (tagged) throw new ApiError(409, `Asset tag "${clean.assetTag}" already exists`);
  }
  const userRecord = await upsertUser(user, input.branchId ?? null);
  const data = {
    ...clean,
    assetTag: clean.assetTag ?? (await nextAssetTag()),
    usefulLifeYears: clean.usefulLifeYears ?? 4,
    // a unit that already has a holder is deployed from day one
    deployedAt: userRecord ? new Date() : null,
    userId: userRecord?.id ?? null,
  } as Prisma.AssetUncheckedCreateInput;
  const asset = await prisma.asset.create({ data, include: assetInclude });
  await logEvent(asset.id, 'CREATED', `${origin} as ${asset.computerName} (${asset.deviceType ?? 'device'})`, by, {
    status: asset.status,
  });
  if (userRecord) {
    await prisma.assetAssignment.create({ data: { assetId: asset.id, userId: userRecord.id, assignedBy: by ?? null, notes: origin } });
  }
  // Auto-link to a procurement receipt by serial / computer name.
  await linkAssetToReceipt(asset.id, by ?? 'system');
  return getAsset(asset.id);
}

export async function updateAsset(id: string, input: AssetInput, by?: string | null) {
  const before = await getAsset(id);
  const { clean, user } = splitAssetInput(input);
  stripFinancials(clean);
  const userRecord = await upsertUser(user, input.branchId ?? null);
  const data = { ...clean, userId: userRecord?.id ?? undefined } as Prisma.AssetUncheckedUpdateInput;
  if (clean.status === 'DISPOSED' && !before.disposedAt) data.disposedAt = new Date();
  const asset = await prisma.asset.update({ where: { id }, data, include: assetInclude });

  // Audit trail: status moves get their own entry, everything else is summarized.
  const changed = changedFields(before as unknown as Record<string, unknown>, data as Record<string, unknown>);
  if (changed.includes('status')) {
    await logEvent(id, 'STATUS_CHANGE', `Status ${before.status} → ${asset.status}`, by, { from: before.status, to: asset.status });
  }
  const rest = changed.filter((f) => f !== 'status' && f !== 'userId');
  if (rest.length) {
    await logEvent(id, 'UPDATED', `Updated ${rest.map((f) => FIELD_LABELS[f]).join(', ')}`, by, { fields: rest });
  }
  // Holder changed through the form: keep the custody chain consistent.
  if (changed.includes('userId') && asset.userId) {
    const now = new Date();
    await prisma.assetAssignment.updateMany({ where: { assetId: id, returnedAt: null }, data: { returnedAt: now, returnedBy: by ?? null } });
    await prisma.assetAssignment.create({ data: { assetId: id, userId: asset.userId, assignedBy: by ?? null, notes: 'Holder updated via DMR form' } });
    await logEvent(id, 'CHECK_OUT', `Assigned to ${asset.user?.userName ?? 'user'}`, by, { userId: asset.userId });
  }
  await linkAssetToReceipt(id, by ?? 'system');
  return getAsset(id);
}

// The procurement register owns purchase data. Asset writes never set these
// directly; they are copied from the linked goods receipt instead.
const FINANCIAL_KEYS = [
  'supplier', 'poNumber', 'invoiceNumber', 'purchaseDate', 'purchaseCost',
  'warrantyExpiry', 'warrantyProvider', 'usefulLifeYears', 'salvageValue',
] as const;

function stripFinancials(clean: Record<string, unknown>) {
  for (const k of FINANCIAL_KEYS) delete clean[k];
}

export async function deleteAsset(id: string) {
  await getAsset(id);
  // DMR history is kept but detached so audit trail survives asset removal.
  await prisma.dmrRequest.updateMany({ where: { assetId: id }, data: { assetId: null } });
  await prisma.asset.delete({ where: { id } });
  return { ok: true };
}

export async function findAssetsForExport(ids?: string[]) {
  return prisma.asset.findMany({
    where: ids?.length ? { id: { in: ids } } : {},
    include: { user: { include: { branch: true } }, branch: true, parent: { select: { computerName: true } } },
    orderBy: { computerName: 'asc' },
  });
}
