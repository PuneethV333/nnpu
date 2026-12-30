-- CreateEnum
CREATE TYPE "InventoryTransactionType" AS ENUM ('Purchase', 'Issue', 'Return', 'WriteOff', 'Adjustment');

-- CreateEnum
CREATE TYPE "InventoryLocationType" AS ENUM ('Classroom', 'Lab', 'Office', 'Other');

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'InventoryLowStock';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "isAccountant" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "InventoryLocation" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "InventoryLocationType" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InventoryLocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryCategory" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InventoryCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryItem" (
    "id" TEXT NOT NULL,
    "categoryId" TEXT,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 0,
    "reorderLevel" INTEGER NOT NULL DEFAULT 0,
    "isReturnable" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "shelf" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InventoryItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryTransaction" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "type" "InventoryTransactionType" NOT NULL,
    "delta" INTEGER NOT NULL,
    "unitCost" INTEGER,
    "vendorName" TEXT,
    "billNumber" TEXT,
    "issuedToId" TEXT,
    "locationId" TEXT,
    "issueId" TEXT,
    "returnedQuantity" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "recordedById" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "actionIndex" INTEGER NOT NULL DEFAULT 0,
    "requestFingerprint" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InventoryTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "InventoryLocation_name_key" ON "InventoryLocation"("name");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryCategory_name_key" ON "InventoryCategory"("name");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryItem_name_key" ON "InventoryItem"("name");

-- CreateIndex
CREATE INDEX "InventoryItem_categoryId_idx" ON "InventoryItem"("categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "InventoryTransaction_requestId_actionIndex_key" ON "InventoryTransaction"("requestId", "actionIndex");

-- CreateIndex
CREATE INDEX "InventoryTransaction_itemId_createdAt_idx" ON "InventoryTransaction"("itemId", "createdAt");

-- CreateIndex
CREATE INDEX "InventoryTransaction_issuedToId_idx" ON "InventoryTransaction"("issuedToId");

-- CreateIndex
CREATE INDEX "InventoryTransaction_locationId_idx" ON "InventoryTransaction"("locationId");

-- CreateIndex
CREATE INDEX "InventoryTransaction_issueId_idx" ON "InventoryTransaction"("issueId");

-- CreateIndex
CREATE INDEX "InventoryTransaction_type_createdAt_idx" ON "InventoryTransaction"("type", "createdAt");

-- AddForeignKey
ALTER TABLE "InventoryItem" ADD CONSTRAINT "InventoryItem_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "InventoryCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryTransaction" ADD CONSTRAINT "InventoryTransaction_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryTransaction" ADD CONSTRAINT "InventoryTransaction_issuedToId_fkey" FOREIGN KEY ("issuedToId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryTransaction" ADD CONSTRAINT "InventoryTransaction_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "InventoryLocation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryTransaction" ADD CONSTRAINT "InventoryTransaction_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InventoryTransaction" ADD CONSTRAINT "InventoryTransaction_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "InventoryTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Inventory invariants enforced by the database, not only by service code.
ALTER TABLE "InventoryItem"
ADD CONSTRAINT "InventoryItem_quantity_nonnegative" CHECK ("quantity" >= 0),
ADD CONSTRAINT "InventoryItem_reorderLevel_nonnegative" CHECK ("reorderLevel" >= 0);

ALTER TABLE "InventoryTransaction"
ADD CONSTRAINT "InventoryTransaction_delta_nonzero" CHECK ("delta" <> 0),
ADD CONSTRAINT "InventoryTransaction_type_sign" CHECK (
    ("type" = 'Purchase' AND "delta" > 0)
    OR ("type" = 'Return' AND "delta" > 0)
    OR ("type" = 'Issue' AND "delta" < 0)
    OR ("type" = 'WriteOff' AND "delta" < 0)
    OR ("type" = 'Adjustment')
),
ADD CONSTRAINT "InventoryTransaction_returnedQuantity_nonnegative" CHECK ("returnedQuantity" >= 0),
ADD CONSTRAINT "InventoryTransaction_returnedQuantity_bounds" CHECK (
    ("type" = 'Issue' AND "returnedQuantity" <= -"delta")
    OR ("type" <> 'Issue' AND "returnedQuantity" = 0)
),
ADD CONSTRAINT "InventoryTransaction_issue_target" CHECK (
    "type" <> 'Issue' OR "issuedToId" IS NOT NULL OR "locationId" IS NOT NULL
);

-- Seed the standard science/computer labs once. Prisma's cuid() and @updatedAt
-- defaults do not run for raw SQL, so id and updatedAt are supplied explicitly.
INSERT INTO "InventoryLocation" ("id", "name", "type", "isActive", "createdAt", "updatedAt")
VALUES
    ('inv-loc-chemistry-lab', 'Chemistry Lab', 'Lab', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('inv-loc-physics-lab', 'Physics Lab', 'Lab', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('inv-loc-biology-lab', 'Biology Lab', 'Lab', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('inv-loc-computer-lab', 'Computer Lab', 'Lab', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("name") DO NOTHING;
