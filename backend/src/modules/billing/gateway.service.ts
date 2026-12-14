import { Prisma } from "@prisma/client";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import { decryptSecret, encryptSecret } from "../../shared/utils/secretBox.js";
import { sendNoticeEmail } from "../../shared/utils/sendEmail.js";
import { siteUrl } from "../../shared/utils/siteUrl.js";
import { pageArgs, paged, type Paging } from "../../shared/utils/paging.js";
import { staffAlertEmail } from "../system/settings.js";
import { emitInvoicePaid, payInvoiceTx } from "./billing.service.js";
import { DRIVERS, driverOf, GatewayError, type Credentials, type GatewayDriver, type PaymentState } from "./gateways/index.js";

// Payment gateways (Cryptomus, …): staff set each one's credentials in Admin → Billing → Payment gateways;
// customers pay an invoice on the gateway's own page; its webhook (checked, then confirmed by asking the
// gateway) marks the invoice paid. The crypto sent by hand (payment.service.ts) stays as another way to pay.

/** how long a gateway's payment page stays open */
const LIFETIME_S = 2 * 60 * 60;
/** tries per invoice (each opens a new payment page) */
const MAX_TRIES = 20;
/** a customer's "is it paid yet?" asks the gateway at most this often */
const RECHECK_MS = 15_000;

const publicApiBase = () => (process.env.PUBLIC_API_URL || `http://localhost:${process.env.PORT || 5000}/api`).replace(/\/$/, "");
export const webhookUrl = (provider: string) => `${publicApiBase()}/public/payments/${provider}/webhook`;

const must = (id: string) => {
  const d = driverOf(id);
  if (!d) throw new AppError("There's no payment gateway by that name.", 404, "GATEWAY_NOT_FOUND");
  return d;
};

const readCreds = (stored: string): Credentials => {
  if (!stored) return {};
  try {
    return JSON.parse(decryptSecret(stored) ?? "{}") as Credentials;
  } catch {
    // the key changed: the credentials have to be entered again
    return {};
  }
};

const complete = (d: GatewayDriver, c: Credentials) => d.fields.every((f) => !!c[f.key]);

/** What staff see of each field: plain ones in full, secrets as their last 4 characters */
const hintsOf = (d: GatewayDriver, c: Credentials) =>
  Object.fromEntries(d.fields.filter((f) => c[f.key]).map((f) => [f.key, f.secret ? `••••${c[f.key].slice(-4)}` : c[f.key]]));

/** Credentials of a gateway, or null. `evenIfOff`: webhooks for payments started before it was turned off still count. */
const credsOf = async (provider: string, evenIfOff = false) => {
  const row = await prisma.paymentGateway.findUnique({ where: { provider } });
  if (!row || (!row.enabled && !evenIfOff)) return null;
  const d = must(provider);
  const c = readCreds(row.credentials);
  return complete(d, c) ? c : null;
};

const asAppError = (d: GatewayDriver, err: unknown, doing: string) => {
  if (err instanceof AppError) return err;
  const message = err instanceof GatewayError ? err.message : (err as Error).message;
  console.error(`[gateway] ${d.id} ${doing}: ${message}`);
  return err instanceof GatewayError && err.auth
    ? new AppError(`${d.name} refused the credentials. ${message}`, 400, "GATEWAY_AUTH")
    : new AppError(`${d.name}: ${message}`, 502, "GATEWAY_ERROR");
};

// ─── Staff: the gateways and their credentials ────────────────

export const gatewayList = async () => {
  const rows = await prisma.paymentGateway.findMany();
  return DRIVERS.map((d) => {
    const row = rows.find((r) => r.provider === d.id);
    const values = (row?.hints ?? {}) as Record<string, string>;
    return {
      id: d.id,
      name: d.name,
      description: d.description,
      setupHelp: d.setupHelp,
      fields: d.fields,
      values,
      configured: d.fields.every((f) => !!values[f.key]),
      enabled: !!row?.enabled,
      updatedBy: row?.updatedBy ?? null,
      updatedAt: row?.updatedAt ?? null,
      webhookUrl: webhookUrl(d.id),
    };
  });
};

