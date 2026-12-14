// A payment gateway driver: what credentials it needs, how a payment starts, how its webhook is checked
// and how to ask it about a payment. One file per gateway (cryptomus.ts); index.ts lists them.

export type GatewayField = {
  key: string;
  label: string;
  /** secrets are stored encrypted and never sent back (only their last 4 characters) */
  secret: boolean;
  help?: string;
};

export type Credentials = Record<string, string>;

export type StartArgs = {
  /** our id for this try, unique per gateway */
  orderId: string;
  /** in cents */
  amount: number;
  currency: string;
  callbackUrl: string;
  returnUrl: string;
  successUrl: string;
  /** seconds the payment page stays open */
  lifetime: number;
};

export type Started = { providerRef: string; url: string; expiresAt: Date | null };

/** our words for a gateway payment */
export type GatewayStatus = "pending" | "paid" | "wrong_amount" | "expired" | "failed";

export type PaymentState = {
  status: GatewayStatus;
  /** the gateway's own word */
  providerStatus: string;
  /** in cents (USD) */
  amountPaid: number | null;
  /** e.g. "25.3 USDT (TRON)" */
  paidWith: string;
  txId: string | null;
};

export type WebhookRef = { providerRef: string; orderId: string };

export interface GatewayDriver {
  id: string;
  name: string;
  description: string;
  /** where staff find the credentials */
  setupHelp: string;
  fields: GatewayField[];
  start(creds: Credentials, args: StartArgs): Promise<Started>;
  /** a webhook that isn't really from the gateway throws */
  verifyWebhook(creds: Credentials, body: unknown): WebhookRef;
  /** the gateway's own answer (a webhook is only a hint: this is what counts) */
  fetchState(creds: Credentials, ref: WebhookRef): Promise<PaymentState>;
  /** throws when the credentials don't work */
  test(creds: Credentials): Promise<void>;
}

/** fetch, swappable in tests */
export const gatewayHttp = { fetch: (input: string, init?: RequestInit) => fetch(input, init) };

export class GatewayError extends Error {
  constructor(
    message: string,
    /** true: the credentials were refused */
    public readonly auth = false,
  ) {
    super(message);
  }
}
