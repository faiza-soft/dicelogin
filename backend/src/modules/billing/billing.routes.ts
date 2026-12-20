import { pagingFrom } from "../../shared/utils/paging.js";
import { Router, type Router as ExpressRouter, Request } from "express";
import { z } from "zod";
import { isAuth } from "../../middlewares/isAuth.js";
import { allow, requireStaff } from "../../middlewares/staff.js";
import { validateBody } from "../../middlewares/validate.js";
import { patchSchema } from "../../shared/utils/patchSchema.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { adminAudit } from "../admin/adminAudit.js";
import {
  allPlans,
  setYearlyDiscount,
  yearlyDiscount,
  billingOverview,
  billingSummary,
  buyAddons,
  checkout,
  createCoupon,
  getInvoice,
  listCoupons,
  listInvoices,
  myInvoices,
  listSubscriptions,
  markInvoicePaid,
  priceQuote,
  publicPlans,
  quoteAddons,
  quotePlan,
  refundInvoice,
  setCancelAtPeriodEnd,
  setCouponActive,
  updateCoupon,
  deleteCoupon,
  setSubscription,
  updatePlan,
  duplicatePlan,
  voidInvoice,
  voidOwnInvoice,
  UNLIMITED,
} from "./billing.service.js";
import prisma from "../../database/prisma.js";
import { gatewayStartLimiter, paymentLimiter } from "../../middlewares/rateLimiter.js";
import {
  closeGatewayPayment,
  enabledGateways,
  GATEWAY_STATUSES,
  gatewayList,
  handleGatewayWebhook,
  invoicePaymentStatus,
  listGatewayPayments,
  removeGateway,
  saveGateway,
  startGatewayPayment,
  syncGatewayPayment,
  testGateway,
} from "./gateway.service.js";
import {
  approvePayment,
  createMethod,
  deleteMethod,
  listMethods,
  listPayments,
  ownScreenshot,
  paymentScreenshot,
  rejectPayment,
  submitPayment,
  updateMethod,
} from "./payment.service.js";
import { NETWORK_IDS } from "./paymentNetworks.js";
import { MAX_EXTRA_MEMBERS, MAX_EXTRA_PROFILES } from "./addons.js";
import { activePromoUntil, getSetting, setSetting } from "../system/settings.js";
import rateLimit from "express-rate-limit";
import { GRANT_FIELDS, getGrant, removeGrant, setGrant } from "./grant.service.js";
import { adjustCredit, checkReferralCode, creditBalance, creditHistory, listReferrals, myReferrals, referralSettings, referralTotals } from "./referral.service.js";
import { createCustomPlan, createLead, createStaffInvoice, listLeads, lockCurrentSubscribers, setPriceLock, updateLead } from "./sales.service.js";

const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
const pid = (req: Request) => String(req.params.id);
const interval = z.enum(["month", "year"]);

// ─── Public — /api/public ────────────────────────────────────
export const publicRouter: ExpressRouter = Router();
publicRouter.get(
  "/plans",
  asyncHandler(async (_req, res) => {
    res.set("Cache-Control", "public, max-age=300");
    res.json({ success: true, plans: await publicPlans(), launchPromoUntil: await activePromoUntil() });
  }),
);

// ─── Customer — /api/billing (always the signed-in person's own account) ───
const extraProfiles = z.number().int().min(0).max(MAX_EXTRA_PROFILES).default(0);
const extraMembers = z.number().int().min(0).max(MAX_EXTRA_MEMBERS).default(0);
const checkoutSchema = z.object({
  planId: z.string().min(1).max(40),
  interval,
  extraProfiles,
  extraMembers,
  coupon: z.string().trim().max(40).optional(),
});
const addonsSchema = z.object({ extraProfiles, extraMembers, coupon: z.string().trim().max(40).optional() });
/** what the customer would pay: a plan (with add-ons), or more add-ons on the running plan */
const quoteSchema = z.discriminatedUnion("kind", [checkoutSchema.extend({ kind: z.literal("plan") }), addonsSchema.extend({ kind: z.literal("addons") })]);
const extrasOf = (b: { extraProfiles: number; extraMembers: number }) => ({ profiles: b.extraProfiles, members: b.extraMembers });

export const billingRouter: ExpressRouter = Router();
billingRouter.use(isAuth);

billingRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const [overview, gateways] = await Promise.all([billingOverview(req.user!.id), enabledGateways()]);
    res.json({ success: true, ...overview, gateways });
  }),
);

