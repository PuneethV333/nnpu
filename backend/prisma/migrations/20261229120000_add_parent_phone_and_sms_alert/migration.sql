-- Add optional parent phone for VimaSMS absentee SMS alerts
ALTER TABLE "PersonalDetails" ADD COLUMN "parentPhone" TEXT;

-- In-app/push alert to admins when the sending phone has not claimed the batch
ALTER TYPE "NotificationType" ADD VALUE 'SmsSenderAlert';
