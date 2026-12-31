# Design

## Context

Six request types allocate a reference in two places: `nextRequestNumber()` in `server/src/services/dmr.service.ts` (DMR) and `nextNumber()` in `server/src/routes/forms.routes.ts` (WIFI, SF, NET, VPN, ACC). Both do `COUNT(*) + 1` over rows whose `requestNumber`/`reportNumber` starts with `<PREFIX>-<YYYY>-`. Every one of those columns is `@unique` in the Prisma schema, so a duplicate is detected by the database — currently it surfaces as a 500 to the user instead of being resolved.

Two defects follow from counting rows:

1. **Deletion reuse.** Count is a population measure, not a high-water mark. Delete one request and the next submission reuses a live number.
2. **Read-then-write race.** Two concurrent submissions read the same count and both insert; one gets a P2002.

## Goals / Non-Goals

**Goals:**

- A number that is never issued twice for the same prefix and year.
- Concurrent submissions both succeed with distinct numbers.
- No schema change, no migration, no API or UI change.

**Non-Goals:**

- Global cross-type sequencing (types stay independent, each starting at 0001).
- Recovering numbers already lost to the count-based generator; existing references are left untouched.
- A counter table. It would add schema, migration and row-locking concerns for a workload of a few dozen requests per day.

## Decisions

### Decision 1: Derive from the highest existing suffix, not from the row count

Read the existing references for `<PREFIX>-<YYYY>-`, parse the numeric suffix, take the maximum and add one. This is the same read cost as the current count, is monotonic under deletion, and needs no schema change.

Parsing happens in application code rather than SQL: the query returns only the `requestNumber` column for that prefix and year (tens to low thousands of rows per year in this system), and JavaScript keyed by `Number(suffix)` handles the zero-padding and the >9999 boundary correctly, which lexicographic ordering would not.

### Decision 2: One shared module, two entry points

New `server/src/lib/requestNumbers.ts`:

- `allocateNumber(prefix, loadExisting, year?)` — builds `<PREFIX>-<YYYY>-`, awaits `loadExisting(startsWith)`, returns the next padded reference.
- `withNumberRetry(allocate, insert, attempts = 2)` — allocates, runs `insert(requestNumber)`, and on a Prisma `P2002` unique violation re-allocates and tries once more. Any other error, or a second violation, is rethrown.

Call sites keep control of their own Prisma model: each passes a loader (`prisma.wifiRequest.findMany({ where: { requestNumber: { startsWith } }, select: { requestNumber: true } })`) and wraps only the `create` call. DMR's `createDmr` therefore wraps just `prisma.dmrRequest.create`, leaving the asset linkage, status history and mail fan-out outside the retry.

### Decision 3: Retry exactly once, then fail loudly

A second collision means something beyond a normal race (for example the database is not enforcing the prefix the caller thinks it is). Failing with `ApiError(409)` naming the conflicting reference is preferable to looping, and the P2002 error is preserved as the cause for the server log.

### Decision 4: Empty register produces 0001 again

When all references for the year are gone, max-suffix is 0 and allocation restarts at `0001`. This satisfies the spec ("no lower than 0001" for an emptied register) while remaining honest — there is no history left to conflict with.

## Risks / Trade-offs

- Reading all references for a year per submission grows linearly with yearly volume. At this system's scale (a few dozen per day) that is a trivial indexed prefix scan; if volume ever reaches tens of thousands per year, the parse step becomes the place to optimize (e.g. a `MAX` raw query), not the design.
- The retry is not a lock; under sustained high concurrency more than two attempts could be needed. The spec accepts a loud failure after one retry rather than a queue, because MIS submissions are human-paced.
