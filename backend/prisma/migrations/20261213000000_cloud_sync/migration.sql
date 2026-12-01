-- Cloud sync: snapshots, workspace keys, plan quotas
-- AlterTable
ALTER TABLE "Plan" ADD COLUMN     "snapshotsKept" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "syncStorageMb" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Profile" ADD COLUMN     "cloudSync" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "ProfileSnapshot" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "createdById" TEXT,
    "createdBy" TEXT NOT NULL DEFAULT '',
    "deviceName" TEXT NOT NULL DEFAULT '',
    "engine" TEXT NOT NULL,
    "sizeBytes" BIGINT NOT NULL DEFAULT 0,
    "sha256" TEXT NOT NULL DEFAULT '',
    "storageKey" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'auto',
    "status" TEXT NOT NULL DEFAULT 'pending',
    "note" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProfileSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkspaceKey" (
    "ownerId" TEXT NOT NULL,
    "encryptedKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkspaceKey_pkey" PRIMARY KEY ("ownerId")
);

-- CreateIndex
CREATE INDEX "ProfileSnapshot_profileId_status_createdAt_idx" ON "ProfileSnapshot"("profileId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "ProfileSnapshot_ownerId_status_idx" ON "ProfileSnapshot"("ownerId", "status");

-- CreateIndex
CREATE INDEX "ProfileSnapshot_storageKey_idx" ON "ProfileSnapshot"("storageKey");


-- Cloud storage per plan (whole workspace) and automatic backups kept per profile
UPDATE "Plan" SET "syncStorageMb" = 100,    "snapshotsKept" = 2  WHERE "id" = 'free';
UPDATE "Plan" SET "syncStorageMb" = 2048,   "snapshotsKept" = 10 WHERE "id" = 'solo';
UPDATE "Plan" SET "syncStorageMb" = 20480,  "snapshotsKept" = 10 WHERE "id" = 'team';
UPDATE "Plan" SET "syncStorageMb" = 102400, "snapshotsKept" = 20 WHERE "id" = 'business';
