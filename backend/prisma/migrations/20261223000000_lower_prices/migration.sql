-- Lower prices (cents). Yearly = 10 months (2 months free).
UPDATE "Plan" SET "priceMonthly" = 500,  "priceYearly" = 5000,  "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = 'solo';
UPDATE "Plan" SET "priceMonthly" = 1500, "priceYearly" = 15000, "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = 'pro';
UPDATE "Plan" SET "priceMonthly" = 3900, "priceYearly" = 39000, "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = 'team';
UPDATE "Plan" SET "priceMonthly" = 9900, "priceYearly" = 99000, "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = 'business';
