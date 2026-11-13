-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'PROCUREMENT';

-- AlterTable
ALTER TABLE "Asset" ADD COLUMN     "procurementId" TEXT;

-- CreateTable
CREATE TABLE "ProcurementRecord" (
    "id" TEXT NOT NULL,
    "deviceType" "DeviceType",
    "manufacturer" TEXT,
    "model" TEXT,
    "serialNumber" TEXT,
    "computerName" TEXT,
    "supplier" TEXT,
    "poNumber" TEXT,
    "invoiceNumber" TEXT,
    "purchaseDate" TIMESTAMP(3),
    "purchaseCost" DOUBLE PRECISION,
    "warrantyExpiry" TIMESTAMP(3),
    "warrantyProvider" TEXT,
    "usefulLifeYears" INTEGER,
    "salvageValue" DOUBLE PRECISION,
    "notes" TEXT,
    "receivedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProcurementRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProcurementRecord_serialNumber_idx" ON "ProcurementRecord"("serialNumber");

-- CreateIndex
CREATE INDEX "ProcurementRecord_poNumber_idx" ON "ProcurementRecord"("poNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Asset_procurementId_key" ON "Asset"("procurementId");

-- AddForeignKey
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_procurementId_fkey" FOREIGN KEY ("procurementId") REFERENCES "ProcurementRecord"("id") ON DELETE SET NULL ON UPDATE CASCADE;

