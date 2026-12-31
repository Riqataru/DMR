# Proposal

## Why

Every request number (`DMR-2026-0001`, `WIFI-2026-0001`, …) is generated as `count + 1` of existing rows for the current year. Because the count and the insert are separate statements, two submissions landing at the same moment can both read the same count and collide. Deleting records also makes the count go backwards, so the next submission reuses a number that history already holds. Request numbers are the reference printed on forms and quoted in helpdesk tickets, so they must stay unique and never go backwards.

## What Changes

- Replace `count + 1` numbering with "highest existing suffix for this prefix and year, plus one" in all six generators: DMR, Wi-Fi, Share Folder, Network, VPN and FortiClient.
- Add a single retry: if an insert still hits a unique-constraint violation (a race that slipped through between read and write), regenerate the number and retry once instead of failing the user's submission.
- Keep the existing format `PREFIX-YYYY-NNNN` and the existing records untouched. No schema change, no data migration, no API or UI change.

## Capabilities

### New Capabilities

- `request-numbering`: how request numbers are allocated across all six request types — uniqueness per prefix and year, monotonic ordering after deletions, and behaviour when a collision occurs.

### Modified Capabilities

None — the project has no specs yet; this is its first capability.

## Impact

- `server/src/services/dmr.service.ts` — `nextRequestNumber()`
- `server/src/routes/forms.routes.ts` — shared `nextNumber()` helper used by the five forms
- No database migration, API contract or frontend change.
