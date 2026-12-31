import { Prisma } from '@prisma/client';
import { ApiError } from './errors.js';

// ---------------------------------------------------------------------------
// Request references are `PREFIX-YYYY-NNNN` (e.g. DMR-2026-0001) and every
// request table marks that column unique. The sequence used to be derived from
// COUNT(*), which reused numbers after a deletion and handed the same number to
// two concurrent submissions. Allocation now reads the highest existing suffix
// for the prefix and year; the insert retries once if the database still
// rejects the reference as a duplicate.
// ---------------------------------------------------------------------------

/**
 * Next reference for `prefix` in `year`: highest existing numeric suffix + 1,
 * zero-padded to four digits. `loadExisting` only needs to return rows carrying
 * the reference column, filtered by the given `startsWith`.
 */
export async function allocateNumber<T>(
  prefix: string,
  loadExisting: (startsWith: string) => Promise<T[]>,
  key: keyof T & string,
  year = new Date().getFullYear(),
): Promise<string> {
  const startsWith = `${prefix}-${year}-`;
  const rows = await loadExisting(startsWith);
  let highest = 0;
  for (const row of rows) {
    const value = row[key];
    if (typeof value !== 'string' || !value.startsWith(startsWith)) continue;
    const suffix = Number(value.slice(startsWith.length));
    if (Number.isInteger(suffix) && suffix > highest) highest = suffix;
  }
  return `${startsWith}${String(highest + 1).padStart(4, '0')}`;
}

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}

/**
 * Allocate a reference, run the insert, and on a unique-constraint violation
 * re-allocate and try once more. Any other error — or a second violation —
 * propagates; the second case becomes a 409 naming the conflicting reference.
 */
export async function withNumberRetry<T>(
  allocate: () => Promise<string>,
  insert: (reference: string) => Promise<T>,
  attempts = 2,
): Promise<{ reference: string; result: T }> {
  for (let attempt = 1; ; attempt += 1) {
    const reference = await allocate();
    try {
      return { reference, result: await insert(reference) };
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      if (attempt >= attempts) {
        throw new ApiError(409, `Request number ${reference} is already taken; a unique number could not be allocated`);
      }
    }
  }
}
