import { creditBalance, onInvoicePaid, onInvoiceRefunded, referralSettings, welcomeDiscount } from "./referral.service.js";
import { activeGrant, publicGrant, withGrant } from "./grant.service.js";
import crypto from "crypto";
import { Prisma, type Plan } from "@prisma/client";
import { emitEvent } from "../automation/webhook.service.js";
import prisma from "../../database/prisma.js";
import { lockAccount } from "../../database/lockAccount.js";
import AppError from "../../shared/errors/AppError.js";
import { networkLabel } from "./paymentNetworks.js";
import { activePromoUntil, getSetting, getSiteSettings, setSetting } from "../system/settings.js";
import { pageArgs, paged, type Paging } from "../../shared/utils/paging.js";
import { addonsPrice, DEFAULT_YEARLY_DISCOUNT, describeSize, extrasProblem, NO_EXTRAS, proratedUpgrade, yearMonths, type Extras } from "./addons.js";

// Billing — provider-neutral. Today: the customer picks a plan → an open invoice with payment
// instructions → staff mark it paid → the subscription starts / extends. A payment provider's
// webhook can later call markInvoicePaid() the same way.
// A workspace without an active, unexpired subscription is on the Free plan.

export type Interval = "month" | "year";
export type { Extras } from "./addons.js";

/** Used only if the "free" row is missing */
const FALLBACK_FREE = {
  id: "free",
  name: "Free",
  profileLimit: 0,
  memberLimit: 0,
  priceMonthly: 0,
  priceYearly: 0,
  syncStorageMb: 0,
  snapshotsKept: 0,
  apiRpm: 0,
  addonProfileStep: 0,
  addonProfilePrice: 0,
  addonMemberPrice: 0,
};

const planSelect = {
  id: true,
  name: true,
  description: true,
  priceMonthly: true,
  priceYearly: true,
  currency: true,
  profileLimit: true,
  memberLimit: true,
  addonProfileStep: true,
  addonProfilePrice: true,
  addonMemberPrice: true,
  maxProfiles: true,
  maxMembers: true,
  features: true,
  highlight: true,
  isPublic: true,
  active: true,
  sortOrder: true,
} as const;

/** the yearly discount in percent (Admin → Plans); a year of a plan or its add-ons is twelve months less it */
export const yearlyDiscount = async () => (await getSetting("billing")).yearlyDiscountPercent ?? DEFAULT_YEARLY_DISCOUNT;
const monthsInYear = async () => yearMonths(await yearlyDiscount());
/** plans as the website and the account page get them: each with the yearly discount it's sold with */
const withDiscount = async <T extends object>(plans: T[]) => {
  const yearlyDiscountPercent = await yearlyDiscount();
  return plans.map((p) => ({ ...p, yearlyDiscountPercent }));
};

export const publicPlans = async () =>
  withDiscount(await prisma.plan.findMany({ where: { isPublic: true, active: true, ownerId: null }, select: planSelect, orderBy: { sortOrder: "asc" } }));

/** "Unlimited" in numbers: shown as Unlimited wherever it appears */
export const UNLIMITED = 1_000_000;

/**
 * The launch offer as a plan: every feature, unlimited profiles, the biggest plan's storage and API.
 * Not a row in the database — it exists only while the offer runs.
 */
const launchPlan = async (until: Date): Promise<Plan> => {
  // the plans on sale (old ones kept for their subscribers don't count)
  const top = await prisma.plan.findFirst({ where: { active: true, isPublic: true }, orderBy: [{ priceMonthly: "desc" }] });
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
    addonProfileStep: 0,
    addonProfilePrice: 0,
    addonMemberPrice: 0,
    maxProfiles: 0,
    maxMembers: 0,
    features: [],
    highlight: false,
    isPublic: false,
    active: true,
    sortOrder: -1,
    ownerId: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
};

/** The plan the workspace is on right now (the launch offer, while it runs, is better than any plan) */
export const effectivePlan = async (ownerId: string) => {
  const [sub, promo, grant] = await Promise.all([
    prisma.subscription.findUnique({ where: { userId: ownerId }, include: { plan: true } }),
    activePromoUntil(),
    activeGrant(ownerId),
  ]);
  // extra limits staff gave this account count on top of whatever the plan is
  if (promo) return { plan: withGrant(await launchPlan(promo), grant), subscription: sub, promoUntil: promo, grant };
  if (sub && sub.status === "active" && sub.currentPeriodEnd > new Date()) {
    // the limits include the add-ons bought on top of the plan
    const plan = { ...sub.plan, profileLimit: sub.plan.profileLimit + sub.extraProfiles, memberLimit: sub.plan.memberLimit + sub.extraMembers };
    return { plan: withGrant(plan, grant), subscription: sub, promoUntil: null, grant };
  }
  const free = await prisma.plan.findUnique({ where: { id: "free" } });
  return { plan: withGrant(free ?? (FALLBACK_FREE as unknown as Plan), grant), subscription: sub, promoUntil: null, grant };
};

/** Opening a profile needs a plan with profiles (after the launch offer, the Free plan has none) */
export const assertCanOpenProfiles = async (ownerId: string) => {
  const { plan } = await effectivePlan(ownerId);
  if (plan.profileLimit <= 0) {
    throw new AppError("Your free launch period has ended. Choose a plan in your account to keep opening profiles — your profiles are all still here.", 402, "PLAN_REQUIRED");
  }
};

