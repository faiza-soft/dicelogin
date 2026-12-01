-- Proxy check details and backup proxies
-- AlterTable
ALTER TABLE "Profile" ADD COLUMN     "backupProxyIds" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "SavedProxy" ADD COLUMN     "checkIsp" TEXT,
ADD COLUMN     "checkKind" TEXT,
ADD COLUMN     "checkLatencyMs" INTEGER,
ADD COLUMN     "checkTimezone" TEXT;

