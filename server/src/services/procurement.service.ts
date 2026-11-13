import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { ApiError } from '../lib/errors.js';
import { logEvent } from './assetEvents.service.js';

// ---------------------------------------------------------------------------
// Procurement register: goods-receipt ledger owned by the PROCUREMENT role.
// When IT equipment arrives, procurement records the purchase data (PO,
// invoice, supplier, cost, warranty). MIS later keys only the computer name +
// serial number; the asset is linked to its receipt automatically on serial
// (fallback: computer name) and the purchase data is copied across.
// ---------------------------------------------------------------------------

type ReceiptInput = Prisma.ProcurementRecordUncheckedCreateInput;
type ReceiptUpdate = Prisma.ProcurementRecordUncheckedUpdateInput;

const SELECT = {
  id: true, deviceType: true, manufacturer: true, model: true, serialNumber: true, computerName: true,
  supplier: true, poNumber: true, invoiceNumber: true, purchaseDate: true, purchaseCost: true,
  warrantyExpiry: true, warrantyProvider: true, usefulLifeYears: true, salvageValue: true, notes: true,
  receivedBy: true, createdAt: true,
  asset: { select: { id: true, computerName: true, status: true } },
} as const;

/** Purchase fields a receipt owns on the asset once linked. */
function financialPatch(r: {
  supplier: string | null; poNumber: string | null; invoiceNumber: string | null;
  purchaseDate: Date | null; purchaseCost: number | null; warrantyExpiry: Date | null;
  warrantyProvider: string | null; usefulLifeYears: number | null; salvageValue: number | null;
}) {
  return {
    supplier: r.supplier,
    poNumber: r.poNumber,
    invoiceNumber: r.invoiceNumber,
    purchaseDate: r.purchaseDate,
    purchaseCost: r.purchaseCost,
    warrantyExpiry: r.warrantyExpiry,
    warrantyProvider: r.warrantyProvider,
    usefulLifeYears: r.usefulLifeYears,
    salvageValue: r.salvageValue,
  };
}

const norm = (s: string | null | undefined) => (s ?? '').trim().toLowerCase();

/**
 * Try to attach the matching unlinked receipt to an asset (or refresh an
 * existing link whose serial/computer name no longer matches). Called after
 * every asset create/update and CSV import row.
 */
export async function linkAssetToReceipt(assetId: string, by: string): Promise<void> {
  const asset = await prisma.asset.findUnique({ where: { id: assetId }, include: { procurement: true } });
  if (!asset) return;

  // Drop a stale link (serial or name changed on either side).
  if (asset.procurement) {
    const stillMatches =
      (asset.serialNumber && norm(asset.procurement.serialNumber) === norm(asset.serialNumber)) ||
      (asset.computerName && norm(asset.procurement.computerName) === norm(asset.computerName));
    if (stillMatches) return;
    await prisma.asset.update({ where: { id: assetId }, data: { procurementId: null } });
  }
  if (!asset.serialNumber && !asset.computerName) return;

  const receipt = await prisma.procurementRecord.findFirst({
    where: {
      asset: { is: null },
      OR: [
        ...(asset.serialNumber ? [{ serialNumber: { equals: asset.serialNumber, mode: 'insensitive' as const } }] : []),
        ...(asset.computerName ? [{ computerName: { equals: asset.computerName, mode: 'insensitive' as const } }] : []),
      ],
    },
    orderBy: { createdAt: 'asc' },
  });
  if (!receipt) return;

  await prisma.asset.update({ where: { id: assetId }, data: { procurementId: receipt.id, ...financialPatch(receipt) } });
  await logEvent(assetId, 'UPDATED', `Linked to procurement receipt ${receipt.poNumber ?? receipt.id} by serial match`, by, {
    procurementId: receipt.id,
  });
}

/** After a receipt is saved, link the best matching asset that is still unlinked. */
export async function linkReceiptToAsset(recordId: string, by: string): Promise<void> {
  const record = await prisma.procurementRecord.findUnique({ where: { id: recordId } });
  if (!record) return;
  const asset = await prisma.asset.findFirst({
    where: {
      procurementId: null,
      OR: [
        ...(record.serialNumber ? [{ serialNumber: { equals: record.serialNumber, mode: 'insensitive' as const } }] : []),
        ...(record.computerName ? [{ computerName: { equals: record.computerName, mode: 'insensitive' as const } }] : []),
      ],
    },
    orderBy: { createdAt: 'asc' },
  });
  if (!asset) return;
  await prisma.asset.update({ where: { id: asset.id }, data: { procurementId: record.id, ...financialPatch(record) } });
  await logEvent(asset.id, 'UPDATED', `Linked to procurement receipt ${record.poNumber ?? record.id} (serial match)`, by, {
    procurementId: record.id,
  });
}

export async function listRecords(unlinkedOnly: boolean) {
  return prisma.procurementRecord.findMany({
    where: unlinkedOnly ? { asset: { is: null } } : {},
    select: SELECT,
    orderBy: { createdAt: 'desc' },
    take: 500,
  });
}

export async function getRecord(id: string) {
  const record = await prisma.procurementRecord.findUnique({ where: { id }, select: SELECT });
  if (!record) throw new ApiError(404, 'Procurement record not found');
  return record;
}

export async function createRecord(data: ReceiptInput, by: string) {
  const record = await prisma.procurementRecord.create({ data: { ...data, receivedBy: by } });
  await linkReceiptToAsset(record.id, by);
  return getRecord(record.id);
}

export async function updateRecord(id: string, data: ReceiptUpdate, by: string) {
  const existing = await prisma.procurementRecord.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, 'Procurement record not found');
  await prisma.procurementRecord.update({ where: { id }, data });
  // Refresh the link on both sides after a serial/name change.
  const linked = await prisma.asset.findFirst({ where: { procurementId: id }, select: { id: true } });
  if (linked) await linkAssetToReceipt(linked.id, by);
  else await linkReceiptToAsset(id, by);
  return getRecord(id);
}

export async function deleteRecord(id: string) {
  const linked = await prisma.asset.findFirst({ where: { procurementId: id }, select: { id: true } });
  await prisma.procurementRecord.delete({ where: { id } }); // asset.procurementId → null via FK
  if (linked) {
    await logEvent(
      linked.id,
      'UPDATED',
      'Procurement receipt deleted — purchase values already copied stay on the asset',
      'system',
    );
  }
  return { ok: true as const };
}
