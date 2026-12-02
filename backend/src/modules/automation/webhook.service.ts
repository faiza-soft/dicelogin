import crypto from "crypto";
import dns from "dns/promises";
import net from "net";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import { decryptSecret, encryptSecret } from "../../shared/utils/secretBox.js";

// Webhooks — DiceLogin POSTs JSON to the customer's URL when something happens in their workspace.
// Signed: X-DiceLogin-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<body>" with the webhook secret>.
// Delivery runs in this process: up to 3 attempts (now, +30 s, +5 min). A webhook that fails
// 20 times in a row is switched off. The last 50 deliveries are kept per webhook.

export const EVENTS = [
  "profile.created",
  "profile.deleted",
  "profile.opened",
  "profile.closed",
  "launch.failed",
  "proxy.ip_changed",
  "snapshot.created",
  "invoice.paid",
  "run.finished",
] as const;
export type WebhookEvent = (typeof EVENTS)[number] | "ping";

const RETRY_MS = [30_000, 5 * 60_000];
const TIMEOUT_MS = 10_000;
const KEEP_DELIVERIES = 50;
const DISABLE_AFTER = 20;
const MAX_WEBHOOKS = 10;

// ─── URL safety (no requests into our own network) ───────────

const privateV4 = (ip: string) => {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 10 ||
    a === 127 ||
    a === 0 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    a >= 224
  );
};
const privateV6 = (ip: string) => {
  const v = ip.toLowerCase();
  if (v.startsWith("::ffff:")) return privateV4(v.slice(7));
  return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80");
};
export const isPrivateAddress = (ip: string) => (net.isIPv4(ip) ? privateV4(ip) : net.isIPv6(ip) ? privateV6(ip) : true);

/** https only (http allowed outside production), and the host must not be a private address */
export const assertSafeUrl = async (raw: string) => {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new AppError("Enter a full URL, like https://example.com/hooks/dicelogin.", 400, "INVALID_URL");
  }
  const prod = process.env.NODE_ENV === "production";
  if (url.protocol !== "https:" && !(url.protocol === "http:" && !prod)) {
    throw new AppError("Webhook URLs must start with https://.", 400, "INVALID_URL");
  }
  if (url.username || url.password) throw new AppError("Don't put a username or password in the URL.", 400, "INVALID_URL");
  // tests / local development may send to localhost
  if (process.env.WEBHOOK_ALLOW_PRIVATE === "1") return url;
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addrs = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
  if (!addrs.length) throw new AppError("That address can't be found.", 400, "INVALID_URL");
  if (addrs.some(isPrivateAddress)) throw new AppError("Webhooks can't be sent to private or local addresses.", 400, "INVALID_URL");
  return url;
};

export const sign = (secret: string, timestamp: number, body: string) =>
  crypto.createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");

// ─── CRUD ────────────────────────────────────────────────────

const view = (w: { id: string; url: string; events: string[]; active: boolean; failCount: number; createdBy: string; createdAt: Date }) => ({
  id: w.id,
  url: w.url,
  events: w.events,
  active: w.active,
  failCount: w.failCount,
  createdBy: w.createdBy,
  createdAt: w.createdAt,
});

export const listWebhooks = async (ownerId: string) =>
  (await prisma.webhook.findMany({ where: { ownerId }, orderBy: { createdAt: "asc" } })).map(view);

export const createWebhook = async (ownerId: string, createdBy: string, input: { url: string; events: string[] }) => {
  if ((await prisma.webhook.count({ where: { ownerId } })) >= MAX_WEBHOOKS) {
    throw new AppError(`You can have up to ${MAX_WEBHOOKS} webhooks.`, 400, "TOO_MANY_WEBHOOKS");
  }
  await assertSafeUrl(input.url);
  const secret = "whsec_" + crypto.randomBytes(24).toString("base64url");
  const row = await prisma.webhook.create({
    data: { ownerId, url: input.url, events: [...new Set(input.events)], secret: encryptSecret(secret)!, createdBy },
  });
  return { webhook: view(row), secret };
};

export const updateWebhook = async (ownerId: string, id: string, input: { url?: string; events?: string[]; active?: boolean }) => {
  const row = await prisma.webhook.findFirst({ where: { id, ownerId } });
  if (!row) throw new AppError("Webhook not found", 404, "WEBHOOK_NOT_FOUND");
  if (input.url) await assertSafeUrl(input.url);
  const updated = await prisma.webhook.update({
    where: { id },
    data: {
      ...(input.url ? { url: input.url } : {}),
      ...(input.events ? { events: [...new Set(input.events)] } : {}),
      ...(input.active !== undefined ? { active: input.active, ...(input.active ? { failCount: 0 } : {}) } : {}),
    },
  });
  return view(updated);
};

