-- Business no longer includes 3 team members: like on Pro, each member is an add-on ($2 a month). The price stays.
-- Whoever already has Business keeps the seats they have until their paid period ends: the seats the plan
-- included become add-ons on their subscription, at no charge now. At renewal they are priced like any other
-- add-on, and the customer can choose fewer.
UPDATE "Subscription" s SET
  "extraMembers" = s."extraMembers" + p."memberLimit",
  "updatedAt" = CURRENT_TIMESTAMP
FROM "Plan" p
WHERE p."id" = 'business' AND s."planId" = p."id" AND s."status" = 'active' AND s."currentPeriodEnd" > CURRENT_TIMESTAMP;

-- Invoices waiting to be paid were made with those seats in the price: they still bring them.
UPDATE "Invoice" i SET
  "extraMembers" = i."extraMembers" + p."memberLimit",
  "updatedAt" = CURRENT_TIMESTAMP
FROM "Plan" p
WHERE p."id" = 'business' AND i."planId" = p."id" AND i."status" = 'open';

UPDATE "Plan" SET "memberLimit" = 0, "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = 'business';