// ─── Limits ──────────────────────────────────────────────────

const upgradeHint = "Add more to your plan, or move to a bigger one, in your account (Plan and billing).";

type LimitedPlan = { name: string; profileLimit: number; memberLimit: number };

/** Profiles the workspace has, with those of a transfer it accepted that are still on their way */
const profilesUsed = async (db: Prisma.TransactionClient | typeof prisma, ownerId: string) => {
  const moving = await db.profileTransfer.findMany({ where: { toUserId: ownerId, status: "moving" }, select: { profileIds: true } });
  const [own, coming] = await Promise.all([
    db.profile.count({ where: { userId: ownerId, deletedAt: null } }),
    moving.length
      ? db.profile.count({ where: { id: { in: moving.flatMap((t) => t.profileIds) }, userId: { not: ownerId }, deletedAt: null } })
      : 0,
  ]);
  return own + coming;
};

const checkProfileRoom = (plan: LimitedPlan, used: number, adding: number) => {
  if (used + adding > plan.profileLimit) {
    throw new AppError(
      `The ${plan.name} plan allows ${plan.profileLimit.toLocaleString("en-US")} profiles (${used.toLocaleString("en-US")} in use). ${upgradeHint}`,
      403,
      "PLAN_LIMIT_PROFILES",
      { limit: plan.profileLimit, used },
    );
  }
};

/** An early answer before a longer job; what adds the profiles must still go through withProfileRoom */
export const assertProfileRoom = async (ownerId: string, adding = 1) => {
  const [{ plan }, used] = await Promise.all([effectivePlan(ownerId), profilesUsed(prisma, ownerId)]);
  checkProfileRoom(plan, used, adding);
};

/**
 * Adds profiles within the plan's limit: `add` runs in a transaction, one at a time per workspace, and calls
 * `assertRoom(n)` before it adds n. Inside, use only `tx`.
 */
export const withProfileRoom = async <T>(
  ownerId: string,
  add: (tx: Prisma.TransactionClient, assertRoom: (adding: number) => Promise<void>) => Promise<T>,
) => {
  const { plan } = await effectivePlan(ownerId);
  return prisma.$transaction(async (tx) => {
    await lockAccount(tx, ownerId);
    return add(tx, async (adding) => checkProfileRoom(plan, await profilesUsed(tx, ownerId), adding));
  });
};

/** Same for inviting someone (pending invitations count too) */
export const withMemberRoom = async <T>(ownerId: string, add: (tx: Prisma.TransactionClient, assertRoom: () => Promise<void>) => Promise<T>) => {
  const { plan } = await effectivePlan(ownerId);
  return prisma.$transaction(async (tx) => {
    await lockAccount(tx, ownerId);
    return add(tx, async () => {
      const used = await tx.teamMember.count({ where: { ownerId, status: { in: ["active", "pending"] } } });
      if (used < plan.memberLimit) return;
      throw new AppError(
        plan.memberLimit === 0
          ? `The ${plan.name} plan has no team members yet. ${upgradeHint}`
          : `The ${plan.name} plan allows ${plan.memberLimit} team members (${used} in use or invited). ${upgradeHint}`,
        403,
        "PLAN_LIMIT_MEMBERS",
        { limit: plan.memberLimit, used },
      );
    });
  });
};

// ─── Prices and coupons ──────────────────────────────────────

/** A subscription's kept price (Admin → price lock): the fields that matter */
type PriceLock = { planId: string; priceMonthlyLock: number | null; priceYearlyLock: number | null; priceLockUntil: Date | null };
/** Dropped when the account moves to another plan (a kept price is for the plan it was given on) */
export const NO_PRICE_LOCK = { priceMonthlyLock: null, priceYearlyLock: null, priceLockUntil: null, priceLockReason: "" } as const;

/** The kept price for this plan and period, if the subscription has one that still runs; else null */
export const keptPrice = (plan: { id: string }, interval: Interval, sub: PriceLock | null | undefined, now = new Date()) => {
  if (!sub || sub.planId !== plan.id) return null;
  if (sub.priceLockUntil && sub.priceLockUntil <= now) return null;
  return (interval === "year" ? sub.priceYearlyLock : sub.priceMonthlyLock) ?? null;
};

export const priceOf = (plan: { priceMonthly: number; priceYearly: number }, interval: Interval) =>
  interval === "year" ? plan.priceYearly : plan.priceMonthly;

export const normalizeCode = (code: string) => code.trim().toUpperCase();

/** An unpaid invoice keeps its use of a limited coupon this long; after that another customer can take it */
const COUPON_HOLD_MS = 24 * 60 * 60 * 1000;

/** Unpaid invoices whose use of a coupon can go to someone else: old, and no payment on its way */
const staleHold = (code: string): Prisma.InvoiceWhereInput => {
  const since = new Date(Date.now() - COUPON_HOLD_MS);
  return {
    couponCode: code,
    status: "open",
    createdAt: { lt: since },
    payments: { none: { status: "pending" } },
    gatewayPayments: { none: { OR: [{ status: "wrong_amount" }, { status: "pending", OR: [{ expiresAt: null }, { expiresAt: { gt: since } }] }] } },
  };
};

