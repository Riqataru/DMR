import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { parseBool, parseCsvBuffer, TEMPLATE_COLUMNS, type CsvRow } from '../lib/csv.js';
import { logEvent, nextAssetTag } from './assetEvents.service.js';
import { linkAssetToReceipt } from './procurement.service.js';

// ---------------------------------------------------------------------------
// Bulk CSV import: the workhorse for Active Directory data maintenance.
// Matching strategy (per row, in order):
//   1. Computer Name (case-insensitive)
//   2. Serial Number (case-insensitive)
// A matched row updates only the columns present & non-empty in the CSV;
// an unmatched row is inserted when mode allows creation.
// ---------------------------------------------------------------------------

export type ImportMode = 'upsert' | 'update' | 'create';

export interface ImportReport {
  mode: ImportMode;
  totalRows: number;
  created: number;
  updated: number;
  skipped: number;
  failed: { row: number; computerName?: string; reason: string }[];
  columns: string[];
}

const str = (row: CsvRow, field: string): string | undefined => {
  const v = row[field];
  if (v == null) return undefined;
  const t = v.trim();
  return t === '' ? undefined : t;
};

const ENUM_MAPS = {
  cpuVendor: { intel: 'INTEL', amd: 'AMD', other: 'OTHER' } as Record<string, string>,
  osFamily: { windows: 'WINDOWS', linux: 'LINUX', macos: 'MACOS', mac: 'MACOS', other: 'OTHER' } as Record<string, string>,
  osArch: { '32': 'BIT_32', '64': 'BIT_64', '32bit': 'BIT_32', '64bit': 'BIT_64', x86: 'BIT_32', x64: 'BIT_64' } as Record<string, string>,
  status: {
    active: 'ACTIVE', deployed: 'ACTIVE', in_repair: 'IN_REPAIR', repair: 'IN_REPAIR', replaced: 'REPLACED', retired: 'RETIRED',
    in_stock: 'IN_STOCK', stock: 'IN_STOCK', spare: 'IN_STOCK', disposed: 'DISPOSED', lost: 'LOST',
  } as Record<string, string>,
  deviceType: {
    pc: 'PC', desktop: 'PC', notebook: 'NOTEBOOK', ntbk: 'NOTEBOOK', laptop: 'NOTEBOOK', printer: 'PRINTER',
    monitor: 'MONITOR', ups: 'UPS', network: 'NETWORK', switch: 'NETWORK', router: 'NETWORK', access_point: 'NETWORK',
    server: 'SERVER', peripheral: 'PERIPHERAL', scanner: 'PERIPHERAL', other: 'OTHER',
  } as Record<string, string>,
};

const enumOf = (map: Record<string, string>, value: string | undefined) =>
  value ? map[value.trim().toLowerCase().replace(/[\s-]+/g, '_')] ?? undefined : undefined;

/** Resolve branch by name or code, auto-provisioning unknown branches (AD sync friendliness). */
export async function resolveBranch(nameOrCode: string | undefined): Promise<string | null> {
  if (!nameOrCode) return null;
  const found = await prisma.branch.findFirst({
    where: { OR: [{ name: { equals: nameOrCode, mode: 'insensitive' } }, { code: { equals: nameOrCode, mode: 'insensitive' } }] },
  });
  if (found) return found.id;
  const created = await prisma.branch.create({ data: { name: nameOrCode } });
  return created.id;
}

/** Resolve the identity block: match by Global ID, then e-mail, then create. */
export async function resolveUser(row: CsvRow, branchId: string | null) {
  const globalId = str(row, 'globalId');
  const email = str(row, 'email');
  const userName = str(row, 'userName');
  const windowLogin = str(row, 'windowLogin');
  const department = str(row, 'department');
  if (!globalId && !email && !userName && !windowLogin) return null;

  const data = {
    userName: userName ?? windowLogin ?? globalId ?? 'Unknown',
    windowLogin: windowLogin ?? null,
    email: email ?? null,
    department: department ?? null,
    branchId: branchId ?? undefined,
  };
  if (globalId) {
    return prisma.user.upsert({
      where: { globalId },
      update: { ...data, branchId: branchId ?? undefined },
      create: { ...data, globalId, branchId },
    });
  }
  if (email) {
    return prisma.user.upsert({
      where: { email },
      update: { ...data, branchId: branchId ?? undefined },
      create: { ...data, email, branchId },
    });
  }
  return prisma.user.create({ data: { ...data, branchId } });
}

