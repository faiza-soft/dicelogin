-- The number of browser profiles picks the plan; the team doesn't. Pro goes up to 100 profiles; Business starts
-- above that, at 150 profiles (its next pack of 50) with 3 team members included, and goes up to 3,000 profiles.
-- More than 3,000 profiles is a Custom plan. Both plans take up to 30 team members, so adding people never
-- moves you to another plan.
UPDATE "Plan" SET
  "maxProfiles" = 100,
  "maxMembers" = 30,
  "features" = ARRAY['Up to 100 profiles', 'Up to 30 team members', 'Every feature, API and automation included', 'Cloud sync (5 GB)', 'Email support'],
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'pro';

UPDATE "Plan" SET
  "profileLimit" = 150,
  "maxProfiles" = 3000,
  "features" = ARRAY['Up to 3,000 profiles', 'Up to 30 team members', 'Every feature, API and automation included', 'Cloud sync (50 GB)', 'Priority support'],
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'business';
