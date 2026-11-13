-- CreateEnum
CREATE TYPE "AssetEventType" AS ENUM ('CREATED', 'UPDATED', 'STATUS_CHANGE', 'CHECK_OUT', 'CHECK_IN', 'TRANSFER', 'MAINTENANCE', 'DMR', 'IMPORTED', 'DISPOSED', 'NOTE');

-- CreateEnum
CREATE TYPE "MaintenanceType" AS ENUM ('REPAIR', 'PREVENTIVE', 'UPGRADE', 'INSPECTION', 'CLEANING');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AssetStatus" ADD VALUE 'IN_STOCK';
ALTER TYPE "AssetStatus" ADD VALUE 'DISPOSED';
ALTER TYPE "AssetStatus" ADD VALUE 'LOST';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "DeviceType" ADD VALUE 'PRINTER';
ALTER TYPE "DeviceType" ADD VALUE 'MONITOR';
ALTER TYPE "DeviceType" ADD VALUE 'UPS';
ALTER TYPE "DeviceType" ADD VALUE 'NETWORK';
ALTER TYPE "DeviceType" ADD VALUE 'SERVER';
ALTER TYPE "DeviceType" ADD VALUE 'PERIPHERAL';
ALTER TYPE "DeviceType" ADD VALUE 'OTHER';

-- AlterTable
ALTER TABLE "Asset" ADD COLUMN     "assetTag" TEXT,
ADD COLUMN     "costCenter" TEXT,
ADD COLUMN     "deployedAt" TIMESTAMP(3),
ADD COLUMN     "disposalMethod" TEXT,
ADD COLUMN     "disposedAt" TIMESTAMP(3),
ADD COLUMN     "invoiceNumber" TEXT,
ADD COLUMN     "location" TEXT,
ADD COLUMN     "manufacturer" TEXT,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "parentId" TEXT,
ADD COLUMN     "poNumber" TEXT,
ADD COLUMN     "purchaseCost" DOUBLE PRECISION,
ADD COLUMN     "purchaseDate" TIMESTAMP(3),
ADD COLUMN     "salvageValue" DOUBLE PRECISION,
ADD COLUMN     "supplier" TEXT,
ADD COLUMN     "usefulLifeYears" INTEGER,
ADD COLUMN     "warrantyExpiry" TIMESTAMP(3),
ADD COLUMN     "warrantyProvider" TEXT;

-- CreateTable
CREATE TABLE "AssetEvent" (
    "id" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "type" "AssetEventType" NOT NULL,
    "summary" TEXT NOT NULL,
    "details" JSONB,
    "by" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssetEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssetAssignment" (
    "id" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dueBack" TIMESTAMP(3),
    "returnedAt" TIMESTAMP(3),
    "assignedBy" TEXT,
    "returnedBy" TEXT,
    "conditionOut" TEXT,
    "conditionIn" TEXT,
    "notes" TEXT,

    CONSTRAINT "AssetAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MaintenanceLog" (
    "id" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "dmrRequestId" TEXT,
    "type" "MaintenanceType" NOT NULL,
    "performedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "description" TEXT NOT NULL,
    "vendor" TEXT,
    "cost" DOUBLE PRECISION,
    "performedBy" TEXT,
    "downtimeHours" DOUBLE PRECISION,
    "nextDueAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MaintenanceLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AssetEvent_assetId_at_idx" ON "AssetEvent"("assetId", "at");

-- CreateIndex
CREATE INDEX "AssetEvent_at_idx" ON "AssetEvent"("at");

-- CreateIndex
CREATE INDEX "AssetAssignment_assetId_idx" ON "AssetAssignment"("assetId");

-- CreateIndex
CREATE INDEX "AssetAssignment_userId_idx" ON "AssetAssignment"("userId");

-- CreateIndex
CREATE INDEX "MaintenanceLog_assetId_performedAt_idx" ON "MaintenanceLog"("assetId", "performedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Asset_assetTag_key" ON "Asset"("assetTag");

-- CreateIndex
CREATE INDEX "Asset_deviceType_idx" ON "Asset"("deviceType");

-- CreateIndex
CREATE INDEX "Asset_warrantyExpiry_idx" ON "Asset"("warrantyExpiry");

-- AddForeignKey
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetEvent" ADD CONSTRAINT "AssetEvent_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetAssignment" ADD CONSTRAINT "AssetAssignment_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetAssignment" ADD CONSTRAINT "AssetAssignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceLog" ADD CONSTRAINT "MaintenanceLog_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceLog" ADD CONSTRAINT "MaintenanceLog_dmrRequestId_fkey" FOREIGN KEY ("dmrRequestId") REFERENCES "DmrRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

