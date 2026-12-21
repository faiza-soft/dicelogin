-- AlterTable
ALTER TABLE "Profile" ADD COLUMN     "quickDeviceId" TEXT,
ADD COLUMN     "statusId" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "statusesSeeded" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "ProfileStatus" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT 'slate',
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProfileStatus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProfileFavorite" (
    "userId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProfileFavorite_pkey" PRIMARY KEY ("userId","profileId")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProfileStatus_userId_name_key" ON "ProfileStatus"("userId", "name");

-- CreateIndex
CREATE INDEX "ProfileFavorite_profileId_idx" ON "ProfileFavorite"("profileId");

-- CreateIndex
CREATE INDEX "Profile_statusId_idx" ON "Profile"("statusId");

-- CreateIndex
CREATE INDEX "Profile_quickDeviceId_idx" ON "Profile"("quickDeviceId");

-- AddForeignKey
ALTER TABLE "Profile" ADD CONSTRAINT "Profile_statusId_fkey" FOREIGN KEY ("statusId") REFERENCES "ProfileStatus"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProfileStatus" ADD CONSTRAINT "ProfileStatus_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProfileFavorite" ADD CONSTRAINT "ProfileFavorite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProfileFavorite" ADD CONSTRAINT "ProfileFavorite_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

