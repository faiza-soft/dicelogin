-- CreateTable
CREATE TABLE "PaymentGateway" (
    "provider" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "credentials" TEXT NOT NULL DEFAULT '',
    "hints" JSONB NOT NULL DEFAULT '{}',
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentGateway_pkey" PRIMARY KEY ("provider")
);

-- CreateTable
CREATE TABLE "GatewayPayment" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerRef" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "status" TEXT NOT NULL DEFAULT 'pending',
    "providerStatus" TEXT NOT NULL DEFAULT '',
    "amountPaid" INTEGER,
    "paidWith" TEXT NOT NULL DEFAULT '',
    "txId" TEXT,
    "note" TEXT NOT NULL DEFAULT '',
    "expiresAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GatewayPayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GatewayPayment_invoiceId_idx" ON "GatewayPayment"("invoiceId");

-- CreateIndex
CREATE INDEX "GatewayPayment_status_createdAt_idx" ON "GatewayPayment"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "GatewayPayment_provider_providerRef_key" ON "GatewayPayment"("provider", "providerRef");

-- CreateIndex
CREATE UNIQUE INDEX "GatewayPayment_provider_orderId_key" ON "GatewayPayment"("provider", "orderId");

-- AddForeignKey
ALTER TABLE "GatewayPayment" ADD CONSTRAINT "GatewayPayment_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