/** Map one CSV row to an Asset update/create payload (only provided columns). */
function rowToAssetPayload(row: CsvRow): Record<string, unknown> {
  const p: Record<string, unknown> = {};
  const assign = (field: string, value: unknown) => {
    if (value !== undefined && value !== null) p[field] = value;
  };

  assign('computerName', str(row, 'computerName'));
  assign('deviceType', enumOf(ENUM_MAPS.deviceType, str(row, 'deviceType')));
  assign('model', str(row, 'model'));
  assign('serialNumber', str(row, 'serialNumber'));
  assign('cpuVendor', enumOf(ENUM_MAPS.cpuVendor, str(row, 'cpuVendor')));
  assign('cpuModel', str(row, 'cpuModel'));
  const ram = str(row, 'ramGb');
  if (ram) assign('ramGb', Number.parseInt(ram, 10) || undefined);
  assign('storageC', str(row, 'storageC'));
  assign('storageD', str(row, 'storageD'));
  assign('macLan', str(row, 'macLan'));
  assign('macWireless', str(row, 'macWireless'));
  assign('ipAddress', str(row, 'ipAddress'));
  assign('subnetMask', str(row, 'subnetMask'));
  assign('defaultGateway', str(row, 'defaultGateway'));
  assign('dnsPrimary', str(row, 'dnsPrimary'));
  assign('dnsSecondary', str(row, 'dnsSecondary'));
  assign('proxy', str(row, 'proxy'));
  assign('wirelessGroup', str(row, 'wirelessGroup'));
  assign('osFamily', enumOf(ENUM_MAPS.osFamily, str(row, 'osFamily')));
  assign('osVersion', str(row, 'osVersion'));
  assign('osArch', enumOf(ENUM_MAPS.osArch, str(row, 'osArch')));
  const activated = parseBool(str(row, 'activated'));
  if (activated !== undefined) assign('activated', activated);
  assign('productKey', str(row, 'productKey'));
  assign('status', enumOf(ENUM_MAPS.status, str(row, 'status')));

  // HAM columns (placement + notes only; purchase data lives in the
  // Procurement register and is linked automatically by serial number)
  for (const f of ['manufacturer', 'location', 'costCenter', 'notes'] as const) {
    assign(f, str(row, f));
  }

  // Security checkboxes
  for (const f of [
    'joinAd', 'createLocalAdminPassword', 'windowsFirewall', 'bitlocker',
    'remoteDesktop', 'remoteRadmin', 'remoteItdm', 'remoteVnc',
  ] as const) {
    const b = parseBool(str(row, f));
    if (b !== undefined) assign(f, b);
  }
  assign('remotePin', str(row, 'remotePin'));

  // Printers: first printer row columns -> printers[0]
  const printerName = str(row, 'printerName');
  const printerIp = str(row, 'printerIp');
  const printerPin = str(row, 'printerPin');
  const printerType = str(row, 'printerType');
  if (printerName || printerIp) {
    assign('printers', [{ name: printerName ?? null, type: printerType ?? null, ip: printerIp ?? null, pin: printerPin ?? null }] as Prisma.InputJsonValue);
  }

  // Software checklist: merge only provided columns into a JSON object
  const softwareFields = [
    'pdfReader', 'printPdf', 'sevenZip', 'wsus', 'symantec', 'sapLogon', 'fortiClientVpn',
    'teleOffice', 'kb40Patch', 'autoCad', 'max3ds', 'adobeCreativeCloud', 'corelDraw',
    'browserIe', 'browserMozilla', 'browserChrome', 'microsoftExchange',
  ] as const;
  const software: Record<string, unknown> = {};
  let hasSoftware = false;
  for (const f of softwareFields) {
    const b = parseBool(str(row, f));
    if (b !== undefined) {
      software[f] = b;
      hasSoftware = true;
    }
  }
  const officeVersion = str(row, 'officeVersion');
  if (officeVersion) {
    software.officeVersion = officeVersion;
    hasSoftware = true;
  }
  const officeBit = str(row, 'officeBit');
  if (officeBit) {
    software.officeBit = officeBit;
    hasSoftware = true;
  }
  if (hasSoftware) assign('software', software as Prisma.InputJsonValue);

  return p;
}

