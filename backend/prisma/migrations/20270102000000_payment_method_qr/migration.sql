-- A payment method can show its own QR code (a screenshot from the wallet / exchange) instead of one made from the address
ALTER TABLE "PaymentMethod" ADD COLUMN "qrImage" BYTEA;
ALTER TABLE "PaymentMethod" ADD COLUMN "qrImageType" TEXT;
