# Tasks

## 1. Shared numbering helper

- [x] 1.1 Create `server/src/lib/requestNumbers.ts` with `allocateNumber(prefix, loadExisting, year?)` and `withNumberRetry(allocate, insert, attempts = 2)` — verify: importing the module typechecks (`npm run typecheck` in `server/`)
- [x] 1.2 `withNumberRetry` retries only on Prisma `P2002` and throws `ApiError(409)` naming the conflicting reference after the final attempt — verify: read-through of the catch path; a non-P2002 error propagates unchanged

## 2. Wire DMR into the helper

- [x] 2.1 Replace `nextRequestNumber()` in `server/src/services/dmr.service.ts` with `allocateNumber` over `prisma.dmrRequest.findMany` — verify: fresh DMR submission still returns `DMR-<year>-0001` against the empty register
- [x] 2.2 Wrap only `prisma.dmrRequest.create` in `withNumberRetry` — verify: DMR submission succeeds end-to-end (asset create/link, mail fan-out, osTicket attempt) as before

## 3. Wire the five forms into the helper

- [x] 3.1 Replace `nextNumber()` usages in `server/src/routes/forms.routes.ts` for WIFI, SF, NET and VPN with `allocateNumber` + `withNumberRetry` — verify: typecheck passes and each POST still returns its `PREFIX-<year>-NNNN`
- [x] 3.2 Do the same for ACC (`reportNumber`), reusing the incident-id computation outside the retried insert — verify: accident POST returns `ACC-<year>-0001` on the empty register

## 4. Behavioural checks

- [x] 4.1 Deletion does not lower the sequence: create, delete a middle reference directly in Postgres, create again — verify: new reference equals max existing + 1
- [x] 4.2 Concurrent submission: fire two DMR submissions in parallel — verify: both succeed with distinct references

## 5. Integration Verification

- [x] 5.1 Server typecheck and build pass; submission smoke test across at least two form types on the running API
