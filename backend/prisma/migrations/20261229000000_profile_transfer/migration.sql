-- CreateTable
CREATE TABLE "ProfileTransfer" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fromUserId" TEXT NOT NULL,
    "fromEmail" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL DEFAULT '',
    "toUserId" TEXT NOT NULL,
    "toEmail" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "withData" BOOLEAN NOT NULL DEFAULT true,
    "profileIds" TEXT[],
    "profiles" JSONB NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "finishedAt" TIMESTAMP(3),
    "error" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "ProfileTransfer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProfileTransfer_fromUserId_status_idx" ON "ProfileTransfer"("fromUserId", "status");

-- CreateIndex
CREATE INDEX "ProfileTransfer_toUserId_status_idx" ON "ProfileTransfer"("toUserId", "status");

-- CreateIndex
CREATE INDEX "ProfileTransfer_status_expiresAt_idx" ON "ProfileTransfer"("status", "expiresAt");