export type RowOutcome = 'created' | 'updated' | 'skipped' | 'failed';

/**
 * Upsert one CSV row: match an existing asset by Computer Name then Serial
 * Number (UPDATE), or insert it when unmatched (INSERT). Shared by the bulk
 * import endpoint and the AD-prep sync endpoint (/api/sync/csv).
 */
export async function upsertAssetRow(
  row: CsvRow, mode: ImportMode, by: string,
): Promise<{ outcome: RowOutcome; reason?: string; computerName?: string }> {
  const computerName = str(row, 'computerName');
  const serialNumber = str(row, 'serialNumber');
  try {
    if (!computerName && !serialNumber) {
      return { outcome: 'failed', computerName, reason: 'Row needs "Computer Name" or "Serial Number" to match/create' };
    }

    // 1) locate existing asset by computer name, then serial number
    const existing = computerName
      ? await prisma.asset.findFirst({ where: { computerName: { equals: computerName, mode: 'insensitive' } } })
      : null;
    const matched =
      existing ??
      (serialNumber
        ? await prisma.asset.findFirst({ where: { serialNumber: { equals: serialNumber, mode: 'insensitive' } } })
        : null);

    const branchId = await resolveBranch(str(row, 'branch'));
    const payload = rowToAssetPayload(row);
    delete payload.computerName; // never rename via bulk update unless creating
    if (branchId) payload.branchId = branchId;

    if (matched) {
      if (mode === 'create') return { outcome: 'skipped', computerName };
      const user = await resolveUser(row, branchId);
      if (payload.assetTag && payload.assetTag === matched.assetTag) delete payload.assetTag;
      await prisma.asset.update({
        where: { id: matched.id },
        data: { ...payload, userId: user?.id ?? undefined, adLastSyncedAt: new Date() },
      });
      await logEvent(matched.id, 'IMPORTED', `Updated from CSV (${Object.keys(payload).length} column(s))`, by);
      await linkAssetToReceipt(matched.id, by);
      return { outcome: 'updated', computerName };
    }
    if (mode === 'update') return { outcome: 'skipped', computerName };
    if (!computerName) return { outcome: 'failed', computerName, reason: 'New records require "Computer Name"' };
    const user = await resolveUser(row, branchId);
    const created = await prisma.asset.create({
      data: {
        computerName,
        ...payload,
        assetTag: (payload.assetTag as string | undefined) ?? (await nextAssetTag()),
        usefulLifeYears: (payload.usefulLifeYears as number | undefined) ?? 4,
        deployedAt: user ? new Date() : null,
        userId: user?.id ?? null,
      },
    });
    if (user) await prisma.assetAssignment.create({ data: { assetId: created.id, userId: user.id, assignedBy: by, notes: 'CSV import' } });
    await logEvent(created.id, 'IMPORTED', `Created from CSV as ${created.computerName}`, by);
    await linkAssetToReceipt(created.id, by);
    return { outcome: 'created', computerName };
  } catch (err) {
    return { outcome: 'failed', computerName, reason: err instanceof Error ? err.message : String(err) };
  }
}

export async function importAssetsFromCsv(buffer: Buffer, mode: ImportMode, by = 'CSV import'): Promise<ImportReport> {
  const { rows, headers } = await parseCsvBuffer(buffer);
  const report: ImportReport = {
    mode,
    totalRows: rows.length,
    created: 0,
    updated: 0,
    skipped: 0,
    failed: [],
    columns: headers.filter((h) => TEMPLATE_COLUMNS.includes(h)),
  };

  for (let i = 0; i < rows.length; i++) {
    const res = await upsertAssetRow(rows[i], mode, by);
    if (res.outcome === 'created') report.created++;
    else if (res.outcome === 'updated') report.updated++;
    else if (res.outcome === 'skipped') report.skipped++;
    else report.failed.push({ row: i + 2, computerName: res.computerName, reason: res.reason ?? 'Unknown error' });
  }
  return report;
}
