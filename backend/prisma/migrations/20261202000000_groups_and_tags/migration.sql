-- Groups & Tags
CREATE TABLE "ProfileGroup" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT 'slate',
    "remark" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ProfileGroup_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ProfileGroup_userId_name_key" ON "ProfileGroup"("userId", "name");
ALTER TABLE "ProfileGroup" ADD CONSTRAINT "ProfileGroup_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Profile" ADD COLUMN "groupId" TEXT,
ADD COLUMN "tags" TEXT[] DEFAULT ARRAY[]::TEXT[];
CREATE INDEX "Profile_groupId_idx" ON "Profile"("groupId");
ALTER TABLE "Profile" ADD CONSTRAINT "Profile_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "ProfileGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;
