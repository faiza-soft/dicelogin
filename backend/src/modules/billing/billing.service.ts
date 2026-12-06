import crypto from "crypto";
import { Prisma, type Plan } from "@prisma/client";
import { emitEvent } from "../automation/webhook.service.js";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import { networkLabel } from "./paymentNetworks.js";
import { activePromoUntil, getSiteSettings } from "../system/settings.js";
import { pageArgs, paged, type Paging } from "../../shared/utils/paging.js";

// Billing — provider-neutral. Today: the customer picks a plan → an open invoice with payment
// instructions → staff mark it paid → the subscription starts / extends. A payment provider's
// webhook can later call markInvoicePaid() the same way.
// A workspace without an active, unexpired subscription is on the Free plan.

export type Interval = "month" | "year";

/** Used only if the "free" row is missing */
const FALLBACK_FREE = { id: "free", name: "Free", profileLimit: 0, memberLimit: 0, priceMonthly: 0, priceYearly: 0, syncStorageMb: 0, snapshotsKept: 0, apiRpm: 0 };

const planSelect = {
  id: true,
  name: true,
  description: true,
  priceMonthly: true,
  priceYearly: true,
  currency: true,
  profileLimit: true,
  memberLimit: true,
  features: true,
  highlight: true,
  isPublic: true,
  active: true,
  sortOrder: true,
} as const;

export const publicPlans = () =>
  prisma.plan.findMany({ where: { isPublic: true, active: true }, select: planSelect, orderBy: { sortOrder: "asc" } });

/** "Unlimited" in numbers: shown as Unlimited wherever it appears */
export const UNLIMITED = 1_000_000;

/**
 * The launch offer as a plan: every feature, unlimited profiles, the biggest plan's storage and API.
 * Not a row in the database — it exists only while the offer runs.
 */
