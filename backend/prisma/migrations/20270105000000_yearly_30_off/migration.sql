-- Paying yearly takes 30% off twelve months (it was two months free). Pro stays $3 a month ($25.20 a year);
-- Business is $18 a month ($151.20 a year) for 150 profiles and 3 team members, so it starts where Pro's
-- biggest size (100 profiles and 3 members) ends. Add-ons stay $1 a pack and $2 a member a month.
UPDATE "Plan" SET "priceYearly" = 2520, "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = 'pro';
UPDATE "Plan" SET "priceMonthly" = 1800, "priceYearly" = 15120, "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = 'business';
