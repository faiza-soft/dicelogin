import { Prisma } from "@prisma/client";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import { sendNoticeEmail } from "../../shared/utils/sendEmail.js";
import { emitInvoicePaid, payInvoiceTx, paymentSelect, periodFor } from "./billing.service.js";
import { staffAlertEmail } from "../system/settings.js";
import { explorerUrl, isNetwork, NETWORKS, networkLabel, normalizeTxId, readScreenshot, validAddress, type NetworkId } from "./paymentNetworks.js";
import { pageArgs, paged, type Paging } from "../../shared/utils/paging.js";

// Crypto payments, checked by hand: the customer pays to one of our wallets and sends the transaction
// ID + a screenshot; staff look it up on the explorer and approve (the plan starts) or reject it.

/** Sends allowed per invoice (rejected ones count too) — more goes through support */
const MAX_TRIES = 5;

const money = (cents: number, currency: string) => `${(cents / 100).toFixed(2)} ${currency}`;

const notify = (to: string, subject: string, title: string, body: string, lines: string[], link: { path: string; label: string }) =>
  void sendNoticeEmail(to, subject, title, body, lines, link).catch((err) => console.error("billing email failed:", (err as Error).message));

// ─── Payment methods (staff) ──────────────────────────────────

export type MethodInput = { coin: string; network: string; address: string; note: string; active: boolean; sortOrder: number };

const checkMethod = (input: Partial<MethodInput>, network: string) => {
  if (!isNetwork(network)) throw new AppError(`Network must be one of ${Object.keys(NETWORKS).join(", ")}.`, 400, "INVALID_NETWORK");
  if (input.address !== undefined && !validAddress(network, input.address)) {
    throw new AppError(`That doesn't look like a ${NETWORKS[network].label} address.`, 400, "INVALID_ADDRESS");
  }
};

export const listMethods = async () =>
  (await prisma.paymentMethod.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] })).map((m) => ({
    ...m,
    networkLabel: networkLabel(m.network),
  }));

export const createMethod = async (input: MethodInput) => {
  checkMethod(input, input.network);
  return prisma.paymentMethod.create({ data: input });
};

export const updateMethod = async (id: string, input: Partial<MethodInput>) => {
  const current = await prisma.paymentMethod.findUnique({ where: { id } });
  if (!current) throw new AppError("Payment method not found", 404, "METHOD_NOT_FOUND");
  const network = input.network ?? current.network;
  // a new network must fit the address it keeps
  checkMethod({ address: input.address ?? current.address }, network);
  return prisma.paymentMethod.update({ where: { id }, data: input });
};

/** Removed for good only if nobody has paid with it; otherwise it's turned off (history keeps its copy) */
export const deleteMethod = async (id: string) => {
  const current = await prisma.paymentMethod.findUnique({ where: { id }, include: { _count: { select: { submissions: true } } } });
  if (!current) throw new AppError("Payment method not found", 404, "METHOD_NOT_FOUND");
  if (current._count.submissions > 0) {
    await prisma.paymentMethod.update({ where: { id }, data: { active: false } });
    return { method: current, removed: false };
  }
  await prisma.paymentMethod.delete({ where: { id } });
  return { method: current, removed: true };
};

// ─── Customer ─────────────────────────────────────────────────

export type SubmitInput = { methodId: string; txId: string; screenshot: string };

