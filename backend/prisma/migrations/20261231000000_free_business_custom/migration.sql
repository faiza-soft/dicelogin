-- Pricing is now Free, Business and Custom.
-- Business is one plan sized by the customer: its base profiles plus add-ons, up to maxProfiles / maxMembers.
-- Past that it's a Custom plan (talk to us). The old plans stay for the people on them, but can't be chosen.

-- the most a plan can grow to with add-ons, counting what it includes (0 = no limit)
ALTER TABLE "Plan" ADD COLUMN "maxProfiles" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Plan" ADD COLUMN "maxMembers" INTEGER NOT NULL DEFAULT 0;

-- the old fixed Business plan keeps its subscribers and invoices under a new id (they follow: ON UPDATE CASCADE)
UPDATE "Plan" SET "id" = 'business_classic', "name" = 'Business Classic', "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = 'business';
UPDATE "Coupon" SET "planIds" = array_replace("planIds", 'business', 'business_classic') WHERE 'business' = ANY("planIds");

UPDATE "Plan" SET "isPublic" = false, "highlight" = false, "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" IN ('solo', 'pro', 'team', 'business_classic');

-- Free: a few profiles to try everything
UPDATE "Plan" SET
  "description" = 'Try every feature on a few accounts.',
  "profileLimit" = 5, "memberLimit" = 0, "syncStorageMb" = 500, "snapshotsKept" = 3, "apiRpm" = 30,
  "addonProfilePrice" = 0, "addonMemberPrice" = 0, "maxProfiles" = 0, "maxMembers" = 0,
  "features" = ARRAY['5 profiles', 'Every feature, API and automation included', 'Cloud sync (500 MB)', 'Email support'],
  "isPublic" = true, "highlight" = false, "sortOrder" = 0, "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'free';

-- Business: 50 profiles included, more in packs of 50 ($1 a month each), team members $2 a month each,
-- up to 5,000 profiles and 30 members. Yearly = 10 months.
INSERT INTO "Plan" ("id", "name", "description", "priceMonthly", "priceYearly", "profileLimit", "memberLimit", "syncStorageMb", "snapshotsKept", "apiRpm",
  "addonProfileStep", "addonProfilePrice", "addonMemberPrice", "maxProfiles", "maxMembers", "features", "highlight", "isPublic", "sortOrder", "updatedAt")
VALUES ('business', 'Business', 'Choose the profiles and team you need — the price follows.', 500, 5000, 50, 0, 51200, 20, 300,
  50, 100, 200, 5000, 30,
  ARRAY['50 to 5,000 profiles', 'Up to 30 team members', 'Every feature, API and automation included', 'Cloud sync (50 GB)', 'Priority support'],
  true, true, 1, CURRENT_TIMESTAMP);