/** Blank fields keep what's saved; only the fields the driver knows are kept */
const merged = (d: GatewayDriver, saved: Credentials, input: Record<string, string> = {}) =>
  Object.fromEntries(
    d.fields.map((f) => [f.key, (typeof input[f.key] === "string" ? input[f.key].trim() : "") || saved[f.key] || ""]).filter(([, v]) => v),
  ) as Credentials;

export type GatewayInput = { enabled: boolean; credentials?: Record<string, string> };

/** Save a gateway's credentials and turn it on or off; turning it on checks the credentials with the gateway first */
export const saveGateway = async (provider: string, input: GatewayInput, by: string) => {
  const d = must(provider);
  const row = await prisma.paymentGateway.findUnique({ where: { provider } });
  const saved = readCreds(row?.credentials ?? "");
  const creds = merged(d, saved, input.credentials);
  const changed = d.fields.filter((f) => (creds[f.key] ?? "") !== (saved[f.key] ?? "")).map((f) => f.key);
  if (input.enabled) {
    if (!complete(d, creds)) throw new AppError(`Fill in ${d.fields.map((f) => f.label).join(" and ")} before turning ${d.name} on.`, 400, "GATEWAY_INCOMPLETE");
    if (changed.length || !row?.enabled) {
      try {
        await d.test(creds);
      } catch (err) {
        throw asAppError(d, err, "test");
      }
    }
  }
  const data = {
    enabled: input.enabled,
    credentials: Object.keys(creds).length ? (encryptSecret(JSON.stringify(creds)) ?? "") : "",
    hints: hintsOf(d, creds),
    updatedBy: by,
  };
  await prisma.paymentGateway.upsert({ where: { provider }, create: { provider, ...data }, update: data });
  return { name: d.name, from: !!row?.enabled, to: input.enabled, changed };
};

/** Forget a gateway's credentials (it turns off) */
export const removeGateway = async (provider: string) => {
  const d = must(provider);
  await prisma.paymentGateway.deleteMany({ where: { provider } });
  return { name: d.name };
};

/** Do these credentials (blank = the saved ones) work? */
export const testGateway = async (provider: string, input?: Record<string, string>) => {
  const d = must(provider);
  const row = await prisma.paymentGateway.findUnique({ where: { provider } });
  const creds = merged(d, readCreds(row?.credentials ?? ""), input);
  if (!complete(d, creds)) throw new AppError(`Fill in ${d.fields.map((f) => f.label).join(" and ")} first.`, 400, "GATEWAY_INCOMPLETE");
  try {
    await d.test(creds);
  } catch (err) {
    throw asAppError(d, err, "test");
  }
  return { name: d.name };
};

// ─── Customers: paying an invoice on a gateway ────────────────

/** The gateways a customer can pay with now */
export const enabledGateways = async () => {
  const rows = await prisma.paymentGateway.findMany({ where: { enabled: true } });
  return DRIVERS.filter((d) => {
    const row = rows.find((r) => r.provider === d.id);
    return row && d.fields.every((f) => !!(row.hints as Record<string, string>)[f.key]);
  }).map((d) => ({ id: d.id, name: d.name, description: d.description }));
};

const gpSelect = {
  id: true,
  provider: true,
  status: true,
  amount: true,
  currency: true,
  url: true,
  expiresAt: true,
  paidAt: true,
  createdAt: true,
} satisfies Prisma.GatewayPaymentSelect;

