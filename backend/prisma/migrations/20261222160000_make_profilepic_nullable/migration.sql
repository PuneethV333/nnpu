-- Make profilePic nullable in PersonalDetails
ALTER TABLE "PersonalDetails" ALTER COLUMN "profilePic" DROP NOT NULL;