import type { ApiPlan } from "@/lib/money";

export type Interval = "month" | "year";

export type Invoice = {
  id: string;
  number: string;
  planId: string;
  interval: Interval;
  /** plan = a plan for a full period; addons = more add-ons for the rest of the period; custom = made by us at its own price */
  kind: "plan" | "addons" | "custom";
  extraProfiles: number;
  extraMembers: number;
  description: string;
  subtotal: number;
  discount: number;
  total: number;
  currency: string;
  couponCode: string | null;
  /** the discount when it isn't a coupon, e.g. "Invited by a friend (10% off)" */
  discountLabel: string;
  /** account credit taken off (already out of total) */
  creditUsed: number;
  status: "open" | "paid" | "void" | "refunded";
  /** what actually arrived (cents), set when paid */
  amountPaid: number | null;
  paidAt: string | null;
  refundedAt: string | null;
  voidedAt: string | null;
  /** pay by (invoices we made for you) */
  dueAt: string | null;
  /** a note from us on the invoice */
  note: string;
  createdAt: string;
};

/** A wallet the customer can pay to by hand (only while staff have sending by hand on) */
export type PaymentMethod = {
  id: string;
  coin: string;
  network: string;
  networkLabel: string;
  address: string;
  note: string;
  /** the wallet's own QR code (data: URL); null: one is made from the address */
  qrImage?: string | null;
};

/** Crypto the customer sent by hand (TxID + screenshot), checked by staff */
export type Payment = {
  id: string;
  coin: string;
  network: string;
  networkLabel: string;
  address: string;
  txId: string;
  status: "pending" | "approved" | "rejected";
  rejectReason: string | null;
  createdAt: string;
  reviewedAt: string | null;
};

export const PAYMENT_TONE = { pending: "warning", approved: "success", rejected: "danger" } as const;
export const PAYMENT_LABEL = { pending: "Being checked", approved: "Approved", rejected: "Not confirmed" } as const;

export type Billing = {
  plan: { id: string; name: string; profileLimit: number; memberLimit: number };
  /** account credit (referrals): comes off the next invoice by itself */
  credit: { available: number; waiting: number };
  /** extra limits DiceLogin gave the account by hand, on top of the plan (null = none) */
  grant: {
    until: string | null;
    profileLimit: number | null;
    memberLimit: number | null;
    syncStorageMb: number | null;
    snapshotsKept: number | null;
    apiRpm: number | null;
  } | null;
  /** invited by a friend and nothing paid yet: this much off the first payment */
  welcomePercent: number;
  /** the launch offer: everything free (and nothing to buy) until then */
  launchPromoUntil: string | null;
  subscription: {
    planId: string;
    interval: Interval;
    currentPeriodStart: string;
    currentPeriodEnd: string;
    cancelAtPeriodEnd: boolean;
    /** add-ons bought on top of the plan */
    extraProfiles: number;
    extraMembers: number;
    /** a price kept for them when they renew this plan (cents; null: the plan's price) */
    priceLock: { monthly: number | null; yearly: number | null; until: string | null } | null;
  } | null;
  usage: { profiles: number; members: number };
  invoices: Invoice[];
  openInvoice: (Invoice & { payment: Payment | null }) | null;
  plans: ApiPlan[];
  /** wallets to send crypto to by hand; empty while that's off (Admin → Billing → Payment methods) */
  paymentMethods: PaymentMethod[];
  /** how to pay when no gateway or wallet is on (Admin → Settings) */
  paymentInstructions: string;
  /** payment gateways that are on (the customer pays on the gateway's own page) */
  gateways: GatewayOption[];
};

export type GatewayOption = { id: string; name: string; description: string };

/** A try to pay on a gateway's page */
export type GatewayPayment = {
  id: string;
  provider: string;
  status: "pending" | "paid" | "review" | "wrong_amount" | "expired" | "failed" | "closed";
  amount: number;
  currency: string;
  url: string;
  expiresAt: string | null;
  paidAt: string | null;
  createdAt: string;
};

/** What the server says a choice would cost (cents) */
export type Quote = {
  kind: "plan" | "addons";
  lines: { label: string; amount: number }[];
  subtotal: number;
  discount: number;
  /** what the discount is when it isn't a coupon */
  discountLabel: string;
  /** account credit that will come off */
  creditUsed: number;
  total: number;
  code: string | null;
  currency: string;
};

export const STATUS_TONE = { open: "warning", paid: "success", void: "neutral", refunded: "info" } as const;
export const STATUS_LABEL = { open: "Unpaid", paid: "Paid", void: "Cancelled", refunded: "Refunded" } as const;