billingRouter.post(
  "/quote",
  validateBody(quoteSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof quoteSchema>;
    const quote =
      body.kind === "plan"
        ? await quotePlan(req.user!.id, body.planId, body.interval, extrasOf(body))
        : await quoteAddons(req.user!.id, extrasOf(body));
    res.json({ success: true, ...(await priceQuote(req.user!.id, quote, body.coupon || undefined)) });
  }),
);

billingRouter.post(
  "/coupon",
  validateBody(checkoutSchema),
  asyncHandler(async (req, res) => {
    if (!req.body.coupon) {
      res.status(400).json({ success: false, message: "Enter a coupon code.", error: { code: "INVALID_COUPON" } });
      return;
    }
    const quote = await priceQuote(req.user!.id, await quotePlan(req.user!.id, req.body.planId, req.body.interval, extrasOf(req.body)), req.body.coupon);
    res.json({ success: true, ...quote });
  }),
);

billingRouter.post(
  "/checkout",
  validateBody(checkoutSchema),
  asyncHandler(async (req, res) => {
    const invoice = await checkout(req.user!.id, req.body.planId, req.body.interval, req.body.coupon || undefined, extrasOf(req.body));
    res.status(201).json({ success: true, invoice });
  }),
);

billingRouter.post(
  "/addons",
  validateBody(addonsSchema),
  asyncHandler(async (req, res) => {
    const invoice = await buyAddons(req.user!.id, extrasOf(req.body), req.body.coupon || undefined);
    res.status(201).json({ success: true, invoice });
  }),
);

billingRouter.get(
  "/invoices",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await myInvoices(req.user!.id, pagingFrom(req.query))) });
  }),
);

billingRouter.get(
  "/invoices/:id",
  asyncHandler(async (req, res) => {
    res.json({ success: true, invoice: await getInvoice(req.user!.id, pid(req)) });
  }),
);

billingRouter.post(
  "/invoices/:id/cancel",
  asyncHandler(async (req, res) => {
    await voidOwnInvoice(req.user!.id, pid(req));
    res.json({ success: true });
  }),
);

// a screenshot the customer sent with a payment (crypto sent by hand, before the gateways)
billingRouter.get(
  "/payments/:id/screenshot",
  asyncHandler(async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    res.json({ success: true, ...(await ownScreenshot(req.user!.id, pid(req))) });
  }),
);

billingRouter.post(
  "/cancel",
  asyncHandler(async (req, res) => {
    await setCancelAtPeriodEnd(req.user!.id, true);
    res.json({ success: true });
  }),
);

billingRouter.post(
  "/resume",
  asyncHandler(async (req, res) => {
    await setCancelAtPeriodEnd(req.user!.id, false);
    res.json({ success: true });
  }),
);

// ─── Staff — /api/admin/billing ──────────────────────────────
const write = allow("SUPER_ADMIN", "FINANCE");
const read = allow("SUPER_ADMIN", "ADMIN", "FINANCE");

const paidSchema = z.object({ reference: z.string().trim().min(2, "Enter the payment reference").max(200) });
const refundSchema = z.object({ endSubscription: z.boolean().default(false) });
const subscriptionSchema = z.object({
  planId: z.string().min(1).max(40),
  interval,
  periodEnd: z.coerce.date(),
  note: z.string().trim().max(300).default(""),
  extraProfiles: z.number().int().min(0).max(MAX_EXTRA_PROFILES).optional(),
  extraMembers: z.number().int().min(0).max(MAX_EXTRA_MEMBERS).optional(),
});
const couponSchema = z
  .object({
    code: z.string().trim().min(3).max(40).regex(/^[A-Za-z0-9_-]+$/, "Letters, numbers, - and _ only"),
    description: z.string().trim().max(200).default(""),
    percentOff: z.number().int().min(1).max(100).nullable().optional(),
    amountOff: z.number().int().min(1).max(10_000_00).nullable().optional(),
    maxRedemptions: z.number().int().min(1).max(1_000_000).nullable().optional(),
    expiresAt: z.coerce.date().nullable().optional(),
    planIds: z.array(z.string().max(40)).max(20).default([]),
  })
  .strict();
