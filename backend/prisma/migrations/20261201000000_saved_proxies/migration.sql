-- Proxies page: saved proxy list + profile proxy link
CREATE TABLE "SavedProxy" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "type" TEXT NOT NULL DEFAULT 'http',
    "host" TEXT NOT NULL,
    "port" INTEGER NOT NULL,
    "username" TEXT,
    "password" TEXT,
    "changeIpUrl" TEXT,
    "remark" TEXT NOT NULL DEFAULT '',
    "checkedAt" TIMESTAMP(3),
    "checkStatus" TEXT,
    "checkIp" TEXT,
    "checkCountry" TEXT,
    "checkCity" TEXT,
    "checkError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SavedProxy_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SavedProxy_userId_idx" ON "SavedProxy"("userId");
ALTER TABLE "SavedProxy" ADD CONSTRAINT "SavedProxy_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Proxy" ADD COLUMN "savedProxyId" TEXT;
CREATE INDEX "Proxy_savedProxyId_idx" ON "Proxy"("savedProxyId");
ALTER TABLE "Proxy" ADD CONSTRAINT "Proxy_savedProxyId_fkey" FOREIGN KEY ("savedProxyId") REFERENCES "SavedProxy"("id") ON DELETE SET NULL ON UPDATE CASCADE;
