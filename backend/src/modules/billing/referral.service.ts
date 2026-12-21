import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import prisma from "../../database/prisma.js";
import { lockAccount } from "../../database/lockAccount.js";
import AppError from "../../shared/errors/AppError.js";
import { pageArgs, paged, type Paging } from "../../shared/utils/paging.js";
import { getSetting, type ReferralSettings } from "../system/settings.js";

// Referrals and account credit.
//  - Every account can get a referral code; a link with it (?ref=CODE) brings someone to sign up.
//  - The invited account gets `welcomePercent` off its first payment (not on top of a coupon: the bigger one wins).
//  - While the invited account is in its first `months`, each payment it makes gives the one who invited
//    `rewardPercent` of it as account credit, usable after `holdDays` (a refund before then takes it back).
//  - Credit comes off the next invoice by itself; it's only spent when that invoice is paid.
// Credit is a ledger (CreditEntry): the balance is the sum of the rows whose availableAt has passed.

type Db = Prisma.TransactionClient | typeof prisma;
const DAY = 86_400_000;

export const referralSettings = () => getSetting("referral");

// ─── Codes ───────────────────────────────────────────────────

// no 0/O, 1/I/L: easy to read out and type
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from(crypto.randomBytes(8), (b) => ALPHABET[b % ALPHABET.length]).join("");
export const normalizeReferralCode = (code: string) => code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16);

/** This account's code, made the first time it's asked for */
export const referralCodeOf = async (userId: string) => {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { referralCode: true } });
  if (user?.referralCode) return user.referralCode;
  for (let i = 0; i < 5; i++) {
    try {
      await prisma.user.updateMany({ where: { id: userId, referralCode: null }, data: { referralCode: newCode() } });
      const u = await prisma.user.findUnique({ where: { id: userId }, select: { referralCode: true } });
      if (u?.referralCode) return u.referralCode;
      throw new AppError("User not found", 404, "USER_NOT_FOUND");
    } catch (err) {
      // someone else's code (try another), or this account got one a moment ago
      if (!(err instanceof Prisma.PrismaClientKnownRequestError)) throw err;
      const again = await prisma.user.findUnique({ where: { id: userId }, select: { referralCode: true } });
      if (again?.referralCode) return again.referralCode;
    }
  }
  throw new AppError("Couldn't make a referral code. Try again.", 500, "REFERRAL_CODE");
};

/** The account behind a code, if referrals are on and it can still sign in */
export const referrerByCode = async (code: string) => {
  const c = normalizeReferralCode(code);
  if (c.length < 6) return null;
  const s = await referralSettings();
  if (!s.enabled) return null;
  return prisma.user.findFirst({ where: { referralCode: c, isVerified: true, suspendedAt: null }, select: { id: true, email: true } });
};

/** For the sign-up page: does this code work, and what does it give */
export const checkReferralCode = async (code: string) => {
  const s = await referralSettings();
  const who = await referrerByCode(code);
  return who ? { valid: true, welcomePercent: s.welcomePercent } : { valid: false, welcomePercent: 0 };
};

/** At sign-up: remember who invited this new account (never themselves, never twice) */
export const attachReferrer = async (userId: string, code: string | undefined) => {
  if (!code) return;
  const who = await referrerByCode(code);
  if (!who || who.id === userId) return;
  await prisma.user.updateMany({ where: { id: userId, referredById: null }, data: { referredById: who.id } });
};

// ─── Credit ──────────────────────────────────────────────────

/** Credit that can be used now, and credit still waiting (a reward inside its hold) */
export const creditBalance = async (userId: string, db: Db = prisma) => {
  const now = new Date();
  const [ready, waiting] = await Promise.all([
    db.creditEntry.aggregate({ where: { userId, availableAt: { lte: now } }, _sum: { amount: true } }),
    db.creditEntry.aggregate({ where: { userId, availableAt: { gt: now } }, _sum: { amount: true } }),
  ]);
  return { available: Math.max(0, ready._sum.amount ?? 0), waiting: Math.max(0, waiting._sum.amount ?? 0) };
};