/**
 * Making an invoice with a limited coupon: one at a time per coupon, and only when it's full the old unpaid
 * invoices that hold it are cancelled. An invoice being paid right now is locked and left alone.
 */
const claimCoupon = async (tx: Prisma.TransactionClient, code: string) => {
  await tx.$executeRaw`SELECT 1 FROM "Coupon" WHERE "code" = ${code} FOR UPDATE`;
  const coupon = await tx.coupon.findUnique({ where: { code } });
  if (!coupon || coupon.maxRedemptions === null || coupon.redemptions >= coupon.maxRedemptions) return;
  const held = await tx.invoice.count({ where: { couponCode: code, status: "open" } });
  const over = coupon.redemptions + held + 1 - coupon.maxRedemptions;
  if (over <= 0) return;
  const stale = await tx.invoice.findMany({ where: staleHold(code), select: { id: true }, orderBy: { createdAt: "asc" }, take: over });
  if (!stale.length) return;
  const free = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Invoice" WHERE "id" IN (${Prisma.join(stale.map((i) => i.id))}) FOR UPDATE SKIP LOCKED`;
  await tx.invoice.updateMany({ where: { AND: [staleHold(code), { id: { in: free.map((i) => i.id) } }] }, data: { status: "void", voidedAt: new Date() } });
};

/**
 * Discount in cents for this coupon, or an error explaining why it can't be used. Uses are the paid invoices
 * and other customers' unpaid ones, so a limited coupon is never promised to more people than it's for.
 */
export const couponDiscount = async (ownerId: string, code: string, planId: string, subtotal: number, db: Prisma.TransactionClient | typeof prisma = prisma) => {
  const coupon = await db.coupon.findUnique({ where: { code: normalizeCode(code) } });
  const invalid = (msg: string) => new AppError(msg, 400, "INVALID_COUPON");
  if (!coupon || !coupon.active) throw invalid("That coupon code isn't valid.");
  if (coupon.expiresAt && coupon.expiresAt < new Date()) throw invalid("That coupon has expired.");
  if (coupon.maxRedemptions !== null) {
    // only asking the price: old unpaid ones don't count, checkout cancels them. Making the invoice (in a
    // transaction, after claimCoupon): every one still open counts
    const asking = db === prisma ? { NOT: staleHold(coupon.code) } : {};
    const held = await db.invoice.count({ where: { couponCode: coupon.code, status: "open", userId: { not: ownerId }, ...asking } });
    if (coupon.redemptions + held >= coupon.maxRedemptions) throw invalid("That coupon has been used up.");
  }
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

export const invoiceNumber = () => {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  return `DL-${date}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
};

// ─── Customer ────────────────────────────────────────────────

const invoiceSelect = {
  id: true,
  number: true,
  planId: true,
  interval: true,
  kind: true,
  extraProfiles: true,
  extraMembers: true,
  description: true,
  subtotal: true,
  discount: true,
  total: true,
  currency: true,
  couponCode: true,
  discountLabel: true,
  creditUsed: true,
  status: true,
  amountPaid: true,
  paidAt: true,
  refundedAt: true,
  voidedAt: true,
  dueAt: true,
  note: true,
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
      select: { id: true, coin: true, network: true, address: true, note: true, qrImage: true, qrImageType: true, qrUrl: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    })
  ).map(({ qrImage, qrImageType, qrUrl, ...m }) => ({
    ...withLabel(m),
    /** the wallet's own QR code (Cloudinary link or data: URL), or null: the page makes one from the address */
    qrImage: qrUrl ?? (qrImage && qrImageType ? `data:${qrImageType};base64,${Buffer.from(qrImage).toString("base64")}` : null),
  }));

/** A payment for this invoice is waiting for staff */
const assertNoPendingPayment = async (where: Prisma.PaymentSubmissionWhereInput, message: string, db: Prisma.TransactionClient | typeof prisma = prisma) => {
  const pending = await db.paymentSubmission.findFirst({ where: { ...where, status: "pending" }, select: { id: true } });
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
  const [{ plan, subscription, promoUntil, grant }, profiles, members, invoices, onSale, manual] = await Promise.all([
    effectivePlan(ownerId),
    prisma.profile.count({ where: { userId: ownerId, deletedAt: null } }),
    prisma.teamMember.count({ where: { ownerId, status: { in: ["active", "pending"] } } }),
    prisma.invoice.findMany({ where: { userId: ownerId }, select: invoiceSelect, orderBy: { createdAt: "desc" }, take: 24 }),
    publicPlans(),
    getSetting("manualPayments"),
  ]);
  const active = subscription && plan.id === subscription.planId ? subscription : null;
  // a plan no longer sold stays choosable for the workspace on it (to renew it or add to it)
  const kept = subscription && !onSale.some((p) => p.id === subscription.planId)
    ? await prisma.plan.findFirst({ where: { id: subscription.planId, active: true }, select: planSelect })
    : null;
  // Custom plans made for this account (Admin → Sales) are theirs to buy
  const custom = await prisma.plan.findMany({ where: { ownerId, active: true }, select: planSelect, orderBy: { createdAt: "desc" } });
  const extra = [...(kept ? [kept] : []), ...custom.filter((c) => c.id !== kept?.id)];
  const plans = [...onSale, ...(await withDiscount(extra)).map((p) => ({ ...p, custom: custom.some((c) => c.id === p.id) }))];
  const lockRuns = !!active && (active.priceMonthlyLock !== null || active.priceYearlyLock !== null) && (!active.priceLockUntil || active.priceLockUntil > new Date());
  const open = invoices.find((i) => i.status === "open") ?? null;
  const lastPayment = open
    ? await prisma.paymentSubmission.findFirst({ where: { invoiceId: open.id }, select: paymentSelect, orderBy: { createdAt: "desc" } })
    : null;
  return {
    plan: { id: plan.id, name: plan.name, profileLimit: plan.profileLimit, memberLimit: plan.memberLimit },
    /** extra limits DiceLogin gave this account by hand (on top of the plan) */
    grant: publicGrant(grant),
    /** account credit (referrals): comes off the next invoice by itself */
    credit: await creditBalance(ownerId),
    /** invited by a friend and nothing paid yet: this much off the first payment */
    welcomePercent: (await welcomeDiscount(ownerId, 100))?.discount ?? 0,
    /** while the launch offer runs everything is free and no plan can be bought */
    launchPromoUntil: promoUntil,
    subscription: active
      ? {
          planId: active.planId,
          interval: active.interval,
          currentPeriodStart: active.currentPeriodStart,
          currentPeriodEnd: active.currentPeriodEnd,
          cancelAtPeriodEnd: active.cancelAtPeriodEnd,
          extraProfiles: active.extraProfiles,
          extraMembers: active.extraMembers,
          /** a price kept for them when they renew this plan */
          priceLock: lockRuns
            ? { monthly: active.priceMonthlyLock, yearly: active.priceYearlyLock, until: active.priceLockUntil }
            : null,
        }
      : null,
    usage: { profiles, members },
    invoices,
    openInvoice: open ? { ...open, payment: lastPayment ? withLabel(lastPayment) : null } : null,
    plans,
    // sending crypto by hand: only while it's on (Admin → Billing → Payment methods)
    paymentMethods: manual.enabled ? await activePaymentMethods() : [],
    paymentInstructions: await paymentInstructions(),
  };
};

export type QuoteLine = { label: string; amount: number };
export type Quote = {
  plan: Plan;
  kind: "plan" | "addons";
  interval: Interval;
  extras: Extras;
  lines: QuoteLine[];
  subtotal: number;
  description: string;
};

const sum = (lines: QuoteLine[]) => lines.reduce((t, l) => t + l.amount, 0);
const periodWords = (interval: Interval) => (interval === "year" ? "1 year" : "1 month");
const addedWords = (extras: Extras) =>
  [extras.profiles ? `${extras.profiles.toLocaleString("en-US")} extra profiles` : "", extras.members ? `${extras.members} extra member${extras.members === 1 ? "" : "s"}` : ""]
    .filter(Boolean)
    .join(" and ");

const assertNoLaunchPromo = async () => {
  const promo = await activePromoUntil();
  if (promo) {
    throw new AppError(`Everything is free until ${promo.toISOString().slice(0, 10)} — there's nothing to buy yet.`, 400, "LAUNCH_PROMO");
  }
};

