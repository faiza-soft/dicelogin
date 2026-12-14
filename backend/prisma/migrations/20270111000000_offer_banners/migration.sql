-- CreateTable
CREATE TABLE "OfferBanner" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "mobileImageUrl" TEXT NOT NULL DEFAULT '',
    "alt" TEXT NOT NULL,
    "linkUrl" TEXT NOT NULL DEFAULT '/signup',
    "placements" TEXT[] DEFAULT ARRAY['home', 'pricing']::TEXT[],
    "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endsAt" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdBy" TEXT NOT NULL DEFAULT '',
    "updatedBy" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OfferBanner_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OfferBanner_active_startsAt_idx" ON "OfferBanner"("active", "startsAt");

-- The launch offer's banner (it used to be in the website's code): until the offer ends
INSERT INTO "OfferBanner" ("id", "title", "imageUrl", "alt", "linkUrl", "placements", "startsAt", "endsAt", "active", "sortOrder", "createdBy", "updatedBy", "updatedAt")
VALUES (
  'launch-offer-2026',
  'Launch offer — free until 31 December 2026',
  '/images/launch-offer-banner.jpg',
  'Launch offer: everything in DiceLogin is free and unlimited until 31 December 2026 — unlimited browser profiles, every feature, cloud sync, automation and API. No credit card needed. Start free.',
  '/signup',
  ARRAY['home', 'pricing']::TEXT[],
  '2026-12-01 00:00:00',
  '2027-01-01 00:00:00',
  true,
  0,
  'system',
  'system',
  CURRENT_TIMESTAMP
);