/** Open the gateway's payment page for an invoice (an open page for the same amount is used again) */
export const startGatewayPayment = async (userId: string, invoiceId: string, provider: string) => {
  const d = must(provider);
  const creds = await credsOf(provider);
  if (!creds) throw new AppError(`Paying with ${d.name} isn't available right now. Choose another way to pay.`, 400, "GATEWAY_OFF");
  const invoice = await prisma.invoice.findFirst({ where: { id: invoiceId, userId }, select: { id: true, number: true, status: true, total: true, currency: true } });
  if (!invoice) throw new AppError("Invoice not found", 404, "INVOICE_NOT_FOUND");
  if (invoice.status !== "open" || invoice.total <= 0) throw new AppError("This invoice doesn't need a payment any more.", 400, "INVOICE_NOT_OPEN");
  if (await prisma.paymentSubmission.findFirst({ where: { invoiceId, status: "pending" }, select: { id: true } })) {
    throw new AppError("We're already checking a payment you sent for this invoice.", 409, "PAYMENT_PENDING");
  }

  const soon = new Date(Date.now() + 10 * 60 * 1000);
  const open = await prisma.gatewayPayment.findFirst({
    where: { invoiceId, provider, status: "pending", amount: invoice.total, currency: invoice.currency, OR: [{ expiresAt: null }, { expiresAt: { gt: soon } }] },
    orderBy: { createdAt: "desc" },
    select: gpSelect,
  });
  if (open) return open;

  const tries = await prisma.gatewayPayment.count({ where: { invoiceId } });
  if (tries >= MAX_TRIES) throw new AppError("This invoice has had too many payment attempts. Please contact support with your invoice number.", 429, "TOO_MANY_PAYMENTS");
  const orderId = `${invoice.number}-${tries + 1}`;
  let started;
  try {
    started = await d.start(creds, {
      orderId,
      amount: invoice.total,
      currency: invoice.currency,
      callbackUrl: webhookUrl(provider),
      returnUrl: `${siteUrl()}/account/billing`,
      successUrl: `${siteUrl()}/account/billing?paying=${invoice.id}`,
      lifetime: LIFETIME_S,
    });
  } catch (err) {
    const e = asAppError(d, err, "start");
    throw new AppError(`Couldn't open the ${d.name} payment page. Try again in a minute, or pay another way.`, e.statusCode, e.code);
  }
  return prisma.gatewayPayment.create({
    data: { invoiceId, provider, providerRef: started.providerRef, orderId, url: started.url, amount: invoice.total, currency: invoice.currency, expiresAt: started.expiresAt },
    select: gpSelect,
  });
};

/** "Is it paid yet?" after coming back from the gateway: asks the gateway about the invoice's open payments */
export const invoicePaymentStatus = async (userId: string, invoiceId: string) => {
  const invoice = await prisma.invoice.findFirst({ where: { id: invoiceId, userId }, select: { id: true, status: true } });
  if (!invoice) throw new AppError("Invoice not found", 404, "INVOICE_NOT_FOUND");
  if (invoice.status === "open") {
    const stale = new Date(Date.now() - RECHECK_MS);
    const pending = await prisma.gatewayPayment.findMany({ where: { invoiceId, status: "pending", updatedAt: { lt: stale } }, select: { id: true }, take: 3 });
    for (const p of pending) await syncGatewayPayment(p.id).catch((err) => console.error(`[gateway] check ${p.id}: ${(err as Error).message}`));
  }
  const [fresh, latest] = await Promise.all([
    prisma.invoice.findUnique({ where: { id: invoiceId }, select: { status: true } }),
    prisma.gatewayPayment.findFirst({ where: { invoiceId }, orderBy: { createdAt: "desc" }, select: gpSelect }),
  ]);
  return { invoiceStatus: fresh?.status ?? invoice.status, payment: latest };
};

// ─── The gateway tells us (webhook), and we ask it (sync) ─────