/** The subscription that is running now (paid and not over) */
const runningSubscription = async (ownerId: string, now = new Date()) => {
  const sub = await prisma.subscription.findUnique({ where: { userId: ownerId }, include: { plan: true } });
  return sub && sub.status === "active" && sub.currentPeriodEnd > now ? sub : null;
};

/**
 * A plan for a full period, with its add-ons. When the same plan is still running with fewer add-ons, the new
 * ones start as soon as this is paid, so the days left in the current period are added too.
 */
export const quotePlan = async (
  ownerId: string,
  planId: string,
  interval: Interval,
  extras: Extras = NO_EXTRAS,
  opts: { staff?: boolean } = {},
): Promise<Quote> => {
  // a plan on sale, one no longer sold that this workspace is on (it can still be renewed), or a Custom plan
  // made for this account; staff (making an invoice by hand) can use any plan that is on
  const current = await prisma.subscription.findUnique({ where: { userId: ownerId } });
  const plan = await prisma.plan.findFirst({
    where: {
      id: planId,
      active: true,
      ...(opts.staff || current?.planId === planId ? {} : { OR: [{ isPublic: true, ownerId: null }, { ownerId }] }),
    },
  });
  if (!plan) throw new AppError("That plan isn't available.", 400, "PLAN_NOT_FOUND");
  const kept = keptPrice(plan, interval, current);
  const base = kept ?? priceOf(plan, interval);
  if (base <= 0) throw new AppError("The Free plan doesn't need an invoice — cancel your subscription instead.", 400, "FREE_PLAN");
  const problem = extrasProblem(plan, extras);
  if (problem) throw new AppError(problem, 400, "INVALID_ADDONS");

  const lines: QuoteLine[] = [{ label: `${plan.name} — ${periodWords(interval)}${kept !== null ? " (your kept price)" : ""}`, amount: base }];
  const year = await monthsInYear();
  const addons = addonsPrice(plan, interval, extras, year);
  if (addons > 0) lines.push({ label: `${addedWords(extras)} — ${periodWords(interval)}`, amount: addons });

  const sub = await runningSubscription(ownerId);
  if (sub && sub.planId === plan.id) {
    const catchUp = proratedUpgrade(
      plan,
      sub.interval as Interval,
      { profiles: sub.extraProfiles, members: sub.extraMembers },
      extras,
      sub.currentPeriodEnd,
      undefined,
      year,
    );
    if (catchUp > 0) lines.push({ label: `The new add-ons until ${sub.currentPeriodEnd.toISOString().slice(0, 10)}`, amount: catchUp });
  }
  return { plan, kind: "plan", interval, extras, lines, subtotal: sum(lines), description: `${describeSize(plan.name, extras)} — ${periodWords(interval)}` };
};

