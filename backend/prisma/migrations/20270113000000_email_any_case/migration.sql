-- Accounts are found by email however it's written (Joy@ = joy@): keeps that lookup fast.
-- Not unique: two accounts that differ only in capitals may exist from before.
CREATE INDEX "User_email_lower_idx" ON "User" (lower("email"));
