import crypto from "crypto";
import { Prisma } from "@prisma/client";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import { sendNoticeEmail } from "../../shared/utils/sendEmail.js";
import { pageArgs, paged, type Paging } from "../../shared/utils/paging.js";
import { alertStaff } from "../system/staffAlerts.js";
import { isStaffRole } from "../../middlewares/staff.js";
import { invoiceNumber, quotePlan, type Interval } from "./billing.service.js";

// Sales (staff): prices kept for old customers, Custom plans made for one account, invoices made by hand,
// and the people who asked for a Custom plan on the pricing page (leads).

const money = (cents: number, currency = "USD") => `${(cents / 100).toFixed(2)} ${currency}`;
const day = (d: Date) => d.toISOString().slice(0, 10);

const notify = (to: string, subject: string, title: string, body: string, lines: string[], link: { path: string; label: string }) => {
  if (process.env.NODE_ENV === "test") return;
  void sendNoticeEmail(to, subject, title, body, lines, link).catch((err) => console.error("billing email failed:", (err as Error).message));
};

// ─── Kept prices ─────────────────────────────────────────────

export type PriceLockInput = { monthly: number | null; yearly: number | null; until: Date | null; reason: string };

const checkLock = (input: PriceLockInput) => {
  if (input.monthly === null && input.yearly === null) throw new AppError("Set a monthly or a yearly price to keep.", 400, "INVALID_PRICE_LOCK");
  if (input.until && input.until <= new Date()) throw new AppError("The end date must be in the future.", 400, "INVALID_DATE");
};

/** Keep a price for one account when they renew the plan they're on; null takes it away */
export const setPriceLock = async (subscriptionId: string, input: PriceLockInput | null) => {
  const sub = await prisma.subscription.findUnique({ where: { id: subscriptionId }, include: { user: { select: { id: true, email: true } }, plan: true } });
  if (!sub) throw new AppError("Subscription not found", 404, "SUBSCRIPTION_NOT_FOUND");
  if (input) checkLock(input);
  const updated = await prisma.subscription.update({
    where: { id: subscriptionId },
    data: input
      ? { priceMonthlyLock: input.monthly, priceYearlyLock: input.yearly, priceLockUntil: input.until, priceLockReason: input.reason }
      : { priceMonthlyLock: null, priceYearlyLock: null, priceLockUntil: null, priceLockReason: "" },
  });
  return { subscription: updated, user: sub.user, plan: sub.plan };
};

/**
 * Keep a price for everyone on a plan now (before raising its price, or after). Accounts that already have
 * a kept price keep theirs unless `replace`.
 */
export const lockCurrentSubscribers = async (planId: string, input: PriceLockInput & { replace: boolean }) => {
  const plan = await prisma.plan.findUnique({ where: { id: planId } });
  if (!plan) throw new AppError("Plan not found", 404, "PLAN_NOT_FOUND");
  checkLock(input);
  const { count } = await prisma.subscription.updateMany({
    where: {
      planId,
      status: "active",
      currentPeriodEnd: { gt: new Date() },
      ...(input.replace ? {} : { priceMonthlyLock: null, priceYearlyLock: null }),
    },
    data: { priceMonthlyLock: input.monthly, priceYearlyLock: input.yearly, priceLockUntil: input.until, priceLockReason: input.reason },
  });
  return { plan, count };
};

// ─── Invoices made by hand ───────────────────────────────────

export type StaffInvoiceInput = {
  userId: string;
  planId: string;
  interval: Interval;
  extraProfiles: number;
  extraMembers: number;
  /** a price of its own (cents) instead of the plan's; the invoice is then a "custom" one */
  amount?: number | null;
  description?: string;
  note: string;
  dueAt?: Date | null;
};

/**
 * An invoice for a customer: a plan (any plan that is on, their Custom one too) for a period, at its price
 * or at one staff set. Like the customer's own checkout, an earlier open invoice is voided. They get an email.
 */
