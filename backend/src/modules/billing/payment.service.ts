import { Prisma } from "@prisma/client";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import { sendNoticeEmail } from "../../shared/utils/sendEmail.js";
import { emitInvoicePaid, payInvoiceTx, paymentSelect, periodFor } from "./billing.service.js";
import { getSetting, staffAlertEmail } from "../system/settings.js";
import { COIN_NETWORKS, COINS, explorerUrl, isNetwork, NETWORKS, networkLabel, normalizeTxId, readScreenshot, validAddress, type NetworkId } from "./paymentNetworks.js";
import { pageArgs, paged, type Paging } from "../../shared/utils/paging.js";
import { cloudImages, deleteImage, fetchPrivateImage, uploadImage } from "../../shared/storage/cloudinary.js";

// Crypto payments, checked by hand: the customer pays to one of our wallets and sends the transaction
// ID + a screenshot; staff look it up on the explorer and approve (the plan starts) or reject it.

/** Sends allowed per invoice (rejected ones count too) — more goes through support */
const MAX_TRIES = 5;

const money = (cents: number, currency: string) => `${(cents / 100).toFixed(2)} ${currency}`;

const notify = (to: string, subject: string, title: string, body: string, lines: string[], link: { path: string; label: string }) =>
  void sendNoticeEmail(to, subject, title, body, lines, link).catch((err) => console.error("billing email failed:", (err as Error).message));

// ─── Payment methods (staff) ──────────────────────────────────

/** `qrImage`: a data: URL to set the wallet's own QR code, null to go back to one made from the address */
export type MethodInput = { coin: string; network: string; address: string; note: string; active: boolean; sortOrder: number; qrImage?: string | null };

const checkMethod = (coin: string, network: string, address: string) => {
  if (!isNetwork(network)) throw new AppError(`Network must be one of ${Object.keys(NETWORKS).join(", ")}.`, 400, "INVALID_NETWORK");
  const networks = COIN_NETWORKS[coin];
  if (!networks) throw new AppError(`Coin must be one of ${COINS.join(", ")}.`, 400, "INVALID_COIN");
  if (!networks.includes(network)) throw new AppError(`${coin} can't be sent on ${NETWORKS[network].label}.`, 400, "INVALID_NETWORK");
  if (!validAddress(network, address)) throw new AppError(`That doesn't look like a ${NETWORKS[network].label} address.`, 400, "INVALID_ADDRESS");
};

/**
 * The stored form of an uploaded QR code, checked by its bytes like payment screenshots: on Cloudinary when
 * it's set up (a public picture), else in the database
 */
const qrData = async (qrImage: string | null | undefined) => {
  if (qrImage === undefined) return {};
  if (qrImage === null) return { qrImage: null, qrImageType: null, qrUrl: null, qrPublicId: null };
  const img = readScreenshot(qrImage);
  if (!img) throw new AppError("The QR code must be a PNG, JPG or WebP image, up to 3 MB.", 400, "INVALID_QR");
  if (cloudImages()) {
    const up = await uploadImage(img.bytes, img.type, "payment-qr", "public");
    return { qrImage: null, qrImageType: img.type, qrUrl: up.url, qrPublicId: up.publicId };
  }
  return { qrImage: new Uint8Array(img.bytes), qrImageType: img.type, qrUrl: null, qrPublicId: null };
};

/** a method as staff and customers see it: the QR code as a link or data: URL (or null), never the raw bytes */
export const methodView = <T extends { network: string; qrImage?: Uint8Array | null; qrImageType?: string | null; qrUrl?: string | null; qrPublicId?: string | null }>(
  m: T,
) => {
  const { qrImage, qrImageType, qrUrl, qrPublicId: _id, ...rest } = m;
  return {
    ...rest,
    networkLabel: networkLabel(m.network),
    qrImage: qrUrl ?? (qrImage && qrImageType ? `data:${qrImageType};base64,${Buffer.from(qrImage).toString("base64")}` : null),
  };
};

export const listMethods = async () =>
  (await prisma.paymentMethod.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] })).map(methodView);

export const createMethod = async ({ qrImage, ...input }: MethodInput) => {
  checkMethod(input.coin, input.network, input.address);
  return methodView(await prisma.paymentMethod.create({ data: { ...input, ...(await qrData(qrImage)) } }));
};

