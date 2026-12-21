ALTER TYPE "AnnouncementTypes" ADD VALUE 'Exam';

ALTER TABLE "Announcement"
ADD COLUMN "examEndsAt" TIMESTAMP(3);