/**
 * More add-ons on the plan that is running: the new total (never fewer — fewer add-ons are chosen when
 * renewing), paid only for the days left in the period. The renewal date doesn't change.
 */
export const quoteAddons = async (ownerId: string, extras: Extras): Promise<Quote> => {
  const sub = await runningSubscription(ownerId);
  if (!sub) throw new AppError("You need a paid plan before adding profiles or members.", 400, "NO_SUBSCRIPTION");
  const plan = sub.plan;
  const problem = extrasProblem(plan, extras);
  if (problem) throw new AppError(problem, 400, "INVALID_ADDONS");
  const from = { profiles: sub.extraProfiles, members: sub.extraMembers };
  if (extras.profiles < from.profiles || extras.members < from.members) {
    throw new AppError("To have fewer add-ons, choose the smaller size when you renew your plan.", 400, "ADDONS_DECREASE");
  }
  const added = { profiles: extras.profiles - from.profiles, members: extras.members - from.members };
  if (!added.profiles && !added.members) throw new AppError("Choose what to add.", 400, "INVALID_ADDONS");
  const until = sub.currentPeriodEnd.toISOString().slice(0, 10);
  const amount = proratedUpgrade(plan, sub.interval as Interval, from, extras, sub.currentPeriodEnd, undefined, await monthsInYear());
  if (amount <= 0) throw new AppError("Your plan ends too soon to add to it — renew it with the size you need.", 400, "PERIOD_ENDING");
  return {
    plan,
    kind: "addons",
    interval: sub.interval as Interval,
    extras,
    lines: [{ label: `${addedWords(added)} until ${until}`, amount }],
    subtotal: amount,
    description: `DiceLogin ${plan.name}: ${addedWords(added)} until ${until}`,
  };
};

/**
 * What comes off a quote: a coupon or the invited-by-a-friend welcome discount (the bigger one, never both),
 * then the account credit, up to what's left. `db` is the transaction when an invoice is being made.
 */
const takeOff = async (ownerId: string, q: Quote, couponCode: string | undefined, db: Prisma.TransactionClient | typeof prisma = prisma) => {
  const coupon = couponCode ? await couponDiscount(ownerId, couponCode, q.plan.id, q.subtotal, db) : null;
  const welcome = await welcomeDiscount(ownerId, q.subtotal, db);
  const useWelcome = !!welcome && welcome.discount > (coupon?.discount ?? 0);
  const discount = useWelcome ? welcome!.discount : (coupon?.discount ?? 0);
  const { available } = await creditBalance(ownerId, db);
  const creditUsed = Math.min(available, q.subtotal - discount);
  return {
    discount,
    code: useWelcome ? null : (coupon?.code ?? null),
    discountLabel: useWelcome ? welcome!.label : "",
    creditUsed,
    total: q.subtotal - discount - creditUsed,
  };
};

/** The quote with a coupon (only checked, not used), the welcome discount and the account credit */
export const priceQuote = async (ownerId: string, q: Quote, couponCode?: string) => {
  const off = await takeOff(ownerId, q, couponCode);
  return { kind: q.kind, lines: q.lines, subtotal: q.subtotal, currency: q.plan.currency, ...off };
};

/** Before a new invoice, so an account never has two open: one at a time per account, unless a payment for the open one is being checked */
export const voidOpenInvoices = async (tx: Prisma.TransactionClient, ownerId: string, pendingMessage: string) => {
  await lockAccount(tx, ownerId);
  // the invoice first (a payment being sent holds it), then look for that payment
  await tx.$executeRaw`SELECT 1 FROM "Invoice" WHERE "userId" = ${ownerId} AND "status" = 'open' FOR UPDATE`;
  await assertNoPendingPayment({ userId: ownerId, invoice: { status: "open" } }, pendingMessage, tx);
  await tx.invoice.updateMany({ where: { userId: ownerId, status: "open" }, data: { status: "void", voidedAt: new Date() } });
};

