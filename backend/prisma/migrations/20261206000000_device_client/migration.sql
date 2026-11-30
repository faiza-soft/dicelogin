-- Signed-in devices: desktop app or web browser
ALTER TABLE "Device" ADD COLUMN "client" TEXT NOT NULL DEFAULT 'web';
