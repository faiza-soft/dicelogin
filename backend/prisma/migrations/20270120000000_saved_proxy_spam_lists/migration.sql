-- Proxy check: spam lists that name the IP, and whether it is a known proxy / VPN
ALTER TABLE "SavedProxy" ADD COLUMN "checkSpamLists" TEXT;
ALTER TABLE "SavedProxy" ADD COLUMN "checkKnownProxy" BOOLEAN;