/** A quote → an open invoice (any earlier open invoice is voided) */
const invoiceFor = async (ownerId: string, q: Quote, couponCode?: string) => {
  await referralSettings(); // read (and cached) now, not while others wait for the lock
  // any error (a wrong coupon, a payment being checked) undoes all of it: the open invoice stays open
  const result = await prisma.$transaction(async (tx) => {
    await voidOpenInvoices(tx, ownerId, "We're still checking the payment you sent. You can choose a new plan once it's approved or rejected.");
    if (couponCode) await claimCoupon(tx, normalizeCode(couponCode));
    const off = await takeOff(ownerId, q, couponCode, tx);
    const invoice = await tx.invoice.create({
      data: {
        number: invoiceNumber(),
        userId: ownerId,
        customerEmail: (await tx.user.findUnique({ where: { id: ownerId }, select: { email: true } }))?.email ?? "",
        planId: q.plan.id,
        interval: q.interval,
        kind: q.kind,
        extraProfiles: q.extras.profiles,
        extraMembers: q.extras.members,
        description: q.description,
        subtotal: q.subtotal,
        discount: off.discount,
        discountLabel: off.discountLabel,
        creditUsed: off.creditUsed,
        total: off.total,
        currency: q.plan.currency,
        couponCode: off.code,
      },
      select: invoiceSelect,
    });
    // all of it paid with credit: nothing to send, the plan starts now
    if (invoice.total === 0 && off.creditUsed > 0) {
      const paid = await payInvoiceTx(tx, invoice.id, null, "credit");
      return { invoice: { ...invoice, status: paid.invoice.status, paidAt: paid.invoice.paidAt, amountPaid: paid.invoice.amountPaid }, paid };
    }
    return { invoice, paid: null };
  });
  if (result.paid) emitInvoicePaid(result.paid);
  return result.invoice;
};

/** Pick a paid plan (and its add-ons) → an open invoice */
export const checkout = async (ownerId: string, planId: string, interval: Interval, couponCode?: string, extras: Extras = NO_EXTRAS) => {
  await assertNoLaunchPromo();
  return invoiceFor(ownerId, await quotePlan(ownerId, planId, interval, extras), couponCode);
};

/** More profiles or members on the running plan → an open invoice for the days left */
export const buyAddons = async (ownerId: string, extras: Extras, couponCode?: string) => {
  await assertNoLaunchPromo();
  return invoiceFor(ownerId, await quoteAddons(ownerId, extras), couponCode);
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
export const periodFor = async (db: Db, invoice: { userId: string; planId: string; interval: string; kind?: string }, now = new Date()) => {
  const current = await db.subscription.findUnique({ where: { userId: invoice.userId } });
  const continues = !!current && current.status === "active" && current.planId === invoice.planId && current.currentPeriodEnd > now;
  // add-ons don't move the renewal date
  if (invoice.kind === "addons" && continues) return { start: current!.currentPeriodStart, end: current!.currentPeriodEnd };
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
  // one at a time per invoice: a second "paid" (two staff, a webhook sent twice) waits here, then sees it's paid
  await tx.$executeRaw`SELECT 1 FROM "Invoice" WHERE "id" = ${id} FOR UPDATE`;
  const found = await tx.invoice.findUnique({ where: { id } });
  if (!found) throw new AppError("Invoice not found", 404, "INVOICE_NOT_FOUND");
  if (found.status !== "open") throw new AppError(`This invoice is ${found.status}.`, 400, "INVOICE_NOT_OPEN");
  // (open invoices go with a deleted account; only paid ones stay)
  if (!found.userId) throw new AppError("This customer has deleted their account.", 400, "ACCOUNT_DELETED");
  const invoice = { ...found, userId: found.userId };
  const now = new Date();
  if (opts.periodEnd && opts.periodEnd <= now) throw new AppError("The end date must be in the future.", 400, "INVALID_DATE");
  const interval = invoice.interval as Interval;

  // add-ons for the running plan: that plan must still be running (else staff refund the invoice instead)
  const current = await tx.subscription.findUnique({ where: { userId: invoice.userId } });
  if (invoice.kind === "addons" && !(current && current.status === "active" && current.planId === invoice.planId && current.currentPeriodEnd > now)) {
    throw new AppError("This invoice adds to a plan that has ended or changed since. Refund it, or make a new invoice.", 400, "ADDONS_PLAN_CHANGED");
  }

  const paid = await tx.invoice.update({
    where: { id },
    data: { status: "paid", paidAt: now, providerRef: reference, provider, amountPaid: opts.amountPaid ?? invoice.total },
  });
  if (invoice.couponCode) {
    await tx.coupon.updateMany({ where: { code: invoice.couponCode }, data: { redemptions: { increment: 1 } } });
  }
  // the credit it used is spent; who invited this customer gets their share
  await onInvoicePaid(tx, invoice, paid.amountPaid ?? 0, now);

  const extras = { extraProfiles: invoice.extraProfiles, extraMembers: invoice.extraMembers };
  if (invoice.kind === "addons") {
    const subscription = await tx.subscription.update({
      where: { userId: invoice.userId },
      data: { ...extras, ...(opts.periodEnd ? { currentPeriodEnd: opts.periodEnd } : {}) },
    });
    return { invoice: paid, subscription };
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
      ...extras,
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
      ...extras,
      provider,
      providerRef: reference,
      ...(current && current.planId !== invoice.planId ? NO_PRICE_LOCK : {}),
    },
  });
  return { invoice: paid, subscription };
};