const planSchema = z
  .object({
    name: z.string().trim().min(1).max(40),
    description: z.string().trim().max(200),
    priceMonthly: z.number().int().min(0).max(1_000_000),
    priceYearly: z.number().int().min(0).max(10_000_000),
    profileLimit: z.number().int().min(0).max(1_000_000),
    memberLimit: z.number().int().min(0).max(10_000),
    addonProfileStep: z.number().int().min(1).max(10_000),
    addonProfilePrice: z.number().int().min(0).max(1_000_000),
    addonMemberPrice: z.number().int().min(0).max(1_000_000),
    maxProfiles: z.number().int().min(0).max(1_000_000),
    maxMembers: z.number().int().min(0).max(10_000),
    syncStorageMb: z.number().int().min(0).max(10_000_000),
    snapshotsKept: z.number().int().min(0).max(1000),
    apiRpm: z.number().int().min(0).max(100_000),
    sortOrder: z.number().int().min(0).max(10_000),
    features: z.array(z.string().trim().min(1).max(80)).max(12),
    highlight: z.boolean(),
    isPublic: z.boolean(),
    active: z.boolean(),
  })
  .partial()
  .strict();

export const adminBillingRouter: ExpressRouter = Router();
adminBillingRouter.use(isAuth, requireStaff);

adminBillingRouter.get(
  "/summary",
  read,
  asyncHandler(async (_req, res) => {
    res.json({ success: true, ...(await billingSummary()) });
  }),
);

adminBillingRouter.get(
  "/invoices",
  read,
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      ...(await listInvoices({ status: str(req.query.status, 20), q: str(req.query.q, 254), paging: pagingFrom(req.query) })),
    });
  }),
);

adminBillingRouter.post(
  "/invoices/:id/paid",
  write,
  validateBody(paidSchema),
  asyncHandler(async (req, res) => {
    const result = await markInvoicePaid(pid(req), req.body.reference);
    await adminAudit(req, "invoice.paid", { type: "user", id: result.invoice.userId, label: result.invoice.number }, {
      total: result.invoice.total,
      reference: req.body.reference,
    });
    res.json({ success: true, ...result });
  }),
);

adminBillingRouter.post(
  "/invoices/:id/refund",
  write,
  validateBody(refundSchema),
  asyncHandler(async (req, res) => {
    const invoice = await refundInvoice(pid(req), req.body.endSubscription);
    await adminAudit(req, "invoice.refund", { type: "user", id: invoice.userId, label: invoice.number }, {
      total: invoice.total,
      endSubscription: req.body.endSubscription,
    });
    res.json({ success: true, invoice });
  }),
);

adminBillingRouter.post(
  "/invoices/:id/void",
  write,
  asyncHandler(async (req, res) => {
    await voidInvoice(pid(req), req.user!.email);
    await adminAudit(req, "invoice.void", { type: "system", id: pid(req), label: pid(req) });
    res.json({ success: true });
  }),
);

adminBillingRouter.get(
  "/subscriptions",
  read,
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await listSubscriptions({ q: str(req.query.q, 254), paging: pagingFrom(req.query) })) });
  }),
);

adminBillingRouter.put(
  "/subscriptions/:id",
  write,
  validateBody(subscriptionSchema),
  asyncHandler(async (req, res) => {
    const result = await setSubscription(pid(req), req.body);
    await adminAudit(req, "subscription.set", { type: "user", id: result.user.id, label: result.user.email }, {
      plan: req.body.planId,
      until: req.body.periodEnd,
      note: req.body.note,
    });
    res.json({ success: true, subscription: result.subscription });
  }),
);

adminBillingRouter.get(
  "/plans",
  read,
  asyncHandler(async (_req, res) => {
    res.json({ success: true, plans: await allPlans() });
  }),
);

adminBillingRouter.patch(
  "/plans/:id",
  allow("SUPER_ADMIN"),
  validateBody(planSchema),
  asyncHandler(async (req, res) => {
    const plan = await updatePlan(pid(req), req.body);
    await adminAudit(req, "plan.update", { type: "system", id: plan.id, label: plan.name }, req.body);
    res.json({ success: true, plan });
  }),
);

// a copy to start a new plan from: hidden and off until it's ready
adminBillingRouter.post(
  "/plans/:id/duplicate",
  allow("SUPER_ADMIN"),
  asyncHandler(async (req, res) => {
    const plan = await duplicatePlan(pid(req));
    await adminAudit(req, "plan.duplicate", { type: "system", id: plan.id, label: plan.name }, { from: pid(req) });
    res.status(201).json({ success: true, plan });
  }),
);

adminBillingRouter.get(
  "/coupons",
  read,
  asyncHandler(async (_req, res) => {
    res.json({ success: true, coupons: await listCoupons() });
  }),
);

adminBillingRouter.post(
  "/coupons",
  write,
  validateBody(couponSchema),
  asyncHandler(async (req, res) => {
    const coupon = await createCoupon(req.body);
    await adminAudit(req, "coupon.create", { type: "system", id: coupon.id, label: coupon.code }, {
      percentOff: coupon.percentOff,
      amountOff: coupon.amountOff,
    });
    res.status(201).json({ success: true, coupon });
  }),
);

