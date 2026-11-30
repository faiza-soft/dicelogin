-- AlterTable
ALTER TABLE "User" ADD COLUMN     "referralCode" TEXT,
ADD COLUMN     "verificationCode" TEXT,
ALTER COLUMN "name" DROP NOT NULL;