/** The "invoice.paid" webhook, after the transaction */
export const emitInvoicePaid = (result: Awaited<ReturnType<typeof payInvoiceTx>>) =>
  result.invoice.userId &&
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
    await tx.$executeRaw`SELECT 1 FROM "Invoice" WHERE "id" = ${id} FOR UPDATE`;
    const invoice = await tx.invoice.findUnique({ where: { id } });
    if (!invoice) throw new AppError("Invoice not found", 404, "INVOICE_NOT_FOUND");
    if (invoice.status !== "paid") throw new AppError("Only a paid invoice can be refunded.", 400, "INVOICE_NOT_PAID");
    const refunded = await tx.invoice.update({ where: { id }, data: { status: "refunded", refundedAt: new Date() } });
    await onInvoiceRefunded(tx, invoice);
    if (endSubscription && invoice.userId) {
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
export const setSubscription = async (
  userId: string,
  input: { planId: string; interval: Interval; periodEnd: Date; note: string; extraProfiles?: number; extraMembers?: number },
) => {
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
    // staff can give add-ons too; left out = none
    extraProfiles: input.extraProfiles ?? 0,
    extraMembers: input.extraMembers ?? 0,
  };
  const current = await prisma.subscription.findUnique({ where: { userId }, select: { planId: true } });
  const subscription = await prisma.subscription.upsert({
    where: { userId },
    create: { userId, currentPeriodStart: new Date(), ...data },
    update: { ...data, ...(current && current.planId !== plan.id ? NO_PRICE_LOCK : {}) },
  });
  return { user, subscription };
};


/** The invoices list's filters (the CSV export uses the same) */
export const invoicesWhere = (opts: { status?: string; q?: string }) => {
  const where: Prisma.InvoiceWhereInput = {};
  if (opts.status) where.status = opts.status;
  if (opts.q) where.OR = [{ number: { contains: opts.q, mode: "insensitive" } }, { customerEmail: { contains: opts.q, mode: "insensitive" } }, { user: { email: { contains: opts.q, mode: "insensitive" } } }];
  return where;
};