const launchPlan = async (until: Date): Promise<Plan> => {
  const top = await prisma.plan.findFirst({ where: { active: true }, orderBy: [{ priceMonthly: "desc" }] });
  return {
    id: "launch",
    name: "Launch offer",
    description: `Everything free until ${until.toISOString().slice(0, 10)}`,
    priceMonthly: 0,
    priceYearly: 0,
    currency: "USD",
    profileLimit: UNLIMITED,
    memberLimit: Math.max(top?.memberLimit ?? 0, 100),
    syncStorageMb: top?.syncStorageMb ?? 102400,
    snapshotsKept: top?.snapshotsKept ?? 20,
    apiRpm: top?.apiRpm ?? 300,
    features: [],
    highlight: false,
    isPublic: false,
    active: true,
    sortOrder: -1,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
};

/** The plan the workspace is on right now (the launch offer, while it runs, is better than any plan) */
export const effectivePlan = async (ownerId: string) => {
  const sub = await prisma.subscription.findUnique({ where: { userId: ownerId }, include: { plan: true } });
  const promo = await activePromoUntil();
  if (promo) return { plan: await launchPlan(promo), subscription: sub, promoUntil: promo };
  if (sub && sub.status === "active" && sub.currentPeriodEnd > new Date()) return { plan: sub.plan, subscription: sub, promoUntil: null };
  const free = await prisma.plan.findUnique({ where: { id: "free" } });
  return { plan: free ?? (FALLBACK_FREE as unknown as Plan), subscription: sub, promoUntil: null };
};

/** Opening a profile needs a plan with profiles (after the launch offer, the Free plan has none) */
export const assertCanOpenProfiles = async (ownerId: string) => {
  const { plan } = await effectivePlan(ownerId);
  if (plan.profileLimit <= 0) {
    throw new AppError("Your free launch period has ended. Choose a plan in your account to keep opening profiles — your profiles are all still here.", 402, "PLAN_REQUIRED");
  }
};

// ─── Limits ──────────────────────────────────────────────────

const upgradeHint = "Upgrade your plan in your account to add more.";

/** Before creating or restoring `adding` profiles */
export const assertProfileRoom = async (ownerId: string, adding = 1) => {
  const [{ plan }, used] = await Promise.all([
    effectivePlan(ownerId),
    prisma.profile.count({ where: { userId: ownerId, deletedAt: null } }),
  ]);
  if (used + adding > plan.profileLimit) {
    throw new AppError(
      `The ${plan.name} plan allows ${plan.profileLimit.toLocaleString("en-US")} profiles (${used.toLocaleString("en-US")} in use). ${upgradeHint}`,
      403,
      "PLAN_LIMIT_PROFILES",
      { limit: plan.profileLimit, used },
    );
  }
};

/** Before inviting someone (pending invitations count too) */
export const assertMemberRoom = async (ownerId: string) => {
  const [{ plan }, used] = await Promise.all([
    effectivePlan(ownerId),
    prisma.teamMember.count({ where: { ownerId, status: { in: ["active", "pending"] } } }),
  ]);
  if (used >= plan.memberLimit) {
    throw new AppError(
      plan.memberLimit === 0
        ? `The ${plan.name} plan is for one person. ${upgradeHint}`
        : `The ${plan.name} plan allows ${plan.memberLimit} team members (${used} in use or invited). ${upgradeHint}`,
      403,
      "PLAN_LIMIT_MEMBERS",
      { limit: plan.memberLimit, used },
    );
  }
};

// ─── Prices and coupons ──────────────────────────────────────

export const priceOf = (plan: { priceMonthly: number; priceYearly: number }, interval: Interval) =>
  interval === "year" ? plan.priceYearly : plan.priceMonthly;

export const normalizeCode = (code: string) => code.trim().toUpperCase();

/** Discount in cents for this coupon, or an error explaining why it can't be used */
export const couponDiscount = async (code: string, planId: string, subtotal: number) => {
  const coupon = await prisma.coupon.findUnique({ where: { code: normalizeCode(code) } });
  const invalid = (msg: string) => new AppError(msg, 400, "INVALID_COUPON");
  if (!coupon || !coupon.active) throw invalid("That coupon code isn't valid.");
  if (coupon.expiresAt && coupon.expiresAt < new Date()) throw invalid("That coupon has expired.");
  if (coupon.maxRedemptions !== null && coupon.redemptions >= coupon.maxRedemptions) throw invalid("That coupon has been used up.");
  if (coupon.planIds.length && !coupon.planIds.includes(planId)) throw invalid("That coupon doesn't apply to this plan.");
  const off = coupon.percentOff ? Math.round((subtotal * coupon.percentOff) / 100) : (coupon.amountOff ?? 0);
  return { code: coupon.code, discount: Math.min(subtotal, Math.max(0, off)) };
};

const addInterval = (from: Date, interval: Interval) => {
  const d = new Date(from);
  if (interval === "year") d.setUTCFullYear(d.getUTCFullYear() + 1);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return d;
};

const invoiceNumber = () => {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  return `DL-${date}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
};

// ─── Customer ────────────────────────────────────────────────

const invoiceSelect = {
  id: true,
  number: true,
  planId: true,
  interval: true,
  description: true,
  subtotal: true,
  discount: true,
  total: true,
  currency: true,
  couponCode: true,
  status: true,
  amountPaid: true,
  paidAt: true,
  refundedAt: true,
  voidedAt: true,
  createdAt: true,
} as const;

/** What the customer sees of a payment they sent (never the screenshot itself) */
export const paymentSelect = {
  id: true,
  coin: true,
  network: true,
  address: true,
  txId: true,
  status: true,
  rejectReason: true,
  createdAt: true,
  reviewedAt: true,
} as const;

const withLabel = <T extends { network: string }>(row: T) => ({ ...row, networkLabel: networkLabel(row.network) });

/** Wallets the customer can pay to */
export const activePaymentMethods = async () =>
  (
    await prisma.paymentMethod.findMany({
      where: { active: true },
      select: { id: true, coin: true, network: true, address: true, note: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    })
  ).map(withLabel);

/** A payment for this invoice is waiting for staff */
const assertNoPendingPayment = async (where: Prisma.PaymentSubmissionWhereInput, message: string) => {
  const pending = await prisma.paymentSubmission.findFirst({ where: { ...where, status: "pending" }, select: { id: true } });
  if (pending) throw new AppError(message, 409, "PAYMENT_PENDING");
};

/** Admin → Settings, else BILLING_INSTRUCTIONS, else a default with the contact address */
export const paymentInstructions = async () => {
  const site = await getSiteSettings();
  return (
    site.billingInstructions ||
    process.env.BILLING_INSTRUCTIONS?.trim() ||
    `We'll email you how to pay. Questions? Write to ${site.contactEmail} and include your invoice number.`
  );
};

