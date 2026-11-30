-- Extension center
CREATE TABLE "Extension" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "engine" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "version" TEXT NOT NULL DEFAULT '',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "allGroups" BOOLEAN NOT NULL DEFAULT true,
    "addedBy" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Extension_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Extension_ownerId_engine_storeId_key" ON "Extension"("ownerId", "engine", "storeId");
ALTER TABLE "Extension" ADD CONSTRAINT "Extension_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "ExtensionGroup" (
    "extensionId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    CONSTRAINT "ExtensionGroup_pkey" PRIMARY KEY ("extensionId", "groupId")
);
CREATE INDEX "ExtensionGroup_groupId_idx" ON "ExtensionGroup"("groupId");
ALTER TABLE "ExtensionGroup" ADD CONSTRAINT "ExtensionGroup_extensionId_fkey" FOREIGN KEY ("extensionId") REFERENCES "Extension"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExtensionGroup" ADD CONSTRAINT "ExtensionGroup_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "ProfileGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;
