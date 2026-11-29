-- Soft delete: Trash থেকে restore করা যায়
ALTER TABLE "Profile" ADD COLUMN "deletedAt" TIMESTAMP(3);
CREATE INDEX "Profile_userId_deletedAt_idx" ON "Profile"("userId", "deletedAt");
