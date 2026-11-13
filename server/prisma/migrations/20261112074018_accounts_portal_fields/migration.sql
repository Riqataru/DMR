-- CreateEnum
CREATE TYPE "DeviceType" AS ENUM ('PC', 'NOTEBOOK');

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ENGINEER', 'ADMIN');

-- AlterTable
ALTER TABLE "Asset" ADD COLUMN     "deviceType" "DeviceType";

-- AlterTable
ALTER TABLE "DmrRequest" ADD COLUMN     "requesterEmail" TEXT,
ADD COLUMN     "specialRequest" TEXT;

-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "displayName" TEXT NOT NULL,
    "email" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Account_username_key" ON "Account"("username");
