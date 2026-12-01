-- Profile templates
CREATE TABLE "ProfileTemplate" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "settings" JSONB NOT NULL,
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProfileTemplate_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProfileTemplate_ownerId_name_key" ON "ProfileTemplate"("ownerId", "name");

-- What the desktop app clears after a profile closes
ALTER TABLE "Profile" ADD COLUMN     "clearOnClose" TEXT NOT NULL DEFAULT 'none';