/** A webhook: checked with the gateway's signature, then the payment is confirmed by asking the gateway itself */
export const handleGatewayWebhook = async (provider: string, body: unknown) => {
  const d = must(provider);
  const creds = await credsOf(provider, true);
  if (!creds) throw new AppError("This gateway isn't set up.", 404, "GATEWAY_OFF");
  let ref;
  try {
    ref = d.verifyWebhook(creds, body);
  } catch (err) {
    console.warn(`[gateway] ${provider} webhook refused: ${(err as Error).message}`);
    throw new AppError("Bad signature", 401, "BAD_SIGNATURE");
  }
  const gp = await prisma.gatewayPayment.findFirst({
    where: { provider, OR: [{ providerRef: ref.providerRef }, { orderId: ref.orderId }] },
    select: { id: true },
  });
  // not one of ours (e.g. the gateway's own test): nothing to do, and no need to send it again
  if (!gp) return { handled: false };
  await syncGatewayPayment(gp.id);
  return { handled: true };
};

const money = (cents: number, currency: string) => `${(cents / 100).toFixed(2)} ${currency}`;

/** Ask the gateway how a payment stands and act on it (the invoice is paid once, however often this runs) */
export const syncGatewayPayment = async (id: string) => {
  const gp = await prisma.gatewayPayment.findUnique({ where: { id } });
  if (!gp) throw new AppError("Payment not found", 404, "PAYMENT_NOT_FOUND");
  if (gp.status === "paid" || gp.status === "review" || gp.status === "closed") return gp.status;
  const d = must(gp.provider);
  const creds = await credsOf(gp.provider, true);
  if (!creds) throw new AppError(`${d.name} isn't set up any more.`, 400, "GATEWAY_OFF");
  let state: PaymentState;
  try {
    state = await d.fetchState(creds, { providerRef: gp.providerRef, orderId: gp.orderId });
  } catch (err) {
    throw asAppError(d, err, "check");
  }
  const seen = { providerStatus: state.providerStatus, amountPaid: state.amountPaid, paidWith: state.paidWith, txId: state.txId };

  if (state.status !== "paid") {
    // only a payment still waiting moves on (a late "pending" never undoes anything)
    await prisma.gatewayPayment.updateMany({
      where: { id, status: { in: ["pending", "wrong_amount"] } },
      data: {
        ...seen,
        status: state.status === "pending" && gp.status === "wrong_amount" ? "wrong_amount" : state.status,
        note: state.status === "wrong_amount" ? `Paid ${state.amountPaid != null ? money(state.amountPaid, "USD") : "less"} of ${money(gp.amount, gp.currency)}: the plan didn't start.` : gp.note,
      },
    });
    if (state.status === "wrong_amount" && gp.status !== "wrong_amount") void alertStaff(gp.id, "too little was paid");
    return state.status;
  }

  const outcome = await prisma.$transaction(async (tx) => {
    // the first to get here pays the invoice; a webhook sent twice finds it done
    const { count } = await tx.gatewayPayment.updateMany({
      where: { id, status: { notIn: ["paid", "review", "closed"] } },
      data: { ...seen, status: "paid", paidAt: new Date(), note: "" },
    });
    if (!count) return null;
    try {
      return await payInvoiceTx(tx, gp.invoiceId, state.txId ?? gp.providerRef, gp.provider, { amountPaid: gp.amount });
    } catch (err) {
      if (!(err instanceof AppError)) throw err;
      // paid, but the invoice can't take it (it was cancelled, paid another way, …): staff decide
      await tx.gatewayPayment.update({ where: { id }, data: { status: "review", note: `Paid, but not applied: ${err.message}` } });
      return "review" as const;
    }
  });
  if (outcome === "review") {
    void alertStaff(gp.id, "money came for an invoice that couldn't take it");
    return "review";
  }
  if (outcome) {
    emitInvoicePaid(outcome);
    const user = outcome.invoice.userId ? await prisma.user.findUnique({ where: { id: outcome.invoice.userId }, select: { email: true } }) : null;
    if (user) {
      void sendNoticeEmail(
        user.email,
        "Payment received — DiceLogin",
        "Your payment is confirmed",
        `Thank you! Your plan is active until ${outcome.subscription.currentPeriodEnd.toUTCString().slice(0, 16)}.`,
        [`Invoice: ${outcome.invoice.number}`, `Paid: ${money(gp.amount, gp.currency)} with ${d.name}${state.paidWith ? ` (${state.paidWith})` : ""}`],
        { path: `/account/billing/invoices/${outcome.invoice.id}`, label: "View the invoice" },
      ).catch((err) => console.error("billing email failed:", (err as Error).message));
    }
  }
  return "paid";
};

