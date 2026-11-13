-- CreateEnum
CREATE TYPE "RequestType" AS ENUM ('NEW', 'REPAIR', 'REPLACE');

-- CreateEnum
CREATE TYPE "DmrStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AssetStatus" AS ENUM ('ACTIVE', 'IN_REPAIR', 'REPLACED', 'RETIRED');

-- CreateEnum
CREATE TYPE "OsFamily" AS ENUM ('WINDOWS', 'LINUX', 'MACOS', 'OTHER');

-- CreateEnum
CREATE TYPE "OsArch" AS ENUM ('BIT_32', 'BIT_64');

-- CreateEnum
CREATE TYPE "CpuVendor" AS ENUM ('INTEL', 'AMD', 'OTHER');

-- CreateTable
CREATE TABLE "Branch" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "lc" TEXT,
    "defaultGateway" TEXT,
    "defaultSubnet" TEXT,
    "defaultDns" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Branch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "globalId" TEXT,
    "userName" TEXT NOT NULL,
    "email" TEXT,
    "windowLogin" TEXT,
    "loginPassword" TEXT,
    "department" TEXT,
    "branchId" TEXT,
    "adDistinguishedName" TEXT,
    "adLastSyncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Asset" (
    "id" TEXT NOT NULL,
    "computerName" TEXT NOT NULL,
    "model" TEXT,
    "cpuVendor" "CpuVendor",
    "cpuModel" TEXT,
    "ramGb" INTEGER,
    "serialNumber" TEXT,
    "storageC" TEXT,
    "storageD" TEXT,
    "macLan" TEXT,
    "macWireless" TEXT,
    "ipAddress" TEXT,
    "subnetMask" TEXT,
    "defaultGateway" TEXT,
    "dnsPrimary" TEXT,
    "dnsSecondary" TEXT,
    "proxy" TEXT,
    "wirelessGroup" TEXT,
    "osFamily" "OsFamily",
    "osVersion" TEXT,
    "osArch" "OsArch",
    "activated" BOOLEAN,
    "productKey" TEXT,
    "printers" JSONB,
    "joinAd" BOOLEAN NOT NULL DEFAULT false,
    "createLocalAdminPassword" BOOLEAN NOT NULL DEFAULT false,
    "windowsFirewall" BOOLEAN NOT NULL DEFAULT true,
    "bitlocker" BOOLEAN NOT NULL DEFAULT false,
    "remoteDesktop" BOOLEAN NOT NULL DEFAULT false,
    "remoteRadmin" BOOLEAN NOT NULL DEFAULT false,
    "remoteItdm" BOOLEAN NOT NULL DEFAULT false,
    "remoteVnc" BOOLEAN NOT NULL DEFAULT false,
    "remotePin" TEXT,
    "uninstallUnusedApps" BOOLEAN NOT NULL DEFAULT false,
    "copyDataFromOldHdd" BOOLEAN NOT NULL DEFAULT false,
    "software" JSONB,
    "status" "AssetStatus" NOT NULL DEFAULT 'ACTIVE',
    "userId" TEXT,
    "branchId" TEXT,
    "adLastSyncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Asset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DmrRequest" (
    "id" TEXT NOT NULL,
    "requestNumber" TEXT NOT NULL,
    "requestDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "requestType" "RequestType" NOT NULL,
    "problem" TEXT,
    "filledByName" TEXT,
    "misEngineer" TEXT,
    "misEngineerId" TEXT,
    "status" "DmrStatus" NOT NULL DEFAULT 'PENDING',
    "signatureUser" TEXT,
    "signatureHeadDept" TEXT,
    "signatureEngineer" TEXT,
    "signatureMisHead" TEXT,
    "result" TEXT,
    "assetId" TEXT,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DmrRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Branch_name_key" ON "Branch"("name");

-- CreateIndex
CREATE UNIQUE INDEX "User_globalId_key" ON "User"("globalId");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Asset_computerName_key" ON "Asset"("computerName");

-- CreateIndex
CREATE INDEX "Asset_serialNumber_idx" ON "Asset"("serialNumber");

-- CreateIndex
CREATE INDEX "Asset_ipAddress_idx" ON "Asset"("ipAddress");

-- CreateIndex
CREATE INDEX "Asset_status_idx" ON "Asset"("status");

-- CreateIndex
CREATE UNIQUE INDEX "DmrRequest_requestNumber_key" ON "DmrRequest"("requestNumber");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DmrRequest" ADD CONSTRAINT "DmrRequest_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DmrRequest" ADD CONSTRAINT "DmrRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
