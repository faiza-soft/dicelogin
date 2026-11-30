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
  paidAt: string | null;
  refundedAt: string | null;
  voidedAt: string | null;
  createdAt: string;
};

export type Billing = {
  plan: { id: string; name: string; profileLimit: number; memberLimit: number };
  subscription: { planId: string; interval: Interval; currentPeriodEnd: string; cancelAtPeriodEnd: boolean } | null;
  usage: { profiles: number; members: number };
  invoices: Invoice[];
  openInvoice: Invoice | null;
  plans: ApiPlan[];
  paymentInstructions: string;
};

export const STATUS_TONE = { open: "warning", paid: "success", void: "neutral", refunded: "info" } as const;
export const STATUS_LABEL = { open: "Unpaid", paid: "Paid", void: "Cancelled", refunded: "Refunded" } as const;
