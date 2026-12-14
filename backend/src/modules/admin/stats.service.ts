import prisma from "../../database/prisma.js";
import { liftExpiredBlocks } from "../../shared/utils/suspension.js";
import { billingSummary } from "../billing/billing.service.js";
import type { StaffRole } from "../../middlewares/staff.js";

// Admin → Dashboard: what needs doing, the money (finance roles), counts and the signups of the last 30 days.

const DAY = 24 * 60 * 60 * 1000;

/** The same split as the admin pages: who sees money, who handles customers */
const MONEY_ROLES: StaffRole[] = ["SUPER_ADMIN", "ADMIN", "FINANCE"];
const SUPPORT_ROLES: StaffRole[] = ["SUPER_ADMIN", "ADMIN", "SUPPORT"];
export const seesMoney = (role: StaffRole) => MONEY_ROLES.includes(role);
const handlesSupport = (role: StaffRole) => SUPPORT_ROLES.includes(role);

export type WorkCounts = {
  /** crypto payments waiting to be checked */
  payments?: number;
  /** tickets waiting for staff */
  tickets?: number;
  ticketsUnassigned?: number;
  ticketsMine?: number;
  /** abuse reports nobody has looked at */
  abuse?: number;
  /** app error reports in the last 24 hours */
  errors24h?: number;
  /** Custom plan requests nobody has answered (every staff role sees Sales) */
  leads?: number;
};

/**
 * What waits for this staff member, only for the sections their role opens. Small enough to ask for every
 * minute (the sidebar badges).
 */
export const adminCounts = async (role: StaffRole, staffId: string): Promise<WorkCounts> => {
  const money = seesMoney(role);
  const support = handlesSupport(role);
  const since = new Date(Date.now() - DAY);
  const none = Promise.resolve(undefined);
  const [payments, tickets, ticketsUnassigned, ticketsMine, abuse, errors24h, leads] = await Promise.all([
    // crypto sent by hand to check, and gateway payments that need a look (too little, or a closed invoice)
    money
      ? Promise.all([
          prisma.paymentSubmission.count({ where: { status: "pending" } }),
          prisma.gatewayPayment.count({ where: { status: { in: ["review", "wrong_amount"] } } }),
        ]).then(([a, b]) => a + b)
      : none,
    support ? prisma.supportTicket.count({ where: { status: "open" } }) : none,
    support ? prisma.supportTicket.count({ where: { status: "open", assignedToId: null } }) : none,
    support ? prisma.supportTicket.count({ where: { status: "open", assignedToId: staffId } }) : none,
    support ? prisma.abuseReport.count({ where: { status: "new" } }) : none,
    support ? prisma.clientError.count({ where: { createdAt: { gte: since } } }) : none,
    prisma.salesLead.count({ where: { status: "new" } }),
  ]);
  return Object.fromEntries(
    Object.entries({ payments, tickets, ticketsUnassigned, ticketsMine, abuse, errors24h, leads }).filter(([, v]) => v !== undefined),
  ) as WorkCounts;
};

const dayKey = (d: Date) => d.toISOString().slice(0, 10);
/** The last `n` days, oldest first, as YYYY-MM-DD (UTC) */
const lastDays = (n: number, now: number) => Array.from({ length: n }, (_, i) => dayKey(new Date(now - (n - 1 - i) * DAY)));

/**
 * Money in per day for the last 60 days: what was paid that day less what was refunded that day (the same
 * sums as "Revenue, last 30 days"). Invoices from before the amount received was recorded count their total.
 */
const revenueByDay = async (now: number) => {
  const from = new Date(now - 59 * DAY);
  from.setUTCHours(0, 0, 0, 0);
  const [paid, refunded] = await Promise.all([
    prisma.$queryRaw<{ day: Date; amount: bigint }[]>`
      SELECT date_trunc('day', "paidAt") AS day, SUM(COALESCE("amountPaid", "total"))::bigint AS amount
      FROM "Invoice" WHERE "status" IN ('paid', 'refunded') AND "paidAt" >= ${from}
      GROUP BY 1`,
    prisma.$queryRaw<{ day: Date; amount: bigint }[]>`
      SELECT date_trunc('day', "refundedAt") AS day, SUM(COALESCE("amountPaid", "total"))::bigint AS amount
      FROM "Invoice" WHERE "status" = 'refunded' AND "refundedAt" >= ${from}
      GROUP BY 1`,
  ]);
  const net = new Map<string, number>();
  for (const p of paid) net.set(dayKey(p.day), (net.get(dayKey(p.day)) ?? 0) + Number(p.amount));
  for (const r of refunded) net.set(dayKey(r.day), (net.get(dayKey(r.day)) ?? 0) - Number(r.amount));
  return lastDays(60, now).map((day) => ({ day, amount: net.get(day) ?? 0 }));
};

const moneyStats = async (now: number) => {
  const [summary, days, paidInvoices30] = await Promise.all([
    billingSummary(),
    revenueByDay(now),
    prisma.invoice.count({ where: { status: { in: ["paid", "refunded"] }, paidAt: { gte: new Date(now - 30 * DAY) } } }),
  ]);
  const sum = (list: { amount: number }[]) => list.reduce((s, d) => s + d.amount, 0);
  return {
    mrr: summary.mrr,
    revenue30: summary.revenue30,
    /** the 30 days before those, to compare */
    revenuePrev30: sum(days.slice(0, 30)),
    paidInvoices30,
    activeSubscriptions: summary.activeSubscriptions,
    openInvoices: summary.openInvoices,
    byPlan: summary.byPlan,
    /** money in per day, last 30 days */
    revenue: days.slice(30),
  };
};

export const adminStats = async (role: StaffRole, staffId: string) => {
  await liftExpiredBlocks();
  const now = Date.now();
  const d7 = new Date(now - 7 * DAY);
  const d30 = new Date(now - 30 * DAY);
  const [users, verified, blocked, new7, new30, active7, profiles, teams, staff, signups, work, money] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { isVerified: true } }),
    prisma.user.count({ where: { suspendedAt: { not: null } } }),
    prisma.user.count({ where: { isVerified: true, createdAt: { gte: d7 } } }),
    prisma.user.count({ where: { isVerified: true, createdAt: { gte: d30 } } }),
    prisma.device.findMany({ where: { lastSeenAt: { gte: d7 }, revokedAt: null }, distinct: ["userId"], select: { userId: true } }),
    prisma.profile.count({ where: { deletedAt: null } }),
    prisma.teamMember.findMany({ where: { status: "active" }, distinct: ["ownerId"], select: { ownerId: true } }),
    prisma.user.count({ where: { role: { not: "USER" } } }),
    prisma.$queryRaw<{ day: Date; count: bigint }[]>`
      SELECT date_trunc('day', "createdAt") AS day, COUNT(*)::bigint AS count
      FROM "User" WHERE "isVerified" = true AND "createdAt" >= ${d30}
      GROUP BY 1 ORDER BY 1`,
    adminCounts(role, staffId),
    seesMoney(role) ? moneyStats(now) : Promise.resolve(undefined),
  ]);

  // every day of the last 30, zeros included
  const byDay = new Map(signups.map((s) => [dayKey(s.day), Number(s.count)]));
  const days = lastDays(30, now).map((day) => ({ day, signups: byDay.get(day) ?? 0 }));

  return {
    users: { total: users, verified, blocked, new7, new30, active7: active7.length },
    profiles,
    teams: teams.length,
    staff,
    signups: days,
    work,
    ...(money ? { money } : {}),
  };
};
