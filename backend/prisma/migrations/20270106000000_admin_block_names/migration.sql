-- Admin → Users says "Block", not "Suspend": the admin log's past entries take the new names too.
UPDATE "AdminAuditLog" SET "action" = 'user.block' WHERE "action" = 'user.suspend';
UPDATE "AdminAuditLog" SET "action" = 'user.unblock' WHERE "action" = 'user.unsuspend';