export const submitPayment = async (userId: string, invoiceId: string, input: SubmitInput) => {
  const invoice = await prisma.invoice.findFirst({ where: { id: invoiceId, userId }, include: { user: { select: { email: true } } } });
  if (!invoice) throw new AppError("Invoice not found", 404, "INVOICE_NOT_FOUND");
  if (invoice.status !== "open") throw new AppError("This invoice doesn't need a payment any more.", 400, "INVOICE_NOT_OPEN");

  const method = await prisma.paymentMethod.findFirst({ where: { id: input.methodId, active: true } });
  if (!method || !isNetwork(method.network)) throw new AppError("That payment method isn't available any more. Choose another one.", 400, "METHOD_NOT_FOUND");
  const network: NetworkId = method.network;

  const txId = normalizeTxId(network, input.txId);
  if (!txId) {
    throw new AppError(
      NETWORKS[network].evm
        ? "Enter the transaction ID (TxID): 0x followed by 64 letters and numbers."
        : "Enter the transaction ID (TxID): 64 letters and numbers.",
      400,
      "INVALID_TXID",
    );
  }
  const shot = readScreenshot(input.screenshot);
  if (!shot) throw new AppError("Attach a screenshot of the payment: PNG, JPG or WebP, up to 3 MB.", 400, "INVALID_SCREENSHOT");

  const payment = await prisma.$transaction(async (tx) => {
    // one send at a time per invoice and per transaction ID
    await tx.$executeRaw`SELECT 1 FROM "Invoice" WHERE "id" = ${invoiceId} FOR UPDATE`;
    // the same hash on any network counts as the same payment (EVM IDs carry 0x, the others don't)
    const bare = txId.replace(/^0x/, "");
    const forms = [bare, `0x${bare}`];
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${bare}))`;

    if (await tx.paymentSubmission.findFirst({ where: { invoiceId, status: "pending" }, select: { id: true } })) {
      throw new AppError("We're already checking a payment for this invoice.", 409, "PAYMENT_PENDING");
    }
    if ((await tx.paymentSubmission.count({ where: { invoiceId } })) >= MAX_TRIES) {
      throw new AppError("This invoice has had too many payment attempts. Please contact support with your invoice number.", 429, "TOO_MANY_PAYMENTS");
    }
    const used =
      (await tx.paymentSubmission.findFirst({ where: { txId: { in: forms }, status: { not: "rejected" } }, select: { id: true } })) ??
      (await tx.invoice.findFirst({ where: { providerRef: { in: forms }, status: { in: ["paid", "refunded"] } }, select: { id: true } }));
    if (used) throw new AppError("This transaction ID has already been used for a payment.", 409, "TXID_USED");

    return tx.paymentSubmission.create({
      data: {
        invoiceId,
        userId,
        methodId: method.id,
        coin: method.coin,
        network,
        address: method.address,
        txId,
        screenshot: new Uint8Array(shot.bytes),
        screenshotType: shot.type,
      },
      select: paymentSelect,
    });
  });

  const alert = await staffAlertEmail();
  if (alert) {
    notify(
      alert,
      `Payment to check: ${invoice.number}`,
      "A customer sent a payment",
      `${invoice.user?.email ?? invoice.customerEmail} says they paid ${money(invoice.total, invoice.currency)} for invoice ${invoice.number}.`,
      [`${method.coin} on ${NETWORKS[network].label}`, `TxID: ${txId}`],
      { path: "/admin/billing?tab=payments", label: "Open Admin → Billing → Payments" },
    );
  }
  return { ...payment, networkLabel: networkLabel(payment.network) };
};

const screenshotOf = (row: { screenshot: Uint8Array; screenshotType: string }) => ({
  dataUrl: `data:${row.screenshotType};base64,${Buffer.from(row.screenshot).toString("base64")}`,
});

export const ownScreenshot = async (userId: string, id: string) => {
  const row = await prisma.paymentSubmission.findFirst({ where: { id, userId }, select: { screenshot: true, screenshotType: true } });
  if (!row) throw new AppError("Payment not found", 404, "PAYMENT_NOT_FOUND");
  return screenshotOf(row);
};

// ─── Staff ────────────────────────────────────────────────────

export const listPayments = async (opts: { status?: string; q?: string; paging: Paging }) => {
  const where: Prisma.PaymentSubmissionWhereInput = {};
  if (opts.status) where.status = opts.status;
  if (opts.q) {
    where.OR = [
      { txId: { contains: opts.q.toLowerCase() } },
      { invoice: { number: { contains: opts.q, mode: "insensitive" } } },
      { user: { email: { contains: opts.q, mode: "insensitive" } } },
    ];
  }
  const [rows, total] = await Promise.all([prisma.paymentSubmission.findMany({
    where,
    select: {
      ...paymentSelect,
      amountReceived: true,
      reviewNote: true,
      reviewedBy: true,
      user: { select: { id: true, email: true } },
      invoice: {
        select: { id: true, number: true, userId: true, planId: true, interval: true, kind: true, description: true, total: true, currency: true, status: true },
      },
    },
    // waiting ones oldest first (first come, first served); the rest newest first
    orderBy: opts.status === "pending" ? [{ createdAt: "asc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "desc" }],
    ...pageArgs(opts.paging),
  }), prisma.paymentSubmission.count({ where })]);
  const items = await Promise.all(
    rows.map(async (r) => ({
      ...r,
      networkLabel: networkLabel(r.network),
      explorerUrl: explorerUrl(r.network, r.txId),
      // the end date staff see first in the approve dialog
      suggestedPeriodEnd: r.status === "pending" && r.invoice.status === "open" && r.invoice.userId ? (await periodFor(prisma, { ...r.invoice, userId: r.invoice.userId })).end : null,
    })),
  );
  return paged(items, total, opts.paging);
};

export const paymentScreenshot = async (id: string) => {
  const row = await prisma.paymentSubmission.findUnique({ where: { id }, select: { screenshot: true, screenshotType: true } });
  if (!row) throw new AppError("Payment not found", 404, "PAYMENT_NOT_FOUND");
  return screenshotOf(row);
};

/** Claim a waiting payment for review — the second of two staff clicking at once gets an error */
const claim = async (tx: Prisma.TransactionClient, id: string, data: Prisma.PaymentSubmissionUpdateManyMutationInput) => {
  const { count } = await tx.paymentSubmission.updateMany({ where: { id, status: "pending" }, data });
  if (!count) {
    const exists = await tx.paymentSubmission.findUnique({ where: { id }, select: { status: true } });
    if (!exists) throw new AppError("Payment not found", 404, "PAYMENT_NOT_FOUND");
    throw new AppError(`This payment was already ${exists.status}.`, 409, "PAYMENT_REVIEWED");
  }
  return tx.paymentSubmission.findUniqueOrThrow({
    where: { id },
    select: { id: true, invoiceId: true, txId: true, coin: true, network: true, user: { select: { email: true } } },
  });
};

export type ApproveInput = { amountReceived: number; periodEnd?: Date; note: string };

export const approvePayment = async (id: string, input: ApproveInput, staffEmail: string) => {
  const { payment, result } = await prisma.$transaction(async (tx) => {
    const payment = await claim(tx, id, {
      status: "approved",
      amountReceived: input.amountReceived,
      reviewNote: input.note,
      reviewedBy: staffEmail,
      reviewedAt: new Date(),
    });
    const result = await payInvoiceTx(tx, payment.invoiceId, payment.txId, `crypto:${payment.coin}/${payment.network}`, {
      periodEnd: input.periodEnd,
      amountPaid: input.amountReceived,
    });
    return { payment, result };
  });
  emitInvoicePaid(result);
  const plan = await prisma.plan.findUnique({ where: { id: result.invoice.planId }, select: { name: true } });
  notify(
    payment.user.email,
    `Payment received — DiceLogin ${plan?.name ?? ""}`.trim(),
    "Your payment is confirmed",
    `Thank you! Your ${plan?.name ?? "new"} plan is active until ${result.subscription.currentPeriodEnd.toUTCString().slice(0, 16)}.`,
    [`Invoice: ${result.invoice.number}`, `Paid: ${money(input.amountReceived, result.invoice.currency)} in ${payment.coin}`, `TxID: ${payment.txId}`],
    { path: `/account/billing/invoices/${result.invoice.id}`, label: "View the invoice" },
  );
  return { payment, ...result };
};

export const rejectPayment = async (id: string, reason: string, staffEmail: string) => {
  const payment = await prisma.$transaction((tx) =>
    claim(tx, id, { status: "rejected", rejectReason: reason, reviewedBy: staffEmail, reviewedAt: new Date() }),
  );
  const invoice = await prisma.invoice.findUnique({ where: { id: payment.invoiceId }, select: { id: true, number: true } });
  notify(
    payment.user.email,
    "We couldn't confirm your payment",
    "We couldn't confirm your payment",
    `We checked the payment you sent for invoice ${invoice?.number ?? ""} and couldn't confirm it. You can send it again with the right details.`,
    [`Reason: ${reason}`, `TxID: ${payment.txId}`],
    { path: `/account/billing`, label: "Open Plan and billing" },
  );
  return { payment, invoice };
};
