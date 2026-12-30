-- A lab in-charge can propose a student fine while reporting a broken/lost item.
-- The actual InventoryFine row is created only when an admin approves the report.
ALTER TABLE "InventoryWriteOffRequest"
ADD COLUMN "fineStudentId" TEXT,
ADD COLUMN "fineAmount" INTEGER;

-- CreateIndex
CREATE INDEX "InventoryWriteOffRequest_fineStudentId_idx" ON "InventoryWriteOffRequest"("fineStudentId");

-- AddForeignKey
ALTER TABLE "InventoryWriteOffRequest" ADD CONSTRAINT "InventoryWriteOffRequest_fineStudentId_fkey" FOREIGN KEY ("fineStudentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A proposed fine must be a positive whole-rupee amount for a selected student.
ALTER TABLE "InventoryWriteOffRequest"
ADD CONSTRAINT "InventoryWriteOffRequest_fine_amount_positive" CHECK ("fineAmount" IS NULL OR "fineAmount" > 0);

ALTER TABLE "InventoryWriteOffRequest"
ADD CONSTRAINT "InventoryWriteOffRequest_fine_pair" CHECK (("fineStudentId" IS NULL) = ("fineAmount" IS NULL));
