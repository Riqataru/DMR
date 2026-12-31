-- Immutable audit trail for MIS-FORM-28 incident reports.
ALTER TABLE "AccidentReport" ADD COLUMN "history" JSONB;
