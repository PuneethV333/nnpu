-- CreateEnum
CREATE TYPE "WriteOffRequestStatus" AS ENUM ('Pending', 'Approved', 'Rejected');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'InventoryWriteOffRequested';
ALTER TYPE "NotificationType" ADD VALUE 'InventoryWriteOffDecided';

-- AlterTable
ALTER TABLE "InventoryLocation" ADD COLUMN     "inChargeId" TEXT;

-- CreateTable
CREATE TABLE "InventoryWriteOffRequest" (
    "id" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "WriteOffRequestStatus" NOT NULL DEFAULT 'Pending',
    "requestedById" TEXT NOT NULL,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionNote" TEXT,
    "requestId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InventoryWriteOffRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "InventoryWriteOffRequest_requestId_key" ON "InventoryWriteOffRequest"("requestId");

-- CreateIndex
CREATE INDEX "InventoryWriteOffRequest_locationId_itemId_status_idx" ON "InventoryWriteOffRequest"("locationId", "itemId", "status");

-- CreateIndex
CREATE INDEX "InventoryWriteOffRequest_status_createdAt_idx" ON "InventoryWriteOffRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "InventoryWriteOffRequest_requestedById_idx" ON "InventoryWriteOffRequest"("requestedById");

-- CreateIndex
CREATE INDEX "InventoryLocation_inChargeId_idx" ON "InventoryLocation"("inChargeId");

-- AddForeignKey
ALTER TABLE "InventoryLocation" ADD CONSTRAINT "InventoryLocation_inChargeId_fkey" FOREIGN KEY ("inChargeId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryWriteOffRequest" ADD CONSTRAINT "InventoryWriteOffRequest_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "InventoryLocation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryWriteOffRequest" ADD CONSTRAINT "InventoryWriteOffRequest_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryWriteOffRequest" ADD CONSTRAINT "InventoryWriteOffRequest_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryWriteOffRequest" ADD CONSTRAINT "InventoryWriteOffRequest_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A write-off request must always be for at least one unit.
ALTER TABLE "InventoryWriteOffRequest"
ADD CONSTRAINT "InventoryWriteOffRequest_quantity_positive" CHECK ("quantity" > 0);