adminBillingRouter.put(
  "/coupons/:id",
  write,
  validateBody(couponSchema.omit({ code: true })),
  asyncHandler(async (req, res) => {
    const coupon = await updateCoupon(pid(req), req.body);
    await adminAudit(req, "coupon.update", { type: "system", id: coupon.id, label: coupon.code }, {
      percentOff: coupon.percentOff,
      amountOff: coupon.amountOff,
      maxRedemptions: coupon.maxRedemptions,
      expiresAt: coupon.expiresAt,
    });
    res.json({ success: true, coupon });
  }),
);

adminBillingRouter.delete(
  "/coupons/:id",
  write,
  asyncHandler(async (req, res) => {
    const coupon = await deleteCoupon(pid(req));
    await adminAudit(req, "coupon.delete", { type: "system", id: coupon.id, label: coupon.code });
    res.json({ success: true });
  }),
);

adminBillingRouter.patch(
  "/coupons/:id",
  write,
  validateBody(z.object({ active: z.boolean() })),
  asyncHandler(async (req, res) => {
    const coupon = await setCouponActive(pid(req), req.body.active);
    await adminAudit(req, req.body.active ? "coupon.enable" : "coupon.disable", { type: "system", id: coupon.id, label: coupon.code });
    res.json({ success: true, coupon });
  }),
);

// ─── Crypto sent by hand (staff review what was sent before the gateways) ──
const approveSchema = z
  .object({
    amountReceived: z.number().int().min(0).max(100_000_00),
    periodEnd: z.coerce.date().optional(),
    note: z.string().trim().max(300).default(""),
  })
  .strict();
const rejectSchema = z.object({ reason: z.string().trim().min(3, "Tell the customer why.").max(300) }).strict();

adminBillingRouter.get(
  "/payments",
  read,
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      ...(await listPayments({ status: str(req.query.status, 20), q: str(req.query.q, 254), paging: pagingFrom(req.query) })),
    });
  }),
);

adminBillingRouter.get(
  "/payments/:id/screenshot",
  read,
  asyncHandler(async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    res.json({ success: true, ...(await paymentScreenshot(pid(req))) });
  }),
);

adminBillingRouter.post(
  "/payments/:id/approve",
  write,
  validateBody(approveSchema),
  asyncHandler(async (req, res) => {
    const result = await approvePayment(pid(req), req.body, req.user!.email);
    await adminAudit(req, "payment.approve", { type: "user", id: result.invoice.userId, label: result.invoice.number }, {
      amountReceived: req.body.amountReceived,
      invoiceTotal: result.invoice.total,
      until: result.subscription.currentPeriodEnd,
      txId: result.payment.txId,
    });
    res.json({ success: true, invoice: result.invoice, subscription: result.subscription });
  }),
);

adminBillingRouter.post(
  "/payments/:id/reject",
  write,
  validateBody(rejectSchema),
  asyncHandler(async (req, res) => {
    const { payment, invoice } = await rejectPayment(pid(req), req.body.reason, req.user!.email);
    await adminAudit(req, "payment.reject", { type: "system", id: payment.id, label: invoice?.number ?? payment.id }, {
      reason: req.body.reason,
      txId: payment.txId,
    });
    res.json({ success: true });
  }),
);

// ─── Yearly discount (staff) ─────────────────────────────────
adminBillingRouter.get(
  "/yearly-discount",
  read,
  asyncHandler(async (_req, res) => {
    res.json({ success: true, percent: await yearlyDiscount() });
  }),
);

// a new discount; with repriceYears, the paid plans' yearly prices follow it
adminBillingRouter.put(
  "/yearly-discount",
  allow("SUPER_ADMIN"),
  validateBody(z.object({ percent: z.number().int().min(0).max(90), repriceYears: z.boolean().default(false) }).strict()),
  asyncHandler(async (req, res) => {
    const from = await yearlyDiscount();
    const repriced = await setYearlyDiscount(req.body.percent, req.body.repriceYears, req.user!.email);
    await adminAudit(req, "billing.yearly-discount", { type: "system", label: "Yearly discount" }, { from, to: req.body.percent, repriced });
    res.json({ success: true, percent: req.body.percent, repriced });
  }),
);

// ─── Launch offer (staff) ────────────────────────────────────
adminBillingRouter.get(
  "/launch-promo",
  read,
  asyncHandler(async (_req, res) => {
    const { until } = await getSetting("launchPromo");
    res.json({ success: true, until, active: !!(await activePromoUntil()) });
  }),
);

