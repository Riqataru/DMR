-- CreateEnum
CREATE TYPE "IncidentType" AS ENUM ('HARDWARE', 'APPLICATION', 'MIXED');

-- CreateEnum
CREATE TYPE "IncidentState" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');

-- Guard: extend the enum labels first, then migrate the retired READ_WRITE
-- value to MIS-FORM-027's FULL_ACCESS before the type swap, otherwise the
-- USING cast fails on stored rows.
UPDATE "ShareFolderRequest" SET "accessType" = 'FULL_ACCESS' WHERE "accessType"::text = 'READ_WRITE';

-- AlterTable
ALTER TABLE "AccidentReport" ADD COLUMN     "approvedBy" TEXT,
ADD COLUMN     "assignedOwner" TEXT,
ADD COLUMN     "checkedBy" TEXT,
ADD COLUMN     "checklist" JSONB,
ADD COLUMN     "chronology" JSONB,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "incidentId" TEXT,
ADD COLUMN     "incidentState" "IncidentState" NOT NULL DEFAULT 'OPEN',
ADD COLUMN     "incidentType" "IncidentType" NOT NULL DEFAULT 'HARDWARE',
ADD COLUMN     "initialActions" TEXT,
ADD COLUMN     "lessonsLearned" TEXT,
ADD COLUMN     "preparedBy" TEXT,
ADD COLUMN     "resolutionSteps" TEXT,
ADD COLUMN     "timeToResolution" TEXT;

-- AlterTable
ALTER TABLE "ShareFolderRequest" ADD COLUMN     "accessList" JSONB,
ADD COLUMN     "approved" BOOLEAN,
ADD COLUMN     "approvedAccess" "ShareAccessType",
ADD COLUMN     "bulk" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "folderName" TEXT,
ADD COLUMN     "receivedBy" TEXT,
ADD COLUMN     "receivedDate" TIMESTAMP(3),
ADD COLUMN     "rejectReason" TEXT,
ADD COLUMN     "targetDept" TEXT,
ADD COLUMN     "targetGlobalId" TEXT,
ADD COLUMN     "targetName" TEXT;

-- AlterTable
ALTER TABLE "WifiRequest" ADD COLUMN     "approved" BOOLEAN,
ADD COLUMN     "assignedIp" TEXT,
ADD COLUMN     "computerId" TEXT,
ADD COLUMN     "computerModel" TEXT,
ADD COLUMN     "employeeNo" TEXT,
ADD COLUMN     "issuedPassword" TEXT,
ADD COLUMN     "location" TEXT,
ADD COLUMN     "purpose" TEXT,
ADD COLUMN     "receivedBy" TEXT,
ADD COLUMN     "receivedDate" TIMESTAMP(3),
ADD COLUMN     "registeredAt" TIMESTAMP(3),
ADD COLUMN     "rejectReason" TEXT,
ADD COLUMN     "usePeriodFrom" TIMESTAMP(3),
ADD COLUMN     "usePeriodTo" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "NetworkConnectionRequest" (
    "id" TEXT NOT NULL,
    "requestNumber" TEXT NOT NULL,
    "requestDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "venue" TEXT NOT NULL,
    "purpose" TEXT,
    "usePeriodFrom" TIMESTAMP(3),
    "usePeriodTo" TIMESTAMP(3),
    "employeeNo" TEXT,
    "needPrinter" BOOLEAN NOT NULL DEFAULT false,
    "needEmail" BOOLEAN NOT NULL DEFAULT false,
    "needInternet" BOOLEAN NOT NULL DEFAULT false,
    "qtyUtpCable" INTEGER,
    "qtyHub" INTEGER,
    "guests" JSONB,
    "companyName" TEXT,
    "requesterName" TEXT,
    "requesterEmail" TEXT,
    "department" TEXT,
    "branchName" TEXT,
    "status" "ServiceStatus" NOT NULL DEFAULT 'PENDING',
    "statusHistory" JSONB,
    "misEngineer" TEXT,
    "receivedDate" TIMESTAMP(3),
    "receivedBy" TEXT,
    "approved" BOOLEAN,
    "rejectReason" TEXT,
    "macAction" TEXT,
    "osTicketId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NetworkConnectionRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ForticlientRequest" (
    "id" TEXT NOT NULL,
    "requestNumber" TEXT NOT NULL,
    "requestDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "mode" TEXT NOT NULL,
    "targetGlobalId" TEXT,
    "purpose" TEXT,
    "usePeriodFrom" TIMESTAMP(3),
    "usePeriodTo" TIMESTAMP(3),
    "employeeNo" TEXT,
    "requesterName" TEXT,
    "requesterEmail" TEXT,
    "globalId" TEXT,
    "department" TEXT,
    "branchName" TEXT,
    "status" "ServiceStatus" NOT NULL DEFAULT 'PENDING',
    "statusHistory" JSONB,
    "misEngineer" TEXT,
    "receivedDate" TIMESTAMP(3),
    "receivedBy" TEXT,
    "approved" BOOLEAN,
    "rejectReason" TEXT,
    "activatedAt" TIMESTAMP(3),
    "osTicketId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ForticlientRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "NetworkConnectionRequest_requestNumber_key" ON "NetworkConnectionRequest"("requestNumber");

-- CreateIndex
CREATE INDEX "NetworkConnectionRequest_requesterEmail_idx" ON "NetworkConnectionRequest"("requesterEmail");

-- CreateIndex
CREATE INDEX "NetworkConnectionRequest_status_idx" ON "NetworkConnectionRequest"("status");

-- CreateIndex
CREATE UNIQUE INDEX "ForticlientRequest_requestNumber_key" ON "ForticlientRequest"("requestNumber");

-- CreateIndex
CREATE INDEX "ForticlientRequest_requesterEmail_idx" ON "ForticlientRequest"("requesterEmail");

-- CreateIndex
CREATE INDEX "ForticlientRequest_status_idx" ON "ForticlientRequest"("status");

-- AlterEnum
BEGIN;
CREATE TYPE "ShareAccessType_new" AS ENUM ('READ_ONLY', 'WRITE_ONLY', 'FULL_ACCESS');
ALTER TABLE "ShareFolderRequest" ALTER COLUMN "accessType" TYPE "ShareAccessType_new" USING ("accessType"::text::"ShareAccessType_new");
ALTER TABLE "ShareFolderRequest" ALTER COLUMN "approvedAccess" TYPE "ShareAccessType_new" USING ("approvedAccess"::text::"ShareAccessType_new");
ALTER TYPE "ShareAccessType" RENAME TO "ShareAccessType_old";
ALTER TYPE "ShareAccessType_new" RENAME TO "ShareAccessType";
DROP TYPE "ShareAccessType_old";
COMMIT;