export const creditHistory = (userId: string, take = 50) =>
  prisma.creditEntry.findMany({
    where: { userId },
    select: { id: true, amount: true, kind: true, note: true, invoiceId: true, availableAt: true, createdAt: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
  });

/** Staff add or take away credit by hand */
export const adjustCredit = async (userId: string, amount: number, note: string, by: string) => {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true } });
  if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");
  if (!Number.isInteger(amount) || amount === 0) throw new AppError("Enter an amount other than zero.", 400, "INVALID_AMOUNT");
  await prisma.$transaction(async (tx) => {
    await lockAccount(tx, userId);
    if (amount < 0) {
      const { available } = await creditBalance(userId, tx);
      if (available + amount < 0) throw new AppError("That's more than the credit they have now.", 400, "NOT_ENOUGH_CREDIT");
    }
    await tx.creditEntry.create({ data: { userId, amount, kind: "manual", note, createdBy: by } });
  });
  return { user, balance: await creditBalance(userId) };
};

// ─── Discounts on a new invoice ──────────────────────────────

/** Welcome discount: an invited account that hasn't paid anything yet */
export const welcomeDiscount = async (userId: string, subtotal: number, db: Db = prisma) => {
  const s = await referralSettings();
  if (!s.enabled || !s.welcomePercent) return null;
  const user = await db.user.findUnique({ where: { id: userId }, select: { referredById: true } });
  if (!user?.referredById) return null;
  const paidBefore = await db.invoice.count({ where: { userId, status: { in: ["paid", "refunded"] } } });
  if (paidBefore) return null;
  return { discount: Math.min(subtotal, Math.round((subtotal * s.welcomePercent) / 100)), label: `Invited by a friend (${s.welcomePercent}% off)` };
};

// ─── When an invoice is paid or refunded ─────────────────────

/** Inside the payment's transaction: spend the credit the invoice used, and reward who invited the payer */
export const onInvoicePaid = async (tx: Prisma.TransactionClient, invoice: { id: string; number: string; userId: string; creditUsed: number }, amountPaid: number, now: Date) => {
  if (invoice.creditUsed > 0) {
    await tx.creditEntry.create({ data: { userId: invoice.userId, amount: -invoice.creditUsed, kind: "spent", note: `Invoice ${invoice.number}`, invoiceId: invoice.id } });
  }
  if (amountPaid <= 0) return;
  const s = await referralSettings();
  if (!s.enabled || !s.rewardPercent) return;
  const payer = await tx.user.findUnique({ where: { id: invoice.userId }, select: { referredById: true, createdAt: true, email: true } });
  if (!payer?.referredById) return;
  // only in the invited account's first months
  const until = new Date(payer.createdAt);
  until.setUTCMonth(until.getUTCMonth() + s.months);
  if (now > until) return;
  const referrer = await tx.user.findUnique({ where: { id: payer.referredById }, select: { id: true } });
  if (!referrer) return;
  const reward = Math.floor((amountPaid * s.rewardPercent) / 100);
  if (reward <= 0) return;
  await tx.creditEntry.create({
    data: {
      userId: referrer.id,
      amount: reward,
      kind: "referral",
      note: `${s.rewardPercent}% of a payment by ${maskEmail(payer.email)}`,
      invoiceId: invoice.id,
      referredUserId: invoice.userId,
      availableAt: new Date(now.getTime() + s.holdDays * DAY),
    },
  });
};

/** Inside the refund's transaction: give back the credit the invoice used, take back the reward it gave */
export const onInvoiceRefunded = async (tx: Prisma.TransactionClient, invoice: { id: string; number: string; userId: string | null; creditUsed: number }) => {
  if (invoice.userId && invoice.creditUsed > 0) {
    await tx.creditEntry.create({ data: { userId: invoice.userId, amount: invoice.creditUsed, kind: "returned", note: `Invoice ${invoice.number} was refunded`, invoiceId: invoice.id } });
  }
  const rewards = await tx.creditEntry.findMany({ where: { invoiceId: invoice.id, kind: "referral" } });
  for (const r of rewards) {
    const already = await tx.creditEntry.count({ where: { invoiceId: invoice.id, kind: "reversed", userId: r.userId } });
    if (already) continue;
    // a reward still waiting is taken off the waiting credit, not off credit they can use now
    const now = new Date();
    const availableAt = r.availableAt > now ? r.availableAt : now;
    await tx.creditEntry.create({ data: { userId: r.userId, amount: -r.amount, kind: "reversed", note: "The payment it came from was refunded", invoiceId: invoice.id, availableAt } });
  }
};

/** "jane.doe@gmail.com" → "ja•••@gmail.com": the one who invited sees who, but not the whole address */
export const maskEmail = (email: string) => {
  const [name, domain] = email.split("@");
  return `${name.slice(0, 2)}•••@${domain ?? ""}`;
};

// ─── What the customer sees ──────────────────────────────────

