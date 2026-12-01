-- Settings history per profile
CREATE TABLE "ProfileRevision" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "settings" TEXT NOT NULL,
    "changedBy" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProfileRevision_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ProfileRevision_profileId_createdAt_idx" ON "ProfileRevision"("profileId", "createdAt");
