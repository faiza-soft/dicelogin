-- Running state: which computer has a profile open
CREATE TABLE "ProfileLock" (
    "profileId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "deviceName" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "heartbeatAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProfileLock_pkey" PRIMARY KEY ("profileId")
);
CREATE INDEX "ProfileLock_deviceId_idx" ON "ProfileLock"("deviceId");
ALTER TABLE "ProfileLock" ADD CONSTRAINT "ProfileLock_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
