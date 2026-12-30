-- CreateEnum
CREATE TYPE "InventoryFineStatus" AS ENUM ('Pending', 'Paid', 'Waived');

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'InventoryFineAdded';

-- CreateTable
CREATE TABLE "InventoryFine" (
    "id" TEXT NOT NULL,
    "writeOffRequestId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "status" "InventoryFineStatus" NOT NULL DEFAULT 'Pending',
    "createdById" TEXT NOT NULL,
    "settledById" TEXT,
    "settledAt" TIMESTAMP(3),
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InventoryFine_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "InventoryFine_one_active_per_write_off" ON "InventoryFine"("writeOffRequestId") WHERE ("status" <> 'Waived'::"InventoryFineStatus");

-- CreateIndex
CREATE INDEX "InventoryFine_studentId_status_idx" ON "InventoryFine"("studentId", "status");

-- CreateIndex
CREATE INDEX "InventoryFine_writeOffRequestId_createdAt_idx" ON "InventoryFine"("writeOffRequestId", "createdAt");

-- AddForeignKey
ALTER TABLE "InventoryFine" ADD CONSTRAINT "InventoryFine_writeOffRequestId_fkey" FOREIGN KEY ("writeOffRequestId") REFERENCES "InventoryWriteOffRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryFine" ADD CONSTRAINT "InventoryFine_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryFine" ADD CONSTRAINT "InventoryFine_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryFine" ADD CONSTRAINT "InventoryFine_settledById_fkey" FOREIGN KEY ("settledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A fine must always be for a positive whole-rupee amount.
ALTER TABLE "InventoryFine"
ADD CONSTRAINT "InventoryFine_amount_positive" CHECK ("amount" > 0);