adminBillingRouter.put(
  "/launch-promo",
  allow("SUPER_ADMIN"),
  validateBody(z.object({ until: z.coerce.date().nullable() }).strict()),
  asyncHandler(async (req, res) => {
    const until = req.body.until ? (req.body.until as Date).toISOString() : null;
    await setSetting("launchPromo", { until }, req.user!.email);
    await adminAudit(req, until ? "launch_promo.set" : "launch_promo.end", { type: "system", label: "Launch offer" }, { until });
    res.json({ success: true, until, active: !!(await activePromoUntil()) });
  }),
);

// ─── Sales: Custom plan requests, kept prices, Custom plans, invoices made by hand ───

/** A Custom plan request from the website — a few an hour from one address */
const leadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === "test",
  message: { success: false, message: "Too many requests. Please try again later or email us." },
});
const leadSchema = z.object({
  email: z.string().trim().email("Enter your email").max(254),
  name: z.string().trim().max(100).default(""),
  company: z.string().trim().max(120).default(""),
  profiles: z.number().int().min(0).max(1_000_000).default(0),
  members: z.number().int().min(0).max(10_000).default(0),
  message: z.string().trim().max(5000).default(""),
  source: z.enum(["pricing-custom", "contact"]).default("pricing-custom"),
});

publicRouter.post(
  "/sales-leads",
  leadLimiter,
  validateBody(leadSchema),
  asyncHandler(async (req, res) => {
    await createLead(req.body, (req.ip ?? "").slice(0, 64) || null);
    res.status(201).json({ success: true });
  }),
);

const cents = z.number().int().min(1).max(10_000_000);
const priceLockSchema = z.object({
  monthly: cents.nullable(),
  yearly: cents.nullable(),
  until: z.coerce.date().nullable().default(null),
  reason: z.string().trim().max(200).default(""),
});

adminBillingRouter.put(
  "/subscriptions/:id/price-lock",
  write,
  validateBody(priceLockSchema),
  asyncHandler(async (req, res) => {
    const { subscription, user, plan } = await setPriceLock(pid(req), req.body);
    await adminAudit(req, "subscription.price-lock", { type: "user", id: user.id, label: user.email }, { plan: plan.name, ...req.body });
    res.json({ success: true, subscription });
  }),
);

adminBillingRouter.delete(
  "/subscriptions/:id/price-lock",
  write,
  asyncHandler(async (req, res) => {
    const { subscription, user, plan } = await setPriceLock(pid(req), null);
    await adminAudit(req, "subscription.price-unlock", { type: "user", id: user.id, label: user.email }, { plan: plan.name });
    res.json({ success: true, subscription });
  }),
);

adminBillingRouter.post(
  "/plans/:id/lock-current-subscribers",
  allow("SUPER_ADMIN"),
  validateBody(priceLockSchema.extend({ replace: z.boolean().default(false) })),
  asyncHandler(async (req, res) => {
    const { plan, count } = await lockCurrentSubscribers(pid(req), req.body);
    await adminAudit(req, "plan.price-lock", { type: "system", id: plan.id, label: plan.name }, { ...req.body, count });
    res.json({ success: true, count });
  }),
);

const customPlanSchema = z.object({
  userId: z.string().min(1).max(40),
  name: z.string().trim().min(1).max(40),
  description: z.string().trim().max(200).default(""),
  profileLimit: z.number().int().min(1).max(1_000_000),
  memberLimit: z.number().int().min(0).max(10_000),
  syncStorageMb: z.number().int().min(0).max(10_000_000),
  snapshotsKept: z.number().int().min(0).max(1000),
  apiRpm: z.number().int().min(0).max(100_000),
  priceMonthly: z.number().int().min(0).max(10_000_000),
  priceYearly: z.number().int().min(0).max(100_000_000),
  features: z.array(z.string().trim().min(1).max(80)).max(12).default([]),
  invoice: z
    .object({ interval, note: z.string().trim().max(500).default(""), dueAt: z.coerce.date().nullable().default(null) })
    .nullable()
    .default(null),
  leadId: z.string().max(40).nullable().default(null),
});

adminBillingRouter.post(
  "/custom-plans",
  write,
  validateBody(customPlanSchema),
  asyncHandler(async (req, res) => {
    const { plan, invoice, user } = await createCustomPlan(req.body, req.user!.id);
    await adminAudit(req, "plan.custom-create", { type: "user", id: user.id, label: user.email }, {
      plan: plan.name,
      profiles: plan.profileLimit,
      members: plan.memberLimit,
      priceMonthly: plan.priceMonthly,
      priceYearly: plan.priceYearly,
      invoice: invoice?.number ?? null,
    });
    res.status(201).json({ success: true, plan, invoice });
  }),
);

