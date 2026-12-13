import type { Response } from "express";
import prisma from "../../database/prisma.js";
import { usersWhere } from "./users.service.js";
import { invoicesWhere, subscriptionsWhere } from "../billing/billing.service.js";
import { paymentsWhere } from "../billing/payment.service.js";

// CSV downloads of the admin lists (Users, Invoices, Payments, Subscriptions), with the same filters as the page.
// Written out in batches so a big list never sits in memory; at most 50,000 rows.

export const EXPORT_KINDS = ["users", "invoices", "payments", "subscriptions"] as const;
export type ExportKind = (typeof EXPORT_KINDS)[number];
export const EXPORT_MAX = 50_000;
const BATCH = 1000;

type Cell = string | number | boolean | Date | null | undefined;

/** One CSV cell. Text that a spreadsheet would run as a formula (=, +, -, @) gets a ' in front. */
export const csvCell = (v: Cell) => {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString();
  if (typeof v !== "string") return String(v);
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const line = (cells: Cell[]) => `${cells.map(csvCell).join(",")}\r\n`;
const money = (cents: number | null | undefined) => (cents === null || cents === undefined ? "" : (cents / 100).toFixed(2));

type Filters = { q?: string; status?: string; role?: string };

/** One kind: its columns and how to read a batch after the last id */
const sources: Record<ExportKind, { header: string[]; batch: (f: Filters, after: string | undefined) => Promise<{ id: string; row: Cell[] }[]> }> = {
  users: {
    header: ["id", "email", "role", "verified", "blocked", "two_step", "profiles", "plan", "joined"],
    batch: async (f, after) =>
      (
        await prisma.user.findMany({
          where: usersWhere(f),
          select: {
            id: true,
            email: true,
            role: true,
            isVerified: true,
            suspendedAt: true,
            twoFactorEnabledAt: true,
            createdAt: true,
            subscription: { select: { planId: true, status: true } },
            _count: { select: { profiles: { where: { deletedAt: null } } } },
          },
          orderBy: { id: "asc" },
          take: BATCH,
          ...(after ? { cursor: { id: after }, skip: 1 } : {}),
        })
      ).map((u) => ({
        id: u.id,
        row: [u.id, u.email, u.role, u.isVerified, !!u.suspendedAt, !!u.twoFactorEnabledAt, u._count.profiles, u.subscription?.status === "active" ? u.subscription.planId : "free", u.createdAt],
      })),
  },
  invoices: {
    header: ["number", "email", "plan", "interval", "kind", "description", "subtotal", "discount", "total", "paid", "currency", "status", "coupon", "reference", "created", "paid_at", "refunded_at"],
    batch: async (f, after) =>
      (
        await prisma.invoice.findMany({
          where: invoicesWhere(f),
          include: { user: { select: { email: true } } },
          orderBy: { id: "asc" },
          take: BATCH,
          ...(after ? { cursor: { id: after }, skip: 1 } : {}),
        })
      ).map((i) => ({
        id: i.id,
        row: [
          i.number,
          i.user?.email ?? i.customerEmail,
          i.planId,
          i.interval,
          i.kind,
          i.description,
          money(i.subtotal),
          money(i.discount),
          money(i.total),
          money(i.amountPaid ?? (i.status === "paid" || i.status === "refunded" ? i.total : null)),
          i.currency,
          i.status,
          i.couponCode,
          i.providerRef,
          i.createdAt,
          i.paidAt,
          i.refundedAt,
        ],
      })),
  },
  payments: {
    header: ["id", "email", "invoice", "invoice_total", "received", "coin", "network", "tx_id", "status", "reviewed_by", "sent", "reviewed"],
    batch: async (f, after) =>
      (
        await prisma.paymentSubmission.findMany({
          where: paymentsWhere(f),
          select: {
            id: true,
            coin: true,
            network: true,
            txId: true,
            status: true,
            amountReceived: true,
            reviewedBy: true,
            reviewedAt: true,
            createdAt: true,
            user: { select: { email: true } },
            invoice: { select: { number: true, total: true } },
          },
          orderBy: { id: "asc" },
          take: BATCH,
          ...(after ? { cursor: { id: after }, skip: 1 } : {}),
        })
      ).map((p) => ({
        id: p.id,
        row: [p.id, p.user.email, p.invoice.number, money(p.invoice.total), money(p.amountReceived), p.coin, p.network, p.txId, p.status, p.reviewedBy, p.createdAt, p.reviewedAt],
      })),
  },
  subscriptions: {
    header: ["email", "plan", "interval", "status", "extra_profiles", "extra_members", "period_start", "period_end", "cancels_at_end", "kept_price_month", "kept_price_year", "kept_until"],
    batch: async (f, after) =>
      (
        await prisma.subscription.findMany({
          where: subscriptionsWhere(f),
          include: { user: { select: { email: true } }, plan: { select: { name: true } } },
          orderBy: { id: "asc" },
          take: BATCH,
          ...(after ? { cursor: { id: after }, skip: 1 } : {}),
        })
      ).map((s) => ({
        id: s.id,
        row: [
          s.user.email,
          s.plan.name,
          s.interval,
          s.status,
          s.extraProfiles,
          s.extraMembers,
          s.currentPeriodStart,
          s.currentPeriodEnd,
          s.cancelAtPeriodEnd,
          money(s.priceMonthlyLock),
          money(s.priceYearlyLock),
          s.priceLockUntil,
        ],
      })),
  },
};

/** Write the CSV to the response; returns how many rows went out (and whether it stopped at the maximum) */
export const streamCsv = async (res: Response, kind: ExportKind, filters: Filters) => {
  const source = sources[kind];
  const day = new Date().toISOString().slice(0, 10);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="dicelogin-${kind}-${day}.csv"`);
  res.setHeader("Cache-Control", "no-store");
  // a byte-order mark so Excel reads the letters right
  res.write(`﻿${line(source.header)}`);
  let rows = 0;
  let after: string | undefined;
  while (rows < EXPORT_MAX) {
    const batch = await source.batch(filters, after);
    if (!batch.length) break;
    const take = batch.slice(0, EXPORT_MAX - rows);
    const ok = res.write(take.map((b) => line(b.row)).join(""));
    rows += take.length;
    after = batch[batch.length - 1].id;
    if (batch.length < BATCH) break;
    // let a slow download catch up before reading more
    if (!ok) await new Promise((r) => res.once("drain", r));
  }
  res.end();
  return { rows, capped: rows >= EXPORT_MAX };
};