/** The customer's own invoices, newest first */
export const myInvoices = async (ownerId: string, paging: Paging) => {
  const [items, total] = await Promise.all([
    prisma.invoice.findMany({ where: { userId: ownerId }, select: invoiceSelect, orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...pageArgs(paging) }),
    prisma.invoice.count({ where: { userId: ownerId } }),
  ]);
  return paged(items, total, paging);
};

export const billingOverview = async (ownerId: string) => {
  const [{ plan, subscription, promoUntil }, profiles, members, invoices, plans, paymentMethods] = await Promise.all([
    effectivePlan(ownerId),
    prisma.profile.count({ where: { userId: ownerId, deletedAt: null } }),
    prisma.teamMember.count({ where: { ownerId, status: { in: ["active", "pending"] } } }),
    prisma.invoice.findMany({ where: { userId: ownerId }, select: invoiceSelect, orderBy: { createdAt: "desc" }, take: 24 }),
    publicPlans(),
    activePaymentMethods(),
  ]);
  const active = subscription && plan.id === subscription.planId ? subscription : null;
  const open = invoices.find((i) => i.status === "open") ?? null;
  const lastPayment = open
    ? await prisma.paymentSubmission.findFirst({ where: { invoiceId: open.id }, select: paymentSelect, orderBy: { createdAt: "desc" } })
    : null;
  return {
    plan: { id: plan.id, name: plan.name, profileLimit: plan.profileLimit, memberLimit: plan.memberLimit },
    /** while the launch offer runs everything is free and no plan can be bought */
    launchPromoUntil: promoUntil,
    subscription: active
      ? {
          planId: active.planId,
          interval: active.interval,
          currentPeriodEnd: active.currentPeriodEnd,
          cancelAtPeriodEnd: active.cancelAtPeriodEnd,
        }
      : null,
    usage: { profiles, members },
    invoices,
    openInvoice: open ? { ...open, payment: lastPayment ? withLabel(lastPayment) : null } : null,
    plans,
    paymentMethods,
    paymentInstructions: await paymentInstructions(),
  };
};

/** Pick a paid plan → an open invoice (any earlier open invoice is voided) */
export const checkout = async (ownerId: string, planId: string, interval: Interval, couponCode?: string) => {
  const promo = await activePromoUntil();
  if (promo) {
    throw new AppError(`Everything is free until ${promo.toISOString().slice(0, 10)} — there's nothing to buy yet.`, 400, "LAUNCH_PROMO");
  }
  const plan = await prisma.plan.findFirst({ where: { id: planId, active: true, isPublic: true } });
  if (!plan) throw new AppError("That plan isn't available.", 400, "PLAN_NOT_FOUND");
  const subtotal = priceOf(plan, interval);
  if (subtotal <= 0) throw new AppError("The Free plan doesn't need an invoice — cancel your subscription instead.", 400, "FREE_PLAN");

  await assertNoPendingPayment(
    { userId: ownerId, invoice: { status: "open" } },
    "We're still checking the payment you sent. You can choose a new plan once it's approved or rejected.",
  );
  const coupon = couponCode ? await couponDiscount(couponCode, plan.id, subtotal) : null;
  const discount = coupon?.discount ?? 0;

  return prisma.$transaction(async (tx) => {
    await tx.invoice.updateMany({ where: { userId: ownerId, status: "open" }, data: { status: "void", voidedAt: new Date() } });
    return tx.invoice.create({
      data: {
        number: invoiceNumber(),
        userId: ownerId,
        planId: plan.id,
        interval,
        description: `DiceLogin ${plan.name} — ${interval === "year" ? "1 year" : "1 month"}`,
        subtotal,
        discount,
        total: subtotal - discount,
        currency: plan.currency,
        couponCode: coupon?.code ?? null,
      },
      select: invoiceSelect,
    });
  });
};