export const myReferrals = async (userId: string) => {
  const s = await referralSettings();
  const [code, balance, history, invited] = await Promise.all([
    s.enabled ? referralCodeOf(userId) : Promise.resolve(null),
    creditBalance(userId),
    creditHistory(userId),
    prisma.user.findMany({ where: { referredById: userId }, select: { id: true, email: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 200 }),
  ]);
  const paidBy = new Set(
    (await prisma.invoice.findMany({ where: { userId: { in: invited.map((u) => u.id) }, status: "paid" }, select: { userId: true }, distinct: ["userId"] })).map((i) => i.userId),
  );
  const earned = await prisma.creditEntry.aggregate({ where: { userId, kind: { in: ["referral", "reversed"] } }, _sum: { amount: true } });
  return {
    settings: { enabled: s.enabled, rewardPercent: s.rewardPercent, months: s.months, welcomePercent: s.welcomePercent, holdDays: s.holdDays },
    code,
    balance,
    earned: Math.max(0, earned._sum.amount ?? 0),
    invited: invited.map((u) => ({ email: maskEmail(u.email), joinedAt: u.createdAt, paid: paidBy.has(u.id) })),
    history,
  };
};

// ─── Staff ───────────────────────────────────────────────────

/** Invited accounts, newest first, with who invited them, what they paid and what it earned; `flag` = same sign-in address as the one who invited */
export const listReferrals = async (opts: { q?: string; paging: Paging }) => {
  const where: Prisma.UserWhereInput = { referredById: { not: null } };
  if (opts.q) {
    // either the invited account or the one who invited it
    const match = { contains: opts.q, mode: "insensitive" as const };
    const inviters = await prisma.user.findMany({ where: { email: match, referralCode: { not: null } }, select: { id: true }, take: 500 });
    where.OR = [{ email: match }, { referredById: { in: inviters.map((u) => u.id) } }];
  }
  const [rows, total] = await Promise.all([
    prisma.user.findMany({ where, select: { id: true, email: true, createdAt: true, referredById: true, suspendedAt: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...pageArgs(opts.paging) }),
    prisma.user.count({ where }),
  ]);
  const ids = rows.map((r) => r.id);
  const referrerIds = [...new Set(rows.map((r) => r.referredById!))];
  const [referrers, paid, rewards, events] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: referrerIds } }, select: { id: true, email: true } }),
    prisma.invoice.groupBy({ by: ["userId"], where: { userId: { in: ids }, status: "paid" }, _sum: { amountPaid: true, total: true } }),
    prisma.creditEntry.groupBy({ by: ["referredUserId"], where: { referredUserId: { in: ids }, kind: "referral" }, _sum: { amount: true } }),
    prisma.loginEvent.findMany({ where: { userId: { in: [...ids, ...referrerIds] }, ip: { not: null } }, select: { userId: true, ip: true }, distinct: ["userId", "ip"], take: 5000 }),
  ]);
  const ipsOf = (id: string) => new Set(events.filter((e) => e.userId === id).map((e) => e.ip));
  const items = rows.map((r) => {
    const mine = ipsOf(r.id);
    const theirs = ipsOf(r.referredById!);
    return {
      id: r.id,
      email: r.email,
      joinedAt: r.createdAt,
      blocked: !!r.suspendedAt,
      referrer: referrers.find((x) => x.id === r.referredById) ?? { id: r.referredById!, email: "(account deleted)" },
      paid: (() => {
        const p = paid.find((x) => x.userId === r.id);
        return p ? (p._sum.amountPaid ?? p._sum.total ?? 0) : 0;
      })(),
      earned: rewards.find((x) => x.referredUserId === r.id)?._sum.amount ?? 0,
      sameAddress: [...mine].some((ip) => theirs.has(ip)),
    };
  });
  return paged(items, total, opts.paging);
};

/** Totals for the Referrals page */
export const referralTotals = async () => {
  const [invited, paying, given, waiting] = await Promise.all([
    prisma.user.count({ where: { referredById: { not: null } } }),
    prisma.user.count({ where: { referredById: { not: null }, invoices: { some: { status: "paid" } } } }),
    prisma.creditEntry.aggregate({ where: { kind: { in: ["referral", "reversed"] } }, _sum: { amount: true } }),
    prisma.creditEntry.aggregate({ where: { kind: { in: ["referral", "reversed"] }, availableAt: { gt: new Date() } }, _sum: { amount: true } }),
  ]);
  return { invited, paying, creditGiven: given._sum.amount ?? 0, creditWaiting: waiting._sum.amount ?? 0 };
};

export type { ReferralSettings };