const alertStaff = async (id: string, why: string) => {
  try {
    const to = await staffAlertEmail();
    if (!to) return;
    const gp = await prisma.gatewayPayment.findUnique({ where: { id }, select: { provider: true, amount: true, currency: true, note: true, invoice: { select: { number: true, customerEmail: true } } } });
    if (!gp) return;
    await sendNoticeEmail(
      to,
      `Payment needs a look — ${gp.invoice.number}`,
      "A gateway payment needs a look",
      `${driverOf(gp.provider)?.name ?? gp.provider}: ${why}.`,
      [`Invoice: ${gp.invoice.number}`, `Customer: ${gp.invoice.customerEmail}`, `Invoice amount: ${money(gp.amount, gp.currency)}`, ...(gp.note ? [gp.note] : [])],
      { path: "/admin/billing?tab=online", label: "Open Billing" },
    );
  } catch (err) {
    console.error("gateway alert email failed:", (err as Error).message);
  }
};

// ─── Staff: the gateway payments ──────────────────────────────

export const GATEWAY_STATUSES = ["pending", "paid", "review", "wrong_amount", "expired", "failed", "closed"] as const;

export const listGatewayPayments = async (opts: { status?: string; q?: string; paging: Paging }) => {
  const where: Prisma.GatewayPaymentWhereInput = {};
  if (opts.status === "attention") where.status = { in: ["review", "wrong_amount"] };
  else if (opts.status && (GATEWAY_STATUSES as readonly string[]).includes(opts.status)) where.status = opts.status;
  if (opts.q) {
    where.OR = [
      { invoice: { number: { contains: opts.q, mode: "insensitive" } } },
      { invoice: { customerEmail: { contains: opts.q, mode: "insensitive" } } },
      { txId: { contains: opts.q, mode: "insensitive" } },
    ];
  }
  const [items, total] = await Promise.all([
    prisma.gatewayPayment.findMany({
      where,
      select: {
        ...gpSelect,
        providerRef: true,
        providerStatus: true,
        amountPaid: true,
        paidWith: true,
        txId: true,
        note: true,
        updatedAt: true,
        invoice: { select: { id: true, number: true, status: true, customerEmail: true, userId: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...pageArgs(opts.paging),
    }),
    prisma.gatewayPayment.count({ where }),
  ]);
  return paged(
    items.map((i) => ({ ...i, gateway: driverOf(i.provider)?.name ?? i.provider })),
    total,
    opts.paging,
  );
};

/** Staff looked at a payment that needed a look (refunded it on the gateway, applied it by hand, …) */
export const closeGatewayPayment = async (id: string, note: string) => {
  const gp = await prisma.gatewayPayment.findUnique({ where: { id }, select: { status: true, invoice: { select: { number: true, userId: true } } } });
  if (!gp) throw new AppError("Payment not found", 404, "PAYMENT_NOT_FOUND");
  if (gp.status !== "review" && gp.status !== "wrong_amount") throw new AppError("Only a payment that needs a look can be closed.", 400, "NOT_IN_REVIEW");
  await prisma.gatewayPayment.update({ where: { id }, data: { status: "closed", note: `Closed by staff: ${note}` } });
  return gp.invoice;
};