export const getInvoice = async (ownerId: string, id: string) => {
  const invoice = await prisma.invoice.findFirst({
    where: { id, userId: ownerId },
    select: {
      ...invoiceSelect,
      providerRef: true,
      user: { select: { email: true } },
      payments: { select: paymentSelect, orderBy: { createdAt: "desc" } },
    },
  });
  if (!invoice) throw new AppError("Invoice not found", 404, "INVOICE_NOT_FOUND");
  return { ...invoice, payments: invoice.payments.map(withLabel) };
};

export const voidOwnInvoice = async (ownerId: string, id: string) => {
  await assertNoPendingPayment({ invoiceId: id }, "We're checking the payment you sent for this invoice, so it can't be cancelled now.");
  const { count } = await prisma.invoice.updateMany({
    where: { id, userId: ownerId, status: "open" },
    data: { status: "void", voidedAt: new Date() },
  });
  if (!count) throw new AppError("Only an unpaid invoice can be cancelled.", 400, "INVOICE_NOT_OPEN");
};

/** Cancel at the end of the paid period (or undo that) */
export const setCancelAtPeriodEnd = async (ownerId: string, cancel: boolean) => {
  const sub = await prisma.subscription.findUnique({ where: { userId: ownerId } });
  if (!sub || sub.status !== "active" || sub.currentPeriodEnd <= new Date()) {
    throw new AppError("You don't have a paid plan right now.", 400, "NO_SUBSCRIPTION");
  }
  return prisma.subscription.update({ where: { userId: ownerId }, data: { cancelAtPeriodEnd: cancel } });
};

// ─── Staff ───────────────────────────────────────────────────

type Db = Prisma.TransactionClient | typeof prisma;

/**
 * The paid period if this invoice were paid now: the same plan still running → the new period is added
 * to its end; otherwise it starts today.
 */
export const periodFor = async (db: Db, invoice: { userId: string; planId: string; interval: string }, now = new Date()) => {
  const current = await db.subscription.findUnique({ where: { userId: invoice.userId } });
  const continues = !!current && current.status === "active" && current.planId === invoice.planId && current.currentPeriodEnd > now;
  return {
    start: continues ? current!.currentPeriodStart : now,
    end: addInterval(continues ? current!.currentPeriodEnd : now, invoice.interval as Interval),
  };
};

export type PayOptions = {
  /** staff chose another end date (default: periodFor) */
  periodEnd?: Date;
  /** what actually arrived, in cents (default: the invoice total) */
  amountPaid?: number;
};

/** Inside a transaction: the invoice is paid and the plan starts or extends */
export const payInvoiceTx = async (tx: Prisma.TransactionClient, id: string, reference: string | null, provider: string, opts: PayOptions = {}) => {
  const invoice = await tx.invoice.findUnique({ where: { id } });
  if (!invoice) throw new AppError("Invoice not found", 404, "INVOICE_NOT_FOUND");
  if (invoice.status !== "open") throw new AppError(`This invoice is ${invoice.status}.`, 400, "INVOICE_NOT_OPEN");
  const now = new Date();
  if (opts.periodEnd && opts.periodEnd <= now) throw new AppError("The end date must be in the future.", 400, "INVALID_DATE");
  const interval = invoice.interval as Interval;

  const paid = await tx.invoice.update({
    where: { id },
    data: { status: "paid", paidAt: now, providerRef: reference, provider, amountPaid: opts.amountPaid ?? invoice.total },
  });
  if (invoice.couponCode) {
    await tx.coupon.updateMany({ where: { code: invoice.couponCode }, data: { redemptions: { increment: 1 } } });
  }

  const period = await periodFor(tx, invoice, now);
  const end = opts.periodEnd ?? period.end;
  const subscription = await tx.subscription.upsert({
    where: { userId: invoice.userId },
    create: {
      userId: invoice.userId,
      planId: invoice.planId,
      interval,
      currentPeriodStart: period.start,
      currentPeriodEnd: end,
      provider,
      providerRef: reference,
    },
    update: {
      planId: invoice.planId,
      interval,
      status: "active",
      currentPeriodStart: period.start,
      currentPeriodEnd: end,
      cancelAtPeriodEnd: false,
      provider,
      providerRef: reference,
    },
  });
  return { invoice: paid, subscription };
};

