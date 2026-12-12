-- A Pro plan between Free and Business. Pro and Business sizes don't overlap: Pro is 10 to 90 profiles and
-- up to 2 team members; Business starts at 100 profiles with 3 members included. The pricing page moves the
-- choice to the plan that fits the size picked.

-- the old Pro plan keeps its subscribers and invoices under a new id (they follow: ON UPDATE CASCADE)
UPDATE "Plan" SET "id" = 'pro_classic', "name" = 'Pro Classic', "isPublic" = false, "highlight" = false, "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = 'pro';
UPDATE "Coupon" SET "planIds" = array_replace("planIds", 'pro', 'pro_classic') WHERE 'pro' = ANY("planIds");

-- Pro: 10 profiles included, more in packs of 10 ($1 a month each), members $2 a month each, up to 90 / 2
INSERT INTO "Plan" ("id", "name", "description", "priceMonthly", "priceYearly", "profileLimit", "memberLimit", "syncStorageMb", "snapshotsKept", "apiRpm",
  "addonProfileStep", "addonProfilePrice", "addonMemberPrice", "maxProfiles", "maxMembers", "features", "highlight", "isPublic", "sortOrder", "updatedAt")
VALUES ('pro', 'Pro', 'For one person or a pair running a few dozen accounts.', 300, 3000, 10, 0, 5120, 10, 120,
  10, 100, 200, 90, 2,
  ARRAY['10 to 90 profiles', 'Up to 2 team members', 'Every feature, API and automation included', 'Cloud sync (5 GB)', 'Email support'],
  false, true, 1, CURRENT_TIMESTAMP);

-- Business now starts where Pro ends: 100 profiles and 3 team members included
UPDATE "Plan" SET
  "priceMonthly" = 1000, "priceYearly" = 10000, "profileLimit" = 100, "memberLimit" = 3,
  "features" = ARRAY['100 to 5,000 profiles', '3 to 30 team members', 'Every feature, API and automation included', 'Cloud sync (50 GB)', 'Priority support'],
  "sortOrder" = 2, "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'business';