export const listInvoices = async (opts: { status?: string; q?: string; paging: Paging }) => {
  const where = invoicesWhere(opts);
  const [items, total] = await Promise.all([
    prisma.invoice.findMany({
      where,
      select: { ...invoiceSelect, providerRef: true, customerEmail: true, user: { select: { id: true, email: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...pageArgs(opts.paging),
    }),
    prisma.invoice.count({ where }),
  ]);
  return paged(items, total, opts.paging);
};

export const subscriptionsWhere = (opts: { q?: string }): Prisma.SubscriptionWhereInput =>
  opts.q ? { user: { email: { contains: opts.q, mode: "insensitive" } } } : {};

export const listSubscriptions = async (opts: { q?: string; paging: Paging }) => {
  const where = subscriptionsWhere(opts);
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
  const [active, paid30, refunded30, open, pendingPayments, gatewayAttention] = await Promise.all([
    prisma.subscription.findMany({ where: { status: "active", currentPeriodEnd: { gt: now } }, include: { plan: true } }),
    received({ status: { in: ["paid", "refunded"] }, paidAt: { gte: d30 } }),
    received({ status: "refunded", refundedAt: { gte: d30 } }),
    prisma.invoice.count({ where: { status: "open" } }),
    prisma.paymentSubmission.count({ where: { status: "pending" } }),
    // gateway payments that need a look (too little paid, or money for a closed invoice)
    prisma.gatewayPayment.count({ where: { status: { in: ["review", "wrong_amount"] } } }),
  ]);
  // monthly recurring revenue: yearly plans count as 1/12 a month
  const year = await monthsInYear();
  const mrr = active.reduce((s, sub) => {
    const extras = { profiles: sub.extraProfiles, members: sub.extraMembers };
    const base = (i: Interval) => keptPrice(sub.plan, i, sub, now) ?? priceOf(sub.plan, i);
    return s + (sub.interval === "year" ? Math.round((base("year") + addonsPrice(sub.plan, "year", extras, year)) / 12) : base("month") + addonsPrice(sub.plan, "month", extras));
  }, 0);
  const byPlan: Record<string, number> = {};
  for (const sub of active) byPlan[sub.plan.name] = (byPlan[sub.plan.name] ?? 0) + 1;
  return {
    mrr,
    revenue30: paid30 - refunded30,
    activeSubscriptions: active.length,
    openInvoices: open,
    pendingPayments,
    gatewayAttention,
    byPlan,
  };
};

// Plans and coupons (staff)
export const allPlans = async () => {
  const now = new Date();
  const plans = await prisma.plan.findMany({
    orderBy: [{ ownerId: { sort: "asc", nulls: "first" } }, { sortOrder: "asc" }, { createdAt: "asc" }],
    include: { _count: { select: { subscriptions: { where: { status: "active", currentPeriodEnd: { gt: now } } } } } },
  });
  // whose Custom plan it is
  const ownerIds = plans.flatMap((p) => (p.ownerId ? [p.ownerId] : []));
  const owners = ownerIds.length ? await prisma.user.findMany({ where: { id: { in: ownerIds } }, select: { id: true, email: true } }) : [];
  return withDiscount(
    plans.map(({ _count, ...p }) => ({ ...p, subscriberCount: _count.subscriptions, owner: owners.find((o) => o.id === p.ownerId) ?? null })),
  );
};

/**
 * A new yearly discount. With `repriceYears`, every paid plan on sale gets a yearly price of twelve months less the
 * discount, to the cent (the add-ons always follow). Returns the plans whose yearly price changed.
 */
export const setYearlyDiscount = async (percent: number, repriceYears: boolean, by: string) => {
  await setSetting("billing", { yearlyDiscountPercent: percent }, by);
  if (!repriceYears) return [];
  const months = yearMonths(percent);
  const paid = await prisma.plan.findMany({ where: { priceMonthly: { gt: 0 }, isPublic: true }, select: { id: true, name: true, priceMonthly: true, priceYearly: true } });
  const changed = paid.filter((p) => Math.round(p.priceMonthly * months) !== p.priceYearly);
  for (const p of changed) await prisma.plan.update({ where: { id: p.id }, data: { priceYearly: Math.round(p.priceMonthly * months) } });
  return changed.map((p) => ({ id: p.id, name: p.name, from: p.priceYearly, to: Math.round(p.priceMonthly * months) }));
};

export const updatePlan = async (id: string, data: Prisma.PlanUpdateInput) => {
  const exists = await prisma.plan.findUnique({ where: { id } });
  if (!exists) throw new AppError("Plan not found", 404, "PLAN_NOT_FOUND");
  if (id === "free" && (data.active === false || data.priceMonthly || data.priceYearly || data.addonProfilePrice || data.addonMemberPrice)) {
    throw new AppError("The Free plan must stay free and active.", 400, "FREE_PLAN");
  }
  // the most with add-ons can't be less than what the plan includes (0 = no limit)
  const n = (v: unknown, fallback: number) => (typeof v === "number" ? v : fallback);
  const profiles = n(data.profileLimit, exists.profileLimit);
  const members = n(data.memberLimit, exists.memberLimit);
  const maxProfiles = n(data.maxProfiles, exists.maxProfiles);
  const maxMembers = n(data.maxMembers, exists.maxMembers);
  if (maxProfiles && maxProfiles < profiles) {
    throw new AppError(`The most profiles (${maxProfiles}) can't be less than the plan includes (${profiles}).`, 400, "INVALID_PLAN");
  }
  if (maxMembers && maxMembers < members) {
    throw new AppError(`The most team members (${maxMembers}) can't be less than the plan includes (${members}).`, 400, "INVALID_PLAN");
  }
  return prisma.plan.update({ where: { id }, data });
};

/** A copy of a plan to start a new one from: hidden and off (nobody can buy it) until it's ready */
export const duplicatePlan = async (id: string) => {
  const from = await prisma.plan.findUnique({ where: { id } });
  if (!from) throw new AppError("Plan not found", 404, "PLAN_NOT_FOUND");
  if (from.ownerId) throw new AppError("A Custom plan is made for one account — make a new one from Sales.", 400, "CUSTOM_PLAN");
  const { createdAt: _c, updatedAt: _u, ...rest } = from;
  const base = from.id.replace(/-copy-[0-9a-f]+$/, "").slice(0, 24);
  return prisma.plan.create({
    data: {
      ...rest,
      id: `${base}-copy-${crypto.randomBytes(2).toString("hex")}`,
      name: `${from.name} (copy)`.slice(0, 40),
      isPublic: false,
      active: false,
      highlight: false,
      sortOrder: from.sortOrder + 1,
    },
  });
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

/** Change a coupon's terms (its code stays: customers may already have it) */
export const updateCoupon = async (
  id: string,
  data: { description: string; percentOff?: number | null; amountOff?: number | null; maxRedemptions?: number | null; expiresAt?: Date | null; planIds: string[] },
) => {
  if (!data.percentOff === !data.amountOff) throw new AppError("Set either a percentage or an amount off.", 400, "INVALID_COUPON");
  const current = await prisma.coupon.findUnique({ where: { id }, select: { redemptions: true } });
  if (!current) throw new AppError("Coupon not found", 404, "COUPON_NOT_FOUND");
  if (data.maxRedemptions != null && data.maxRedemptions < current.redemptions) {
    throw new AppError(`It has been used ${current.redemptions} times already — the limit can't be lower.`, 400, "INVALID_COUPON");
  }
  return prisma.coupon.update({
    where: { id },
    data: {
      description: data.description,
      percentOff: data.percentOff ?? null,
      amountOff: data.amountOff ?? null,
      maxRedemptions: data.maxRedemptions ?? null,
      expiresAt: data.expiresAt ?? null,
      planIds: data.planIds,
    },
  });
};

/** Only a coupon nobody used can be deleted; a used one is turned off (its invoices keep the code) */
export const deleteCoupon = async (id: string) => {
  const current = await prisma.coupon.findUnique({ where: { id }, select: { id: true, code: true, redemptions: true } });
  if (!current) throw new AppError("Coupon not found", 404, "COUPON_NOT_FOUND");
  if (current.redemptions > 0) throw new AppError("This coupon has been used — turn it off instead.", 400, "COUPON_USED");
  await prisma.coupon.delete({ where: { id } });
  return current;
};
