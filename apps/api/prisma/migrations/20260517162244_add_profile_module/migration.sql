-- CreateTable
CREATE TABLE "Profile" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "remark" TEXT NOT NULL DEFAULT '',
    "cookie" TEXT,
    "browserType" TEXT NOT NULL DEFAULT 'chromium',
    "browserVersion" INTEGER NOT NULL DEFAULT 146,
    "versionMode" TEXT NOT NULL DEFAULT 'auto',
    "os" TEXT NOT NULL DEFAULT 'windows',
    "osVersion" TEXT NOT NULL DEFAULT '11',
    "userAgent" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "Profile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Proxy" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "setting" TEXT NOT NULL DEFAULT 'custom',
    "type" TEXT NOT NULL DEFAULT 'no_proxy',
    "host" TEXT,
    "port" INTEGER,
    "username" TEXT,
    "password" TEXT,
    "changeIpUrl" TEXT,
    "ipChecker" TEXT NOT NULL DEFAULT 'IP2Location',

    CONSTRAINT "Proxy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Platform" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "platform" TEXT NOT NULL DEFAULT '',
    "username" TEXT NOT NULL DEFAULT '',
    "password" TEXT NOT NULL DEFAULT '',
    "twoFAKey" TEXT NOT NULL DEFAULT '',
    "checkUsername" BOOLEAN NOT NULL DEFAULT false,
    "checkCookie" BOOLEAN NOT NULL DEFAULT false,
    "checkCUser" BOOLEAN NOT NULL DEFAULT false,
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Platform_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProfileTab" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ProfileTab_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Fingerprint" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "webrtc" TEXT NOT NULL DEFAULT 'Disabled',
    "timezone" TEXT NOT NULL DEFAULT 'BasedOnIP',
    "timezoneCustom" TEXT,
    "location" TEXT NOT NULL DEFAULT 'BasedOnIP',
    "locationPermission" TEXT NOT NULL DEFAULT 'Ask',
    "language" TEXT NOT NULL DEFAULT 'BasedOnIP',
    "displayLanguage" TEXT NOT NULL DEFAULT 'BasedOnLanguage',
    "customLanguage" TEXT NOT NULL DEFAULT 'English',
    "screenResolution" TEXT NOT NULL DEFAULT 'Predefined',
    "predefinedScreenResolution" TEXT NOT NULL DEFAULT 'Based on User-Agent',
    "fonts" TEXT NOT NULL DEFAULT 'Default',
    "canvasEnabled" BOOLEAN NOT NULL DEFAULT false,
    "canvasNoiseId" TEXT NOT NULL DEFAULT '',
    "webglImageEnabled" BOOLEAN NOT NULL DEFAULT false,
    "webglImageNoiseId" TEXT NOT NULL DEFAULT '',
    "audioContextEnabled" BOOLEAN NOT NULL DEFAULT true,
    "audioContextNoiseId" TEXT NOT NULL DEFAULT '',
    "mediaDeviceEnabled" BOOLEAN NOT NULL DEFAULT true,
    "mediaDeviceAuto" BOOLEAN NOT NULL DEFAULT true,
    "mediaDeviceMic" INTEGER NOT NULL DEFAULT 1,
    "mediaDeviceSpeaker" INTEGER NOT NULL DEFAULT 1,
    "mediaDeviceCamera" INTEGER NOT NULL DEFAULT 1,
    "clientRectsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "clientRectsNoiseId" TEXT NOT NULL DEFAULT '',
    "speechVoicesEnabled" BOOLEAN NOT NULL DEFAULT true,
    "webglMetadata" TEXT NOT NULL DEFAULT 'Custom',
    "webglVendor" TEXT NOT NULL DEFAULT '',
    "webglRenderer" TEXT NOT NULL DEFAULT '',
    "webglRendererFull" TEXT NOT NULL DEFAULT '',
    "webgpu" TEXT NOT NULL DEFAULT 'BasedOnWebGL',
    "cpuMode" TEXT NOT NULL DEFAULT 'Custom',
    "cpuCore" TEXT NOT NULL DEFAULT '12 cores',
    "ramMode" TEXT NOT NULL DEFAULT 'Custom',
    "ramSize" TEXT NOT NULL DEFAULT '16 GB',
    "deviceNameMode" TEXT NOT NULL DEFAULT 'Custom',
    "deviceNameValue" TEXT NOT NULL DEFAULT '',
    "macAddressMode" TEXT NOT NULL DEFAULT 'Custom',
    "macAddressValue" TEXT NOT NULL DEFAULT '',
    "doNotTrack" TEXT NOT NULL DEFAULT 'Default',
    "portScanProtection" TEXT NOT NULL DEFAULT 'Enable',
    "hardwareAcceleration" TEXT NOT NULL DEFAULT 'Default',
    "disableTLS" TEXT NOT NULL DEFAULT 'Close',

    CONSTRAINT "Fingerprint_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Proxy_profileId_key" ON "Proxy"("profileId");

-- CreateIndex
CREATE UNIQUE INDEX "Fingerprint_profileId_key" ON "Fingerprint"("profileId");

-- AddForeignKey
ALTER TABLE "Profile" ADD CONSTRAINT "Profile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Proxy" ADD CONSTRAINT "Proxy_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Platform" ADD CONSTRAINT "Platform_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProfileTab" ADD CONSTRAINT "ProfileTab_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fingerprint" ADD CONSTRAINT "Fingerprint_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
