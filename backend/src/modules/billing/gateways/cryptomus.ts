import crypto from "crypto";
import { GatewayError, gatewayHttp, type Credentials, type GatewayDriver, type GatewayStatus, type PaymentState } from "./types.js";

// Cryptomus (https://doc.cryptomus.com): the customer pays in crypto on Cryptomus's own page.
// Every request carries the merchant UUID and a signature: md5(base64(JSON body) + payment API key).
// A webhook is signed the same way (without its "sign" field, slashes written as "\/" like PHP does).

// CRYPTOMUS_API_URL points at a stand-in Cryptomus for trying the whole flow locally; never used in production
const api = () => (process.env.NODE_ENV !== "production" && process.env.CRYPTOMUS_API_URL) || "https://api.cryptomus.com/v1";

/** md5(base64(json) + key); `json` must be the exact text that is sent */
export const cryptomusSign = (json: string, apiKey: string) =>
  crypto
    .createHash("md5")
    .update(Buffer.from(json, "utf8").toString("base64") + apiKey)
    .digest("hex");

/** the webhook's own signature: its body without "sign", as PHP's json_encode writes it */
export const cryptomusWebhookSign = (body: Record<string, unknown>, apiKey: string) => {
  const { sign: _sign, ...rest } = body;
  return cryptomusSign(JSON.stringify(rest).replace(/\//g, "\\/"), apiKey);
};

const STATUS: Record<string, GatewayStatus> = {
  paid: "paid",
  paid_over: "paid",
  wrong_amount: "wrong_amount",
  cancel: "expired",
  fail: "failed",
  system_fail: "failed",
};
export const cryptomusStatus = (s: string): GatewayStatus => STATUS[s] ?? "pending";

const cents = (v: unknown) => {
  const n = typeof v === "number" ? v : Number.parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? Math.round(n * 100) : null;
};

type Answer = { state?: number; result?: Record<string, unknown>; message?: string; errors?: Record<string, string[]> };

const call = async (creds: Credentials, path: string, body: Record<string, unknown>) => {
  const json = JSON.stringify(body);
  let res: Response;
  try {
    res = await gatewayHttp.fetch(`${api()}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", merchant: creds.merchantId, sign: cryptomusSign(json, creds.paymentKey) },
      body: json,
      signal: AbortSignal.timeout(20_000),
    });
  } catch (err) {
    throw new GatewayError(`Couldn't reach Cryptomus (${(err as Error).message}).`);
  }
  const data = (await res.json().catch(() => ({}))) as Answer;
  if (res.status === 401 || res.status === 403) throw new GatewayError("Cryptomus refused the merchant ID or payment API key.", true);
  if (!res.ok || data.state !== 0 || !data.result) {
    const detail = data.errors ? Object.values(data.errors).flat().join(" ") : data.message;
    throw new GatewayError(`Cryptomus said no (${res.status}${detail ? `: ${detail}` : ""}).`);
  }
  return data.result;
};

const stateOf = (r: Record<string, unknown>): PaymentState => {
  const providerStatus = String(r.payment_status ?? r.status ?? "");
  const coin = r.payer_currency ? `${r.payment_amount ?? ""} ${r.payer_currency}${r.network ? ` (${String(r.network).toUpperCase()})` : ""}`.trim() : "";
  return {
    status: cryptomusStatus(providerStatus),
    providerStatus,
    amountPaid: cents(r.payment_amount_usd ?? r.merchant_amount),
    paidWith: coin,
    txId: typeof r.txid === "string" && r.txid ? r.txid : null,
  };
};

export const cryptomus: GatewayDriver = {
  id: "cryptomus",
  name: "Cryptomus",
  description: "Pay in crypto (USDT, BTC, LTC and more) on Cryptomus's secure page.",
  setupHelp: "Cryptomus → switch to your Business account → Merchants → your merchant → Settings → API integration.",
  fields: [
    { key: "merchantId", label: "Merchant ID", secret: false, help: "The merchant's UUID" },
    { key: "paymentKey", label: "Payment API key", secret: true, help: "Not the Payout API key" },
  ],

  async start(creds, args) {
    const r = await call(creds, "/payment", {
      amount: (args.amount / 100).toFixed(2),
      currency: args.currency,
      order_id: args.orderId,
      url_callback: args.callbackUrl,
      url_return: args.returnUrl,
      url_success: args.successUrl,
      lifetime: args.lifetime,
    });
    const url = String(r.url ?? "");
    if (!r.uuid || !url.startsWith("https://")) throw new GatewayError("Cryptomus didn't send a payment page.");
    const expired = Number(r.expired_at);
    return { providerRef: String(r.uuid), url, expiresAt: Number.isFinite(expired) && expired > 0 ? new Date(expired * 1000) : null };
  },

  verifyWebhook(creds, body) {
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new GatewayError("Not a Cryptomus webhook.");
    const b = body as Record<string, unknown>;
    const given = typeof b.sign === "string" ? b.sign : "";
    const want = cryptomusWebhookSign(b, creds.paymentKey);
    if (given.length !== want.length || !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(want))) {
      throw new GatewayError("The webhook's signature doesn't match.", true);
    }
    if (typeof b.uuid !== "string" || typeof b.order_id !== "string") throw new GatewayError("The webhook has no payment in it.");
    return { providerRef: b.uuid, orderId: b.order_id };
  },

  async fetchState(creds, ref) {
    return stateOf(await call(creds, "/payment/info", { uuid: ref.providerRef }));
  },

  async test(creds) {
    // a list every merchant can read: it only works with the right merchant ID and key
    await call(creds, "/payment/services", {});
  },
};
