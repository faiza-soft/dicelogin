-- Profile numbers (#1, #2 …) per account, in the order the profiles were made; the counter only goes up
ALTER TABLE "User" ADD COLUMN "profileCounter" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Profile" ADD COLUMN "number" INTEGER NOT NULL DEFAULT 0;

UPDATE "Profile" p SET "number" = n.rn
FROM (SELECT "id", ROW_NUMBER() OVER (PARTITION BY "userId" ORDER BY "createdAt", "id") AS rn FROM "Profile") n
WHERE n."id" = p."id";

UPDATE "User" u SET "profileCounter" = c.cnt
FROM (SELECT "userId", MAX("number") AS cnt FROM "Profile" GROUP BY "userId") c
WHERE c."userId" = u."id";

CREATE INDEX "Profile_userId_number_idx" ON "Profile"("userId", "number");
