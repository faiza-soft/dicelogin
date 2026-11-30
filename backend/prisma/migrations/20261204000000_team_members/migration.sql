-- Team / Members
CREATE TYPE "TeamRole" AS ENUM ('ADMIN', 'MANAGER', 'MEMBER');

CREATE TABLE "TeamMember" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "userId" TEXT,
    "email" TEXT NOT NULL,
    "role" "TeamRole" NOT NULL DEFAULT 'MEMBER',
    "status" TEXT NOT NULL DEFAULT 'pending',
    "invitedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "joinedAt" TIMESTAMP(3),
    CONSTRAINT "TeamMember_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TeamMember_ownerId_email_key" ON "TeamMember"("ownerId", "email");
CREATE INDEX "TeamMember_userId_idx" ON "TeamMember"("userId");
CREATE INDEX "TeamMember_email_idx" ON "TeamMember"("email");
ALTER TABLE "TeamMember" ADD CONSTRAINT "TeamMember_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TeamMember" ADD CONSTRAINT "TeamMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "TeamMemberGroup" (
    "memberId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    CONSTRAINT "TeamMemberGroup_pkey" PRIMARY KEY ("memberId", "groupId")
);
CREATE INDEX "TeamMemberGroup_groupId_idx" ON "TeamMemberGroup"("groupId");
ALTER TABLE "TeamMemberGroup" ADD CONSTRAINT "TeamMemberGroup_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "TeamMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TeamMemberGroup" ADD CONSTRAINT "TeamMemberGroup_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "ProfileGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProfileLock" ADD COLUMN "userEmail" TEXT NOT NULL DEFAULT '';