export const updateMethod = async (id: string, { qrImage, ...input }: Partial<MethodInput>) => {
  const current = await prisma.paymentMethod.findUnique({ where: { id } });
  if (!current) throw new AppError("Payment method not found", 404, "METHOD_NOT_FOUND");
  // the coin, network and address must still go together (old methods are checked only when one changes)
  if (input.coin !== undefined || input.network !== undefined || input.address !== undefined) {
    checkMethod(input.coin ?? current.coin, input.network ?? current.network, input.address ?? current.address);
  }
  const updated = await prisma.paymentMethod.update({ where: { id }, data: { ...input, ...(await qrData(qrImage)) } });
  // a replaced or removed QR code leaves Cloudinary too
  if (qrImage !== undefined && current.qrPublicId !== updated.qrPublicId) await deleteImage(current.qrPublicId, "public");
  return methodView(updated);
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
  await deleteImage(current.qrPublicId, "public");
  return { method: current, removed: true };
};

// ─── Customer ─────────────────────────────────────────────────

export type SubmitInput = { methodId: string; txId: string; screenshot: string };

export const submitPayment = async (userId: string, invoiceId: string, input: SubmitInput) => {
  const invoice = await prisma.invoice.findFirst({ where: { id: invoiceId, userId }, include: { user: { select: { email: true } } } });
  if (!invoice) throw new AppError("Invoice not found", 404, "INVOICE_NOT_FOUND");
  if (invoice.status !== "open") throw new AppError("This invoice doesn't need a payment any more.", 400, "INVOICE_NOT_OPEN");
  if (!(await getSetting("manualPayments")).enabled) {
    throw new AppError("Sending a payment by hand is turned off. Pay on the payment page instead.", 400, "MANUAL_PAYMENTS_OFF");
  }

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
  // on Cloudinary (private) when it's set up; removed again if the payment is refused below
  const cloud = cloudImages() ? await uploadImage(shot.bytes, shot.type, "payment-screenshots", "private") : null;

  const payment = await prisma.$transaction(async (tx) => {
    // one send at a time per invoice and per transaction ID
    await tx.$executeRaw`SELECT 1 FROM "Invoice" WHERE "id" = ${invoiceId} FOR UPDATE`;
    // it may have been cancelled (a new invoice made) while the screenshot was uploading
    if ((await tx.invoice.findUnique({ where: { id: invoiceId }, select: { status: true } }))?.status !== "open") {
      throw new AppError("This invoice doesn't need a payment any more.", 400, "INVOICE_NOT_OPEN");
    }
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
        screenshot: cloud ? null : new Uint8Array(shot.bytes),
        screenshotType: shot.type,
        screenshotPublicId: cloud?.publicId ?? null,
      },
      select: paymentSelect,
    });
  }).catch(async (err) => {
    await deleteImage(cloud?.publicId, "private");
    throw err;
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

const screenshotSelect = { screenshot: true, screenshotType: true, screenshotPublicId: true } as const;

/** The screenshot as a data: URL — from the database, or fetched from Cloudinary by this server */
const screenshotOf = async (row: { screenshot: Uint8Array | null; screenshotType: string; screenshotPublicId: string | null }) => ({
  dataUrl: `data:${row.screenshotType};base64,${(row.screenshot
    ? Buffer.from(row.screenshot)
    : row.screenshotPublicId && cloudImages()
      ? await fetchPrivateImage(row.screenshotPublicId, row.screenshotType).catch(() => {
          throw new AppError("The screenshot couldn't be loaded right now. Try again in a minute.", 502, "SCREENSHOT_UNAVAILABLE");
        })
      : Buffer.alloc(0)
  ).toString("base64")}`,
});

export const ownScreenshot = async (userId: string, id: string) => {
  const row = await prisma.paymentSubmission.findFirst({ where: { id, userId }, select: screenshotSelect });
  if (!row) throw new AppError("Payment not found", 404, "PAYMENT_NOT_FOUND");
  return screenshotOf(row);
};

// ─── Staff ────────────────────────────────────────────────────

/** The payments list's filters (the CSV export uses the same) */
export const paymentsWhere = (opts: { status?: string; q?: string }) => {
  const where: Prisma.PaymentSubmissionWhereInput = {};
  if (opts.status) where.status = opts.status;
  if (opts.q) {
    where.OR = [
      { txId: { contains: opts.q.toLowerCase() } },
      { invoice: { number: { contains: opts.q, mode: "insensitive" } } },
      { user: { email: { contains: opts.q, mode: "insensitive" } } },
    ];
  }
  return where;
};

export const listPayments = async (opts: { status?: string; q?: string; paging: Paging }) => {
  const where = paymentsWhere(opts);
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
  const row = await prisma.paymentSubmission.findUnique({ where: { id }, select: screenshotSelect });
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
