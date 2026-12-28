-- Team: an Admin or Manager may be kept from deleting profiles, or from exporting them and their cookies
ALTER TABLE "TeamMember" ADD COLUMN "canDelete" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "TeamMember" ADD COLUMN "canExport" BOOLEAN NOT NULL DEFAULT true;