export const createStaffInvoice = async (input: StaffInvoiceInput, staffId: string) => {
  const user = await prisma.user.findUnique({ where: { id: input.userId }, select: { id: true, email: true } });
  if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");
  if (input.dueAt && input.dueAt <= new Date()) throw new AppError("The pay-by date must be in the future.", 400, "INVALID_DATE");
  const waiting = await prisma.paymentSubmission.findFirst({ where: { userId: user.id, status: "pending", invoice: { status: "open" } }, select: { id: true } });
  if (waiting) throw new AppError("This customer sent a payment that isn't checked yet — approve or reject it first.", 400, "PAYMENT_PENDING");

  const quote = await quotePlan(user.id, input.planId, input.interval, { profiles: input.extraProfiles, members: input.extraMembers }, { staff: true });
  const own = input.amount !== undefined && input.amount !== null;
  if (own && input.amount! <= 0) throw new AppError("The amount must be more than 0.", 400, "INVALID_AMOUNT");
  const total = own ? input.amount! : quote.subtotal;

  const invoice = await prisma.$transaction(async (tx) => {
    await tx.invoice.updateMany({ where: { userId: user.id, status: "open" }, data: { status: "void", voidedAt: new Date() } });
    return tx.invoice.create({
      data: {
        number: invoiceNumber(),
        userId: user.id,
        customerEmail: user.email,
        planId: quote.plan.id,
        interval: input.interval,
        kind: own ? "custom" : "plan",
        extraProfiles: input.extraProfiles,
        extraMembers: input.extraMembers,
        description: input.description?.trim() || quote.description,
        subtotal: total,
        total,
        currency: quote.plan.currency,
        createdById: staffId,
        dueAt: input.dueAt ?? null,
        note: input.note,
      },
    });
  });

  notify(
    user.email,
    `Your DiceLogin invoice ${invoice.number}`,
    "A new invoice for you",
    "We made this invoice for your DiceLogin plan. Open it to see how to pay.",
    [
      `Invoice: ${invoice.number}`,
      invoice.description,
      `Total: ${money(invoice.total, invoice.currency)}`,
      ...(invoice.dueAt ? [`Please pay by ${day(invoice.dueAt)}`] : []),
      ...(invoice.note ? [invoice.note] : []),
    ],
    { path: `/account/billing/invoices/${invoice.id}`, label: "Open the invoice" },
  );
  return { invoice, user };
};

// ─── Custom plans ────────────────────────────────────────────

export type CustomPlanInput = {
  userId: string;
  name: string;
  description: string;
  profileLimit: number;
  memberLimit: number;
  syncStorageMb: number;
  snapshotsKept: number;
  apiRpm: number;
  priceMonthly: number;
  priceYearly: number;
  features: string[];
  /** also send them an invoice for it */
  invoice?: { interval: Interval; note: string; dueAt?: Date | null } | null;
  leadId?: string | null;
};

/**
 * A plan made for one account: its own size and price, never on sale and no add-ons (a bigger size is a new
 * Custom plan). Only that account can buy it; staff can also send the invoice straight away.
 */
export const createCustomPlan = async (input: CustomPlanInput, staffId: string) => {
  const user = await prisma.user.findUnique({ where: { id: input.userId }, select: { id: true, email: true } });
  if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");
  if (input.priceMonthly <= 0 && input.priceYearly <= 0) throw new AppError("Set a monthly or a yearly price.", 400, "INVALID_PRICE");
  if (input.invoice && (input.invoice.interval === "year" ? input.priceYearly : input.priceMonthly) <= 0) {
    throw new AppError(`There's no ${input.invoice.interval === "year" ? "yearly" : "monthly"} price to invoice.`, 400, "INVALID_PRICE");
  }
  const plan = await prisma.plan.create({
    data: {
      id: `custom-${crypto.randomBytes(4).toString("hex")}`,
      name: input.name,
      description: input.description,
      priceMonthly: input.priceMonthly,
      priceYearly: input.priceYearly,
      profileLimit: input.profileLimit,
      memberLimit: input.memberLimit,
      syncStorageMb: input.syncStorageMb,
      snapshotsKept: input.snapshotsKept,
      apiRpm: input.apiRpm,
      addonProfilePrice: 0,
      addonMemberPrice: 0,
      maxProfiles: input.profileLimit,
      maxMembers: input.memberLimit,
      features: input.features,
      isPublic: false,
      ownerId: user.id,
      sortOrder: 1000,
    },
  });
  const invoice = input.invoice
    ? (
        await createStaffInvoice(
          { userId: user.id, planId: plan.id, interval: input.invoice.interval, extraProfiles: 0, extraMembers: 0, note: input.invoice.note, dueAt: input.invoice.dueAt },
          staffId,
        )
      ).invoice
    : null;
  if (input.leadId) {
    await prisma.salesLead.updateMany({ where: { id: input.leadId }, data: { userId: user.id, status: "won" } });
  }
  return { plan, invoice, user };
};

