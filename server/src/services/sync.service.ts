import { prisma } from '../lib/prisma.js';
import { parseCsvBuffer, TEMPLATE_COLUMNS, type CsvRow } from '../lib/csv.js';
import { resolveBranch, resolveUser, upsertAssetRow } from './csvImport.service.js';

// ---------------------------------------------------------------------------
// AD-preparation bulk sync (PRD: "Active Directory Integration Prep").
// One CSV, one pass, upsert semantics:
//   - a row carrying Computer Name / Serial Number upserts an Asset (and the
//     identity block inside it upserts the User by Global ID / e-mail);
//   - a row carrying only identity columns (Global ID, e-mail, name, window
//     login) upserts the User alone.
// Existing record → UPDATE of the provided columns; missing → INSERT.
// ---------------------------------------------------------------------------

export interface SyncReport {
  totalRows: number;
  assets: { created: number; updated: number; skipped: number; failed: { row: number; computerName?: string; reason: string }[] };
  users: { created: number; updated: number; failed: { row: number; reason: string }[] };
  columns: string[];
}

const str = (row: CsvRow, field: string): string | undefined => {
  const v = row[field];
  if (v == null) return undefined;
  const t = v.trim();
  return t === '' ? undefined : t;
};

const hasAssetKey = (row: CsvRow) => Boolean(str(row, 'computerName') || str(row, 'serialNumber'));
const hasUserKey = (row: CsvRow) =>
  Boolean(str(row, 'globalId') || str(row, 'email') || str(row, 'userName') || str(row, 'windowLogin'));

/** Upsert one identity-only row: match User by Global ID, then e-mail. */
async function upsertUserRow(row: CsvRow): Promise<'created' | 'updated'> {
  const globalId = str(row, 'globalId');
  const email = str(row, 'email');
  const branchId = await resolveBranch(str(row, 'branch'));
  const existing = globalId
    ? await prisma.user.findUnique({ where: { globalId } })
    : email
      ? await prisma.user.findUnique({ where: { email } })
      : null;
  const data = {
    userName: str(row, 'userName') ?? str(row, 'windowLogin') ?? globalId ?? existing?.userName ?? 'Unknown',
    windowLogin: str(row, 'windowLogin') ?? undefined,
    email: email ?? undefined,
    department: str(row, 'department') ?? undefined,
    branchId: branchId ?? undefined,
    adLastSyncedAt: new Date(),
  };
  if (existing) {
    await prisma.user.update({ where: { id: existing.id }, data });
    return 'updated';
  }
  await prisma.user.create({ data: { ...data, globalId: globalId ?? null, email: email ?? null } });
  return 'created';
}

export async function syncFromCsv(buffer: Buffer, by = 'CSV sync'): Promise<SyncReport> {
  const { rows, headers } = await parseCsvBuffer(buffer);
  const report: SyncReport = {
    totalRows: rows.length,
    assets: { created: 0, updated: 0, skipped: 0, failed: [] },
    users: { created: 0, updated: 0, failed: [] },
    columns: headers.filter((h) => TEMPLATE_COLUMNS.includes(h)),
  };

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNum = i + 2; // + header row, 1-based like Excel
    if (hasAssetKey(row)) {
      const res = await upsertAssetRow(row, 'upsert', by);
      if (res.outcome === 'created') report.assets.created++;
      else if (res.outcome === 'updated') report.assets.updated++;
      else if (res.outcome === 'skipped') report.assets.skipped++;
      else report.assets.failed.push({ row: rowNum, computerName: res.computerName, reason: res.reason ?? 'Unknown error' });
    } else if (hasUserKey(row)) {
      try {
        const outcome = await upsertUserRow(row);
        if (outcome === 'created') report.users.created++;
        else report.users.updated++;
      } catch (err) {
        report.users.failed.push({ row: rowNum, reason: err instanceof Error ? err.message : String(err) });
      }
    } else {
      report.users.failed.push({ row: rowNum, reason: 'Row needs Global ID / e-mail / name or Computer Name to match' });
    }
  }
  return report;
}