/** The "invoice.paid" webhook, after the transaction */
export const emitInvoicePaid = (result: Awaited<ReturnType<typeof payInvoiceTx>>) =>
  emitEvent(result.invoice.userId, "invoice.paid", {
    invoiceId: result.invoice.id,
    number: result.invoice.number,
    amount: result.invoice.total,
    currency: result.invoice.currency,
    planId: result.invoice.planId,
    paidUntil: result.subscription.currentPeriodEnd,
  });

/** Payment received: the invoice is paid and the plan starts or extends */
export const markInvoicePaid = async (id: string, reference: string | null, provider = "manual") => {
  const result = await prisma.$transaction((tx) => payInvoiceTx(tx, id, reference, provider));
  emitInvoicePaid(result);
  return result;
};

export const refundInvoice = async (id: string, endSubscription: boolean) =>
  prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({ where: { id } });
    if (!invoice) throw new AppError("Invoice not found", 404, "INVOICE_NOT_FOUND");
    if (invoice.status !== "paid") throw new AppError("Only a paid invoice can be refunded.", 400, "INVOICE_NOT_PAID");
    const refunded = await tx.invoice.update({ where: { id }, data: { status: "refunded", refundedAt: new Date() } });
    if (endSubscription) {
      await tx.subscription.updateMany({
        where: { userId: invoice.userId },
        data: { status: "canceled", currentPeriodEnd: new Date() },
      });
    }
    return refunded;
  });

export const voidInvoice = async (id: string, staffEmail?: string) =>
  prisma.$transaction(async (tx) => {
    const { count } = await tx.invoice.updateMany({ where: { id, status: "open" }, data: { status: "void", voidedAt: new Date() } });
    if (!count) throw new AppError("Only an open invoice can be voided.", 400, "INVOICE_NOT_OPEN");
    // a payment still waiting for this invoice can't be approved any more
    await tx.paymentSubmission.updateMany({
      where: { invoiceId: id, status: "pending" },
      data: { status: "rejected", rejectReason: "The invoice was cancelled.", reviewedAt: new Date(), reviewedBy: staffEmail ?? null },
    });
  });

/** Set a plan by hand (complimentary, corrections). "free" removes the subscription. */
export const setSubscription = async (userId: string, input: { planId: string; interval: Interval; periodEnd: Date; note: string }) => {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true } });
  if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");
  if (input.planId === "free") {
    await prisma.subscription.deleteMany({ where: { userId } });
    return { user, subscription: null };
  }
  const plan = await prisma.plan.findUnique({ where: { id: input.planId } });
  if (!plan) throw new AppError("Plan not found", 404, "PLAN_NOT_FOUND");
  if (input.periodEnd <= new Date()) throw new AppError("The end date must be in the future.", 400, "INVALID_DATE");
  const data = {
    planId: plan.id,
    interval: input.interval,
    status: "active",
    currentPeriodEnd: input.periodEnd,
    cancelAtPeriodEnd: false,
    provider: "manual",
    note: input.note,
  };
  const subscription = await prisma.subscription.upsert({
    where: { userId },
    create: { userId, currentPeriodStart: new Date(), ...data },
    update: data,
  });
  return { user, subscription };
};


