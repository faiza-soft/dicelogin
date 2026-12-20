-- CreateTable
CREATE TABLE "LimitGrant" (
    "userId" TEXT NOT NULL,
    "profileLimit" INTEGER,
    "memberLimit" INTEGER,
    "syncStorageMb" INTEGER,
    "snapshotsKept" INTEGER,
    "apiRpm" INTEGER,
    "until" TIMESTAMP(3),
    "reason" TEXT NOT NULL DEFAULT '',
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LimitGrant_pkey" PRIMARY KEY ("userId")
);

-- AddForeignKey
ALTER TABLE "LimitGrant" ADD CONSTRAINT "LimitGrant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

