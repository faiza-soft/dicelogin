-- Uploaded pictures can live on Cloudinary (when it's set up) instead of in the database.
-- Rows keep their bytes when they have them; new ones on Cloudinary keep only its id and link.

ALTER TABLE "PaymentMethod" ADD COLUMN "qrUrl" TEXT;
ALTER TABLE "PaymentMethod" ADD COLUMN "qrPublicId" TEXT;

ALTER TABLE "PaymentSubmission" ALTER COLUMN "screenshot" DROP NOT NULL;
ALTER TABLE "PaymentSubmission" ADD COLUMN "screenshotPublicId" TEXT;

ALTER TABLE "ContentMedia" ALTER COLUMN "bytes" DROP NOT NULL;
ALTER TABLE "ContentMedia" ADD COLUMN "cloudPublicId" TEXT;
ALTER TABLE "ContentMedia" ADD COLUMN "cloudUrl" TEXT;
