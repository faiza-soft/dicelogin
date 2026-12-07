-- Add-ons inside a plan: more profiles (in packs) and more team members, priced per month.
ALTER TABLE "Plan" ADD COLUMN "addonProfileStep" INTEGER NOT NULL DEFAULT 20;
ALTER TABLE "Plan" ADD COLUMN "addonProfilePrice" INTEGER NOT NULL DEFAULT 100;
ALTER TABLE "Plan" ADD COLUMN "addonMemberPrice" INTEGER NOT NULL DEFAULT 200;
-- the free plan has no add-ons
UPDATE "Plan" SET "addonProfilePrice" = 0, "addonMemberPrice" = 0 WHERE "priceMonthly" = 0;

ALTER TABLE "Subscription" ADD COLUMN "extraProfiles" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Subscription" ADD COLUMN "extraMembers" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "Invoice" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'plan';
ALTER TABLE "Invoice" ADD COLUMN "extraProfiles" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Invoice" ADD COLUMN "extraMembers" INTEGER NOT NULL DEFAULT 0;
