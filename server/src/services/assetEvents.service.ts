import type { AssetEventType, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';

// ---------------------------------------------------------------------------
// Low-level HAM primitives shared by asset, DMR, CSV and HAM services:
// the lifecycle/audit trail and the physical asset-tag sequence.
// Kept dependency-free (prisma only) to avoid circular service imports.
// ---------------------------------------------------------------------------

export const ASSET_TAG_PREFIX = 'SEID-AT-';

type Tx = Prisma.TransactionClient | typeof prisma;

/** Append one entry to an asset's lifecycle timeline. Never throws. */
export async function logEvent(
  assetId: string,
  type: AssetEventType,
  summary: string,
  by?: string | null,
  details?: Record<string, unknown> | null,
  db: Tx = prisma,
) {
  try {
    await db.assetEvent.create({
      data: { assetId, type, summary, by: by ?? null, details: (details ?? undefined) as Prisma.InputJsonValue | undefined },
    });
  } catch (err) {
    console.warn('[ham] failed to log event', type, assetId, err);
  }
}

/** Next free asset tag: SEID-AT-00001, SEID-AT-00002, … (max + 1, gap-tolerant). */
export async function nextAssetTag(db: Tx = prisma): Promise<string> {
  const last = await db.asset.findFirst({
    where: { assetTag: { startsWith: ASSET_TAG_PREFIX } },
    orderBy: { assetTag: 'desc' },
    select: { assetTag: true },
  });
  const n = last?.assetTag ? Number.parseInt(last.assetTag.slice(ASSET_TAG_PREFIX.length), 10) || 0 : 0;
  return `${ASSET_TAG_PREFIX}${String(n + 1).padStart(5, '0')}`;
}

/** Startup backfill: every asset gets a tag so labels/QR work for legacy rows. */
export async function backfillAssetTags() {
  const missing = await prisma.asset.findMany({ where: { assetTag: null }, orderBy: { createdAt: 'asc' }, select: { id: true } });
  for (const a of missing) {
    const tag = await nextAssetTag();
    await prisma.asset.update({ where: { id: a.id }, data: { assetTag: tag } });
  }
  if (missing.length) console.log(`[ham] assigned asset tags to ${missing.length} asset(s)`);
}

/** Human-readable field labels for UPDATED event summaries. */
export const FIELD_LABELS: Record<string, string> = {
  computerName: 'Computer Name', deviceType: 'Category', model: 'Model', serialNumber: 'Serial',
  cpuVendor: 'CPU vendor', cpuModel: 'CPU', ramGb: 'RAM', storageC: 'Partition C', storageD: 'Partition D',
  macLan: 'MAC LAN', macWireless: 'MAC wireless', ipAddress: 'IP', subnetMask: 'Subnet', defaultGateway: 'Gateway',
  dnsPrimary: 'DNS 1', dnsSecondary: 'DNS 2', proxy: 'Proxy', wirelessGroup: 'Wireless group', osFamily: 'OS',
  osVersion: 'OS version', osArch: 'OS arch', activated: 'Activation', productKey: 'Product key', printers: 'Printers',
  software: 'Software', status: 'Status', branchId: 'Branch', userId: 'User', assetTag: 'Asset tag',
  manufacturer: 'Manufacturer', location: 'Location', costCenter: 'Cost center', supplier: 'Supplier',
  poNumber: 'PO number', invoiceNumber: 'Invoice', purchaseDate: 'Purchase date', purchaseCost: 'Purchase cost',
  warrantyExpiry: 'Warranty expiry', warrantyProvider: 'Warranty provider', usefulLifeYears: 'Useful life',
  salvageValue: 'Salvage value', notes: 'Notes', parentId: 'Parent asset',
};

/** Key-order-independent serialization (jsonb reorders object keys). */
function stable(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(stable);
  if (v && typeof v === 'object' && !(v instanceof Date)) {
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>)
        .filter(([, x]) => x !== null && x !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, x]) => [k, stable(x)]),
    );
  }
  return v;
}
const norm = (v: unknown) => (v instanceof Date ? v.toISOString() : JSON.stringify(stable(v ?? null)));

/** Names of fields whose value differs between the stored row and the patch. */
export function changedFields(before: Record<string, unknown>, patch: Record<string, unknown>): string[] {
  return Object.keys(patch).filter((k) => k in FIELD_LABELS && patch[k] !== undefined && norm(before[k]) !== norm(patch[k]));
}
