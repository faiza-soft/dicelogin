-- A block (suspension) can end by itself: after this time the account is unblocked on its next request
ALTER TABLE "User" ADD COLUMN "suspendedUntil" TIMESTAMP(3);
