import type { ApiPlan } from "@/lib/money";

export type Interval = "month" | "year";

export type Invoice = {
  id: string;
  number: string;
  planId: string;
  interval: Interval;
  description: string;
  subtotal: number;
  discount: number;
  total: number;
  currency: string;
  couponCode: string | null;
  status: "open" | "paid" | "void" | "refunded";
  /** what actually arrived (cents), set when paid */
  amountPaid: number | null;
  paidAt: string | null;
  refundedAt: string | null;
  voidedAt: string | null;
  createdAt: string;
};

/** A wallet the customer can pay to */
export type PaymentMethod = { id: string; coin: string; network: string; networkLabel: string; address: string; note: string };

/** A payment the customer sent (TxID + screenshot), checked by staff */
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
  /** the launch offer: everything free (and nothing to buy) until then */
  launchPromoUntil: string | null;
  subscription: { planId: string; interval: Interval; currentPeriodEnd: string; cancelAtPeriodEnd: boolean } | null;
  usage: { profiles: number; members: number };
  invoices: Invoice[];
  openInvoice: (Invoice & { payment: Payment | null }) | null;
  plans: ApiPlan[];
  paymentMethods: PaymentMethod[];
  paymentInstructions: string;
};

export const STATUS_TONE = { open: "warning", paid: "success", void: "neutral", refunded: "info" } as const;
export const STATUS_LABEL = { open: "Unpaid", paid: "Paid", void: "Cancelled", refunded: "Refunded" } as const;
