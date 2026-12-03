-- Launch pricing: everything free until the end of 2026 (the "launchPromo" setting), then paid plans only.
-- Prices are in cents; yearly = monthly x 12 with 40% off.

-- Free: no profiles of its own after the launch offer (staff can give it some in Admin -> Plans)
UPDATE "Plan" SET
  "description" = 'Sign in, keep your data and choose a plan.',
  "profileLimit" = 0, "memberLimit" = 0, "syncStorageMb" = 0, "snapshotsKept" = 0, "apiRpm" = 0,
  "features" = ARRAY['Keep your account and data'],
  "isPublic" = false, "highlight" = false, "sortOrder" = 0, "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'free';

UPDATE "Plan" SET
  "name" = 'Starter', "description" = 'For one person with many accounts.',
  "priceMonthly" = 700, "priceYearly" = 5000,
  "profileLimit" = 50, "memberLimit" = 0, "syncStorageMb" = 5120, "snapshotsKept" = 10, "apiRpm" = 60,
  "features" = ARRAY['50 profiles', 'Every feature, API and automation included', 'Cloud sync (5 GB)', 'Email support'],
  "highlight" = false, "sortOrder" = 1, "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'solo';

INSERT INTO "Plan" ("id", "name", "description", "priceMonthly", "priceYearly", "profileLimit", "memberLimit", "syncStorageMb", "snapshotsKept", "apiRpm", "features", "highlight", "sortOrder", "updatedAt")
VALUES ('pro', 'Pro', 'For people who run many accounts every day.', 2500, 18000, 300, 3, 20480, 10, 120,
  ARRAY['300 profiles', '3 team members', 'Every feature, API and automation included', 'Cloud sync (20 GB)', 'Email support'], true, 2, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

UPDATE "Plan" SET
  "name" = 'Team', "description" = 'For teams that share profiles.',
  "priceMonthly" = 5900, "priceYearly" = 42500,
  "profileLimit" = 1000, "memberLimit" = 10, "syncStorageMb" = 102400, "snapshotsKept" = 20, "apiRpm" = 300,
  "features" = ARRAY['1,000 profiles', '10 team members', 'Every feature, API and automation included', 'Cloud sync (100 GB)', 'Priority support'],
  "highlight" = false, "sortOrder" = 3, "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'team';

UPDATE "Plan" SET
  "name" = 'Business', "description" = 'For agencies and large teams.',
  "priceMonthly" = 14900, "priceYearly" = 107000,
  "profileLimit" = 5000, "memberLimit" = 30, "syncStorageMb" = 512000, "snapshotsKept" = 30, "apiRpm" = 600,
  "features" = ARRAY['5,000 profiles', '30 team members', 'Every feature, API and automation included', 'Cloud sync (500 GB)', 'Priority support'],
  "highlight" = false, "sortOrder" = 4, "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'business';

-- The launch offer ends at the start of 1 January 2027 (UTC). Staff can change or end it in Admin -> Plans.
INSERT INTO "SystemSetting" ("key", "value", "updatedBy", "updatedAt")
VALUES ('launchPromo', '{"until": "2027-01-01T00:00:00.000Z"}', 'migration', CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;