const staffInvoiceSchema = z.object({
  userId: z.string().min(1).max(40),
  planId: z.string().min(1).max(40),
  interval,
  extraProfiles,
  extraMembers,
  amount: cents.nullable().default(null),
  description: z.string().trim().max(200).default(""),
  note: z.string().trim().max(500).default(""),
  dueAt: z.coerce.date().nullable().default(null),
});

adminBillingRouter.post(
  "/invoices",
  write,
  validateBody(staffInvoiceSchema),
  asyncHandler(async (req, res) => {
    const { invoice, user } = await createStaffInvoice(req.body, req.user!.id);
    await adminAudit(req, "invoice.create", { type: "user", id: user.id, label: user.email }, {
      number: invoice.number,
      total: invoice.total,
      planId: invoice.planId,
      interval: invoice.interval,
    });
    res.status(201).json({ success: true, invoice });
  }),
);

adminBillingRouter.get(
  "/leads",
  allow("SUPER_ADMIN", "ADMIN", "FINANCE", "SUPPORT"),
  asyncHandler(async (req, res) => {
    const mine = req.query.mine === "1" ? req.user!.id : undefined;
    res.json({ success: true, ...(await listLeads({ status: str(req.query.status, 20), q: str(req.query.q, 120), mine, paging: pagingFrom(req.query) })) });
  }),
);

adminBillingRouter.patch(
  "/leads/:id",
  read,
  validateBody(
    z
      .object({
        status: z.enum(["new", "contacted", "won", "lost"]),
        notes: z.string().trim().max(5000),
        assignedToId: z.string().max(40).nullable(),
      })
      .partial()
      .strict(),
  ),
  asyncHandler(async (req, res) => {
    const lead = await updateLead(pid(req), req.body);
    await adminAudit(req, "lead.update", { type: "system", id: lead.id, label: lead.email }, { status: req.body.status, assignedToId: req.body.assignedToId });
    res.json({ success: true, lead });
  }),
);

// ─── Referrals and account credit ────────────────────────────

// the sign-up page asks whether a ?ref= code works (and what it gives)
publicRouter.get(
  "/referral/:code",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await checkReferralCode(String(req.params.code))) });
  }),
);

// Account → Referrals: the link, who joined, the credit
billingRouter.get(
  "/referrals",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await myReferrals(req.user!.id)) });
  }),
);

adminBillingRouter.get(
  "/referrals",
  read,
  asyncHandler(async (req, res) => {
    const [list, totals] = await Promise.all([
      listReferrals({ q: typeof req.query.q === "string" ? req.query.q.trim().slice(0, 254) || undefined : undefined, paging: pagingFrom(req.query) }),
      referralTotals(),
    ]);
    res.json({ success: true, ...list, totals, settings: await referralSettings() });
  }),
);

const referralSettingsSchema = z.object({
  enabled: z.boolean(),
  rewardPercent: z.number().int().min(0).max(90),
  months: z.number().int().min(1).max(120),
  welcomePercent: z.number().int().min(0).max(90),
  holdDays: z.number().int().min(0).max(365),
});
adminBillingRouter.put(
  "/referral-settings",
  allow("SUPER_ADMIN"),
  validateBody(referralSettingsSchema),
  asyncHandler(async (req, res) => {
    const before = await referralSettings();
    await setSetting("referral", req.body, req.user!.email);
    await adminAudit(req, "referral.settings", { type: "system", label: "Referrals" }, { from: before, to: req.body });
    res.json({ success: true, settings: req.body });
  }),
);

// one customer's credit (their page in Admin), and adding or taking it away by hand
adminBillingRouter.get(
  "/users/:id/credit",
  read,
  asyncHandler(async (req, res) => {
    const [balance, history] = await Promise.all([creditBalance(pid(req)), creditHistory(pid(req), 100)]);
    res.json({ success: true, balance, history });
  }),
);
adminBillingRouter.post(
  "/users/:id/credit",
  write,
  validateBody(z.object({ amount: z.number().int().min(-1_000_000).max(1_000_000), note: z.string().trim().min(3, "Write why").max(300) })),
  asyncHandler(async (req, res) => {
    const result = await adjustCredit(pid(req), req.body.amount, req.body.note, req.user!.email);
    await adminAudit(req, "credit.adjust", { type: "user", id: result.user.id, label: result.user.email }, { amount: req.body.amount, reason: req.body.note });
    res.json({ success: true, balance: result.balance });
  }),
);

