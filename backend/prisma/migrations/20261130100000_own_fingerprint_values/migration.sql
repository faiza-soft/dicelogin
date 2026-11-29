-- DiceLogin-এর নিজস্ব মান (AdsPower-এর শব্দ বাদ)। শুধু যে ৩টা setting app ব্যবহার করে।
ALTER TABLE "Fingerprint" ALTER COLUMN "webrtc" SET DEFAULT 'protect';
ALTER TABLE "Fingerprint" ALTER COLUMN "language" SET DEFAULT 'system';
ALTER TABLE "Fingerprint" ALTER COLUMN "customLanguage" SET DEFAULT '';

-- পুরনো মান → নতুন মান
UPDATE "Fingerprint" SET "webrtc" = 'default' WHERE "webrtc" IN ('Real', 'real');
UPDATE "Fingerprint" SET "webrtc" = 'protect' WHERE "webrtc" NOT IN ('protect', 'public_only', 'default');
UPDATE "Fingerprint" SET "language" = 'system' WHERE "language" NOT IN ('system', 'custom');
UPDATE "Fingerprint" SET "customLanguage" = '' WHERE "language" = 'system' OR "customLanguage" !~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,4})?$';