export const listInvoices = async (opts: { status?: string; q?: string; paging: Paging }) => {
  const where: Prisma.InvoiceWhereInput = {};
  if (opts.status) where.status = opts.status;
  if (opts.q) where.OR = [{ number: { contains: opts.q, mode: "insensitive" } }, { user: { email: { contains: opts.q, mode: "insensitive" } } }];
  const [items, total] = await Promise.all([
    prisma.invoice.findMany({
      where,
      select: { ...invoiceSelect, providerRef: true, user: { select: { id: true, email: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...pageArgs(opts.paging),
    }),
    prisma.invoice.count({ where }),
  ]);
  return paged(items, total, opts.paging);
};

export const listSubscriptions = async (opts: { q?: string; paging: Paging }) => {
  const where: Prisma.SubscriptionWhereInput = opts.q ? { user: { email: { contains: opts.q, mode: "insensitive" } } } : {};
  const [items, total] = await Promise.all([
    prisma.subscription.findMany({
      where,
      include: { user: { select: { id: true, email: true } }, plan: { select: { id: true, name: true } } },
      orderBy: [{ currentPeriodEnd: "desc" }, { id: "desc" }],
      ...pageArgs(opts.paging),
    }),
    prisma.subscription.count({ where }),
  ]);
  return paged(items, total, opts.paging);
};

export const billingSummary = async () => {
  const now = new Date();
  const d30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  // what actually arrived (amountPaid); invoices from before it was recorded count their total
  const received = (where: Prisma.InvoiceWhereInput) =>
    Promise.all([
      prisma.invoice.aggregate({ where: { ...where, amountPaid: { not: null } }, _sum: { amountPaid: true } }),
      prisma.invoice.aggregate({ where: { ...where, amountPaid: null }, _sum: { total: true } }),
    ]).then(([a, b]) => (a._sum.amountPaid ?? 0) + (b._sum.total ?? 0));
  const [active, paid30, refunded30, open, pendingPayments] = await Promise.all([
    prisma.subscription.findMany({ where: { status: "active", currentPeriodEnd: { gt: now } }, include: { plan: true } }),
    received({ status: { in: ["paid", "refunded"] }, paidAt: { gte: d30 } }),
    received({ status: "refunded", refundedAt: { gte: d30 } }),
    prisma.invoice.count({ where: { status: "open" } }),
    prisma.paymentSubmission.count({ where: { status: "pending" } }),
  ]);
  // monthly recurring revenue: yearly plans count as 1/12 a month
  const mrr = active.reduce((s, sub) => s + (sub.interval === "year" ? Math.round(sub.plan.priceYearly / 12) : sub.plan.priceMonthly), 0);
  const byPlan: Record<string, number> = {};
  for (const sub of active) byPlan[sub.plan.name] = (byPlan[sub.plan.name] ?? 0) + 1;
  return {
    mrr,
    revenue30: paid30 - refunded30,
    activeSubscriptions: active.length,
    openInvoices: open,
    pendingPayments,
    byPlan,
  };
};

// Plans and coupons (staff)
export const allPlans = () => prisma.plan.findMany({ orderBy: { sortOrder: "asc" } });

export const updatePlan = async (id: string, data: Prisma.PlanUpdateInput) => {
  const exists = await prisma.plan.findUnique({ where: { id } });
  if (!exists) throw new AppError("Plan not found", 404, "PLAN_NOT_FOUND");
  if (id === "free" && (data.active === false || data.priceMonthly || data.priceYearly)) {
    throw new AppError("The Free plan must stay free and active.", 400, "FREE_PLAN");
  }
  return prisma.plan.update({ where: { id }, data });
};

export const listCoupons = () => prisma.coupon.findMany({ orderBy: { createdAt: "desc" }, take: 500 });

export const createCoupon = async (data: {
  code: string;
  description: string;
  percentOff?: number | null;
  amountOff?: number | null;
  maxRedemptions?: number | null;
  expiresAt?: Date | null;
  planIds: string[];
}) => {
  if (!data.percentOff === !data.amountOff) throw new AppError("Set either a percentage or an amount off.", 400, "INVALID_COUPON");
  try {
    return await prisma.coupon.create({ data: { ...data, code: normalizeCode(data.code) } });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new AppError("A coupon with this code already exists.", 409, "COUPON_EXISTS");
    }
    throw err;
  }
};

export const setCouponActive = (id: string, active: boolean) => prisma.coupon.update({ where: { id }, data: { active } });