export const deleteWebhook = async (ownerId: string, id: string) => {
  const { count } = await prisma.webhook.deleteMany({ where: { id, ownerId } });
  if (!count) throw new AppError("Webhook not found", 404, "WEBHOOK_NOT_FOUND");
};

export const listDeliveries = async (ownerId: string, id: string) => {
  const row = await prisma.webhook.findFirst({ where: { id, ownerId }, select: { id: true } });
  if (!row) throw new AppError("Webhook not found", 404, "WEBHOOK_NOT_FOUND");
  return prisma.webhookDelivery.findMany({ where: { webhookId: id }, orderBy: { createdAt: "desc" }, take: KEEP_DELIVERIES });
};

// ─── Delivery ────────────────────────────────────────────────

type Hook = { id: string; url: string; secret: string };

const deliverOnce = async (hook: Hook, event: WebhookEvent, body: string, attempt: number) => {
  const started = Date.now();
  let status = 0;
  let error: string | null = null;
  try {
    // checked again at send time: DNS can change after the webhook was saved
    await assertSafeUrl(hook.url);
    const secret = decryptSecret(hook.secret) ?? "";
    const t = Math.floor(Date.now() / 1000);
    const res = await fetch(hook.url, {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "DiceLogin-Webhooks/1",
        "X-DiceLogin-Event": event,
        "X-DiceLogin-Signature": `t=${t},v1=${sign(secret, t, body)}`,
      },
      body,
    });
    status = res.status;
    if (status < 200 || status >= 300) error = `Answered ${status}`;
    await res.body?.cancel().catch(() => undefined);
  } catch (err) {
    error = (err as Error).name === "TimeoutError" ? "No answer in 10 seconds" : (err as Error).message.slice(0, 300);
  }
  const ok = !error;
  await prisma.webhookDelivery.create({
    data: { webhookId: hook.id, event, status, ok, error, attempt, durationMs: Date.now() - started },
  });
  // keep the last 50
  const old = await prisma.webhookDelivery.findMany({
    where: { webhookId: hook.id },
    orderBy: { createdAt: "desc" },
    skip: KEEP_DELIVERIES,
    select: { id: true },
  });
  if (old.length) await prisma.webhookDelivery.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
  return ok;
};

const deliver = async (hook: Hook, event: WebhookEvent, body: string, attempt = 1): Promise<boolean> => {
  const ok = await deliverOnce(hook, event, body, attempt);
  if (ok) {
    await prisma.webhook.update({ where: { id: hook.id }, data: { failCount: 0 } }).catch(() => undefined);
    return true;
  }
  const w = await prisma.webhook
    .update({ where: { id: hook.id }, data: { failCount: { increment: 1 } }, select: { failCount: true, active: true } })
    .catch(() => null);
  if (!w) return false;
  if (w.failCount >= DISABLE_AFTER) {
    await prisma.webhook.update({ where: { id: hook.id }, data: { active: false } }).catch(() => undefined);
    return false;
  }
  const wait = RETRY_MS[attempt - 1];
  if (wait !== undefined && w.active && event !== "ping") {
    setTimeout(() => void deliver(hook, event, body, attempt + 1).catch(() => undefined), wait).unref?.();
  }
  return false;
};

const payload = (event: WebhookEvent, ownerId: string, data: Record<string, unknown>) =>
  JSON.stringify({ id: `evt_${crypto.randomBytes(12).toString("hex")}`, event, createdAt: new Date().toISOString(), workspaceId: ownerId, data });

/** Something happened — tell every active webhook that wants it. Never throws, never blocks the request. */
export const emitEvent = (ownerId: string, event: WebhookEvent, data: Record<string, unknown>) => {
  void (async () => {
    const hooks = await prisma.webhook.findMany({ where: { ownerId, active: true, events: { has: event } }, select: { id: true, url: true, secret: true } });
    if (!hooks.length) return;
    const body = payload(event, ownerId, data);
    await Promise.all(hooks.map((h) => deliver(h, event, body).catch(() => false)));
  })().catch((err) => console.error("webhook failed:", (err as Error).message));
};

/** "Send test" — one ping, answered right away */
export const pingWebhook = async (ownerId: string, id: string) => {
  const hook = await prisma.webhook.findFirst({ where: { id, ownerId }, select: { id: true, url: true, secret: true } });
  if (!hook) throw new AppError("Webhook not found", 404, "WEBHOOK_NOT_FOUND");
  const ok = await deliver(hook, "ping", payload("ping", ownerId, { message: "Hello from DiceLogin" }));
  const last = await prisma.webhookDelivery.findFirst({ where: { webhookId: id }, orderBy: { createdAt: "desc" } });
  return { ok, delivery: last };
};
