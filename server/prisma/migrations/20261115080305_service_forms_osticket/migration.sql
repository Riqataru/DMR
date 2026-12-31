-- CreateEnum
CREATE TYPE "ServiceStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ShareAccessType" AS ENUM ('READ_ONLY', 'READ_WRITE');

-- CreateEnum
CREATE TYPE "IncidentSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'USER';

-- AlterTable
ALTER TABLE "DmrRequest" ADD COLUMN     "osTicketId" TEXT;

-- CreateTable
CREATE TABLE "WifiRequest" (
    "id" TEXT NOT NULL,
    "requestNumber" TEXT NOT NULL,
    "requestDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deviceName" TEXT NOT NULL,
    "macAddress" TEXT,
    "justification" TEXT,
    "requesterName" TEXT,
    "requesterEmail" TEXT,
    "globalId" TEXT,
    "department" TEXT,
    "branchName" TEXT,
    "status" "ServiceStatus" NOT NULL DEFAULT 'PENDING',
    "statusHistory" JSONB,
    "misEngineer" TEXT,
    "osTicketId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WifiRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShareFolderRequest" (
    "id" TEXT NOT NULL,
    "requestNumber" TEXT NOT NULL,
    "requestDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "directoryPath" TEXT NOT NULL,
    "accessType" "ShareAccessType" NOT NULL,
    "justification" TEXT,
    "requesterName" TEXT,
    "requesterEmail" TEXT,
    "globalId" TEXT,
    "department" TEXT,
    "branchName" TEXT,
    "status" "ServiceStatus" NOT NULL DEFAULT 'PENDING',
    "statusHistory" JSONB,
    "misEngineer" TEXT,
    "osTicketId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShareFolderRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccidentReport" (
    "id" TEXT NOT NULL,
    "reportNumber" TEXT NOT NULL,
    "incidentStart" TIMESTAMP(3) NOT NULL,
    "incidentEnd" TIMESTAMP(3),
    "affectedSystem" TEXT NOT NULL,
    "severity" "IncidentSeverity" NOT NULL,
    "rootCause" TEXT,
    "actionTaken" TEXT,
    "downtimeMinutes" INTEGER,
    "reportedBy" TEXT,
    "osTicketId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccidentReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WifiRequest_requestNumber_key" ON "WifiRequest"("requestNumber");

-- CreateIndex
CREATE INDEX "WifiRequest_requesterEmail_idx" ON "WifiRequest"("requesterEmail");

-- CreateIndex
CREATE INDEX "WifiRequest_status_idx" ON "WifiRequest"("status");

-- CreateIndex
CREATE UNIQUE INDEX "ShareFolderRequest_requestNumber_key" ON "ShareFolderRequest"("requestNumber");

-- CreateIndex
CREATE INDEX "ShareFolderRequest_requesterEmail_idx" ON "ShareFolderRequest"("requesterEmail");

-- CreateIndex
CREATE INDEX "ShareFolderRequest_status_idx" ON "ShareFolderRequest"("status");

-- CreateIndex
CREATE UNIQUE INDEX "AccidentReport_reportNumber_key" ON "AccidentReport"("reportNumber");

-- CreateIndex
CREATE INDEX "AccidentReport_incidentStart_idx" ON "AccidentReport"("incidentStart");

-- CreateIndex
CREATE INDEX "AccidentReport_severity_idx" ON "AccidentReport"("severity");