// ─── Payment gateways (Cryptomus, …) ─────────────────────────

// "I paid": transaction ID + screenshot (the 5 MB body limit for this path is set in app.ts)
const submitSchema = z.object({
  methodId: z.string().min(1).max(40),
  txId: z.string().trim().min(10, "Enter the transaction ID (TxID).").max(300),
  screenshot: z.string().min(20, "Attach a screenshot of the payment.").max(4_500_000, "The screenshot is too big (3 MB at most)."),
});

billingRouter.post(
  "/invoices/:id/payment",
  paymentLimiter,
  validateBody(submitSchema),
  asyncHandler(async (req, res) => {
    const payment = await submitPayment(req.user!.id, pid(req), req.body);
    res.status(201).json({ success: true, payment });
  }),
);

// the customer opens the gateway's payment page for an invoice
billingRouter.post(
  "/invoices/:id/pay/:provider",
  gatewayStartLimiter,
  asyncHandler(async (req, res) => {
    const payment = await startGatewayPayment(req.user!.id, pid(req), String(req.params.provider));
    res.status(201).json({ success: true, payment });
  }),
);

// back from the gateway: "is it paid yet?"
billingRouter.get(
  "/invoices/:id/payment-status",
  asyncHandler(async (req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({ success: true, ...(await invoicePaymentStatus(req.user!.id, pid(req))) });
  }),
);

// the gateway's webhook: signed by the gateway, then confirmed by asking it
publicRouter.post(
  "/payments/:provider/webhook",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await handleGatewayWebhook(String(req.params.provider), req.body)) });
  }),
);

// ─── Crypto sent by hand (staff): wallets, and whether customers can use them ───
const methodSchema = z
  .object({
    coin: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,10}$/, "Coin: 2–10 letters, e.g. USDT"),
    network: z.enum(NETWORK_IDS as [string, ...string[]]),
    address: z.string().trim().min(20).max(120),
    note: z.string().trim().max(200).default(""),
    active: z.boolean().default(true),
    sortOrder: z.number().int().min(0).max(1000).default(0),
    /** the wallet's QR code as a data: URL (checked by its bytes); null removes it */
    qrImage: z.string().max(5_000_000).nullable().optional(),
  })
  .strict();

adminBillingRouter.get(
  "/manual-payments",
  read,
  asyncHandler(async (_req, res) => {
    res.json({ success: true, ...(await getSetting("manualPayments")) });
  }),
);

adminBillingRouter.put(
  "/manual-payments",
  allow("SUPER_ADMIN"),
  validateBody(z.object({ enabled: z.boolean() }).strict()),
  asyncHandler(async (req, res) => {
    const before = await getSetting("manualPayments");
    await setSetting("manualPayments", { enabled: req.body.enabled }, req.user!.id);
    await adminAudit(req, "manual_payments.update", { type: "system", id: "manualPayments", label: "Payments sent by hand" }, {
      from: before.enabled ? "on" : "off",
      to: req.body.enabled ? "on" : "off",
    });
    res.json({ success: true, enabled: req.body.enabled });
  }),
);

adminBillingRouter.get(
  "/payment-methods",
  read,
  asyncHandler(async (_req, res) => {
    res.json({ success: true, methods: await listMethods() });
  }),
);

adminBillingRouter.post(
  "/payment-methods",
  write,
  validateBody(methodSchema),
  asyncHandler(async (req, res) => {
    const method = await createMethod(req.body);
    await adminAudit(req, "payment_method.create", { type: "system", id: method.id, label: `${method.coin} ${method.network}` }, {
      address: method.address,
    });
    res.status(201).json({ success: true, method });
  }),
);

adminBillingRouter.patch(
  "/payment-methods/:id",
  write,
  validateBody(patchSchema(methodSchema)),
  asyncHandler(async (req, res) => {
    const method = await updateMethod(pid(req), req.body);
    const { qrImage, ...changes } = req.body;
    await adminAudit(req, "payment_method.update", { type: "system", id: method.id, label: `${method.coin} ${method.network}` }, {
      ...changes,
      ...(qrImage !== undefined ? { qrCode: qrImage ? "new image" : "removed" } : {}),
    });
    res.json({ success: true, method });
  }),
);

adminBillingRouter.delete(
  "/payment-methods/:id",
  write,
  asyncHandler(async (req, res) => {
    const { method, removed } = await deleteMethod(pid(req));
    await adminAudit(req, removed ? "payment_method.delete" : "payment_method.disable", {
      type: "system",
      id: method.id,
      label: `${method.coin} ${method.network}`,
    });
    res.json({ success: true, removed });
  }),
);

