-- CreateEnum
CREATE TYPE "BookCopyStatus" AS ENUM ('Available', 'Issued', 'OnHold', 'Lost', 'Damaged', 'Withdrawn');

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('Waiting', 'Ready', 'Fulfilled', 'Cancelled', 'Expired');

-- CreateEnum
CREATE TYPE "FineReason" AS ENUM ('Overdue', 'Lost', 'Damage');

-- CreateEnum
CREATE TYPE "FineStatus" AS ENUM ('Pending', 'Paid', 'Waived');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'BookIssued';
ALTER TYPE "NotificationType" ADD VALUE 'BookDueSoon';
ALTER TYPE "NotificationType" ADD VALUE 'BookOverdue';
ALTER TYPE "NotificationType" ADD VALUE 'BookReservationReady';
ALTER TYPE "NotificationType" ADD VALUE 'LibraryFineAdded';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "isLibrarian" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "BookCategory" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BookCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Book" (
    "id" TEXT NOT NULL,
    "categoryId" TEXT,
    "title" TEXT NOT NULL,
    "authors" TEXT[],
    "isbn" TEXT,
    "publisher" TEXT,
    "edition" TEXT,
    "language" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Book_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BookCopy" (
    "id" TEXT NOT NULL,
    "bookId" TEXT NOT NULL,
    "accessionNumber" TEXT NOT NULL,
    "status" "BookCopyStatus" NOT NULL DEFAULT 'Available',
    "shelf" TEXT,
    "price" INTEGER,
    "acquiredAt" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BookCopy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BookLoan" (
    "id" TEXT NOT NULL,
    "copyId" TEXT NOT NULL,
    "borrowerId" TEXT NOT NULL,
    "issuedById" TEXT NOT NULL,
    "returnedToId" TEXT,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dueDate" DATE NOT NULL,
    "returnedAt" TIMESTAMP(3),
    "renewCount" INTEGER NOT NULL DEFAULT 0,
    "lastReminderOn" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BookLoan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BookReservation" (
    "id" TEXT NOT NULL,
    "bookId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "copyId" TEXT,
    "status" "ReservationStatus" NOT NULL DEFAULT 'Waiting',
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BookReservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LibraryFine" (
    "id" TEXT NOT NULL,
    "loanId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "reason" "FineReason" NOT NULL,
    "amount" INTEGER NOT NULL,
    "status" "FineStatus" NOT NULL DEFAULT 'Pending',
    "settledById" TEXT,
    "settledAt" TIMESTAMP(3),
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LibraryFine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LibraryPolicy" (
    "id" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "maxBooks" INTEGER NOT NULL,
    "loanDays" INTEGER NOT NULL,
    "maxRenewals" INTEGER NOT NULL DEFAULT 1,
    "finePerDay" INTEGER NOT NULL DEFAULT 0,
    "holdDays" INTEGER NOT NULL DEFAULT 2,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LibraryPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BookCategory_name_key" ON "BookCategory"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Book_isbn_key" ON "Book"("isbn");

-- CreateIndex
CREATE INDEX "Book_title_idx" ON "Book"("title");

-- CreateIndex
CREATE INDEX "Book_categoryId_idx" ON "Book"("categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "BookCopy_accessionNumber_key" ON "BookCopy"("accessionNumber");

-- CreateIndex
CREATE INDEX "BookCopy_bookId_status_idx" ON "BookCopy"("bookId", "status");

-- CreateIndex
CREATE INDEX "BookLoan_copyId_idx" ON "BookLoan"("copyId");

-- CreateIndex
CREATE INDEX "BookLoan_borrowerId_returnedAt_idx" ON "BookLoan"("borrowerId", "returnedAt");

-- CreateIndex
CREATE INDEX "BookLoan_returnedAt_dueDate_idx" ON "BookLoan"("returnedAt", "dueDate");

-- CreateIndex
CREATE UNIQUE INDEX "BookLoan_one_active_per_copy" ON "BookLoan"("copyId") WHERE ("returnedAt" IS NULL);

-- CreateIndex
CREATE INDEX "BookReservation_bookId_status_createdAt_idx" ON "BookReservation"("bookId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "BookReservation_userId_idx" ON "BookReservation"("userId");

-- CreateIndex
CREATE INDEX "BookReservation_status_expiresAt_idx" ON "BookReservation"("status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "BookReservation_one_open_per_user" ON "BookReservation"("bookId", "userId") WHERE (status IN ('Waiting'::"ReservationStatus", 'Ready'::"ReservationStatus"));

-- CreateIndex
CREATE UNIQUE INDEX "BookReservation_one_hold_per_copy" ON "BookReservation"("copyId") WHERE (status = 'Ready'::"ReservationStatus");

-- CreateIndex
CREATE INDEX "LibraryFine_userId_status_idx" ON "LibraryFine"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "LibraryFine_loanId_reason_key" ON "LibraryFine"("loanId", "reason");

-- CreateIndex
CREATE UNIQUE INDEX "LibraryPolicy_role_key" ON "LibraryPolicy"("role");

-- AddForeignKey
ALTER TABLE "Book" ADD CONSTRAINT "Book_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "BookCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookCopy" ADD CONSTRAINT "BookCopy_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookLoan" ADD CONSTRAINT "BookLoan_copyId_fkey" FOREIGN KEY ("copyId") REFERENCES "BookCopy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookLoan" ADD CONSTRAINT "BookLoan_borrowerId_fkey" FOREIGN KEY ("borrowerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookLoan" ADD CONSTRAINT "BookLoan_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookLoan" ADD CONSTRAINT "BookLoan_returnedToId_fkey" FOREIGN KEY ("returnedToId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookReservation" ADD CONSTRAINT "BookReservation_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookReservation" ADD CONSTRAINT "BookReservation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookReservation" ADD CONSTRAINT "BookReservation_copyId_fkey" FOREIGN KEY ("copyId") REFERENCES "BookCopy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryFine" ADD CONSTRAINT "LibraryFine_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "BookLoan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryFine" ADD CONSTRAINT "LibraryFine_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryFine" ADD CONSTRAINT "LibraryFine_settledById_fkey" FOREIGN KEY ("settledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
