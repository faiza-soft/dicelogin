-- An installer link for each system (Windows, macOS, Linux)
ALTER TABLE "AppRelease" ADD COLUMN "downloads" JSONB NOT NULL DEFAULT '{}';