adminBillingRouter.get(
  "/gateways",
  read,
  asyncHandler(async (_req, res) => {
    res.json({ success: true, gateways: await gatewayList() });
  }),
);

const gatewaySchema = z.object({
  enabled: z.boolean(),
  credentials: z.record(z.string(), z.string().max(500)).optional(),
});
adminBillingRouter.put(
  "/gateways/:provider",
  allow("SUPER_ADMIN"),
  validateBody(gatewaySchema),
  asyncHandler(async (req, res) => {
    const result = await saveGateway(String(req.params.provider), req.body, req.user!.email);
    // never the credentials themselves: only which fields changed
    await adminAudit(req, "gateway.update", { type: "system", label: result.name }, { from: result.from ? "on" : "off", to: result.to ? "on" : "off", changed: result.changed });
    res.json({ success: true, gateways: await gatewayList() });
  }),
);

adminBillingRouter.post(
  "/gateways/:provider/test",
  allow("SUPER_ADMIN"),
  validateBody(z.object({ credentials: z.record(z.string(), z.string().max(500)).optional() })),
  asyncHandler(async (req, res) => {
    await testGateway(String(req.params.provider), req.body.credentials);
    res.json({ success: true });
  }),
);

adminBillingRouter.delete(
  "/gateways/:provider",
  allow("SUPER_ADMIN"),
  asyncHandler(async (req, res) => {
    const result = await removeGateway(String(req.params.provider));
    await adminAudit(req, "gateway.remove", { type: "system", label: result.name });
    res.json({ success: true, gateways: await gatewayList() });
  }),
);

adminBillingRouter.get(
  "/gateway-payments",
  read,
  asyncHandler(async (req, res) => {
    const status = typeof req.query.status === "string" && (req.query.status === "attention" || (GATEWAY_STATUSES as readonly string[]).includes(req.query.status)) ? req.query.status : undefined;
    const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 254) || undefined : undefined;
    res.json({ success: true, ...(await listGatewayPayments({ status, q, paging: pagingFrom(req.query) })) });
  }),
);

// ask the gateway again (a webhook that never came)
adminBillingRouter.post(
  "/gateway-payments/:id/check",
  write,
  asyncHandler(async (req, res) => {
    const status = await syncGatewayPayment(pid(req));
    res.json({ success: true, status });
  }),
);

// staff dealt with one that needed a look (refunded it on the gateway, or applied it by hand)
adminBillingRouter.post(
  "/gateway-payments/:id/close",
  write,
  validateBody(z.object({ note: z.string().trim().min(3, "Write what was done").max(300) })),
  asyncHandler(async (req, res) => {
    const invoice = await closeGatewayPayment(pid(req), req.body.note);
    await adminAudit(req, "gateway-payment.close", { type: invoice.userId ? "user" : "system", id: invoice.userId ?? undefined, label: invoice.number }, { reason: req.body.note });
    res.json({ success: true });
  }),
);

// ─── Extra limits given by hand ──────────────────────────────

// one account's extra limits (their page in Admin)
adminBillingRouter.get(
  "/users/:id/grant",
  read,
  asyncHandler(async (req, res) => {
    res.json({ success: true, grant: await getGrant(pid(req)) });
  }),
);

const limit = (max: number) => z.number().int().min(0).max(max).nullable();
const grantSchema = z.object({
  profileLimit: limit(UNLIMITED),
  memberLimit: limit(UNLIMITED),
  syncStorageMb: limit(UNLIMITED),
  snapshotsKept: limit(UNLIMITED),
  apiRpm: limit(UNLIMITED),
  until: z.string().datetime().nullable(),
  reason: z.string().trim().min(3, "Write why").max(300),
});
adminBillingRouter.put(
  "/users/:id/grant",
  write,
  validateBody(grantSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof grantSchema>;
    const { user, grant, before } = await setGrant(pid(req), { ...body, until: body.until ? new Date(body.until) : null }, req.user!.email);
    const pick = (g: typeof grant | null) => (g ? { ...Object.fromEntries(GRANT_FIELDS.map((f) => [f, g[f]])), until: g.until } : null);
    await adminAudit(req, "grant.set", { type: "user", id: user.id, label: user.email }, { reason: body.reason, from: pick(before), to: pick(grant) });
    res.json({ success: true, grant });
  }),
);
adminBillingRouter.delete(
  "/users/:id/grant",
  write,
  asyncHandler(async (req, res) => {
    const { user } = await removeGrant(pid(req));
    await adminAudit(req, "grant.remove", { type: "user", id: user.id, label: user.email });
    res.json({ success: true });
  }),
);
