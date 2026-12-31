-- Extend ShareAccessType for MIS-FORM-027 (Read Only / Write Only / Full Access).
-- Must be its own migration: Postgres cannot use a new enum label in the
-- same transaction that added it.
ALTER TYPE "ShareAccessType" ADD VALUE IF NOT EXISTS 'WRITE_ONLY';
ALTER TYPE "ShareAccessType" ADD VALUE IF NOT EXISTS 'FULL_ACCESS';