// ─── Leads ───────────────────────────────────────────────────

export type LeadInput = { email: string; name: string; company: string; profiles: number; members: number; message: string; source: "pricing-custom" | "contact" };

/** Someone asked for a Custom plan (website). Staff get an email. */
export const createLead = async (input: LeadInput, ip: string | null) => {
  const user = await prisma.user.findFirst({ where: { email: { equals: input.email, mode: "insensitive" } }, select: { id: true } });
  const lead = await prisma.salesLead.create({ data: { ...input, userId: user?.id ?? null, ip } });
  alertStaff(
    "New Custom plan request",
    "Someone asked for a Custom plan",
    `${input.email}${input.company ? ` (${input.company})` : ""} asked about ${input.profiles.toLocaleString("en-US")} profiles and ${input.members} team members.`,
    input.message ? [input.message.slice(0, 500)] : [],
    { path: `/admin/sales?lead=${lead.id}`, label: "Open in Admin" },
  );
  return lead;
};

const LEAD_STATUSES = ["new", "contacted", "won", "lost"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const listLeads = async (opts: { status?: string; q?: string; mine?: string; paging: Paging }) => {
  const where: Prisma.SalesLeadWhereInput = {};
  if (opts.status && (LEAD_STATUSES as readonly string[]).includes(opts.status)) where.status = opts.status;
  if (opts.mine) where.assignedToId = opts.mine;
  if (opts.q) {
    where.OR = [
      { email: { contains: opts.q, mode: "insensitive" } },
      { name: { contains: opts.q, mode: "insensitive" } },
      { company: { contains: opts.q, mode: "insensitive" } },
    ];
  }
  const [items, total] = await Promise.all([
    prisma.salesLead.findMany({
      where,
      include: { assignedTo: { select: { id: true, email: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...pageArgs(opts.paging),
    }),
    prisma.salesLead.count({ where }),
  ]);
  // they may have signed up since they asked: find the account by email
  const missing = [...new Set(items.filter((l) => !l.userId).map((l) => l.email.toLowerCase()))];
  const found = missing.length
    ? await prisma.user.findMany({ where: { OR: missing.map((email) => ({ email: { equals: email, mode: "insensitive" as const } })) }, select: { id: true, email: true } })
    : [];
  const withAccount = items.map((l) => ({ ...l, userId: l.userId ?? found.find((u) => u.email.toLowerCase() === l.email.toLowerCase())?.id ?? null }));
  return paged(withAccount, total, opts.paging);
};

export const updateLead = async (id: string, data: { status?: LeadStatus; notes?: string; assignedToId?: string | null }) => {
  const lead = await prisma.salesLead.findUnique({ where: { id } });
  if (!lead) throw new AppError("Lead not found", 404, "LEAD_NOT_FOUND");
  if (data.assignedToId) {
    const staff = await prisma.user.findUnique({ where: { id: data.assignedToId }, select: { role: true } });
    if (!staff || !isStaffRole(staff.role)) throw new AppError("Leads go to staff members only.", 400, "NOT_STAFF");
  }
  return prisma.salesLead.update({ where: { id }, data, include: { assignedTo: { select: { id: true, email: true } } } });
};
