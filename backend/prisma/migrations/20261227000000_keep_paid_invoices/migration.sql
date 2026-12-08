-- Paid invoices outlive a deleted account (kept for the books); each invoice keeps the billed email
ALTER TABLE "Invoice" ADD COLUMN "customerEmail" TEXT NOT NULL DEFAULT '';
UPDATE "Invoice" i SET "customerEmail" = u."email" FROM "User" u WHERE u."id" = i."userId";

ALTER TABLE "Invoice" DROP CONSTRAINT "Invoice_userId_fkey";
ALTER TABLE "Invoice" ALTER COLUMN "userId" DROP NOT NULL;
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
