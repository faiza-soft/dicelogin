-- Team: a member's own profile limit, and the IPs members may use the workspace from
ALTER TABLE "User" ADD COLUMN "teamAllowedIps" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "TeamMember" ADD COLUMN "profileLimit" INTEGER;
ALTER TABLE "Profile" ADD COLUMN "createdById" TEXT;
CREATE INDEX "Profile_userId_createdById_idx" ON "Profile"("userId", "createdById");
