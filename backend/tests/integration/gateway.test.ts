import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// no real email in tests
vi.mock("../../src/shared/utils/sendEmail.js", async (orig) => ({
  ...(await orig<object>()),
  sendEmail: async () => undefined,
  sendSecurityEmail: async () => undefined,
  sendNoticeEmail: async () => undefined,
}));

import { app, as, createUser, hasTestDb, login, prisma, request, resetDb, setLaunchPromo, type Session } from "./helpers.js";
import { encryptSecret } from "../../src/shared/utils/secretBox.js";
import { currentStep, generateTotpSecret, totpAt } from "../../src/shared/utils/totp.js";
import { clearSettingsCache } from "../../src/modules/system/settings.js";
import { gatewayHttp } from "../../src/modules/billing/gateways/types.js";
import { cryptomus, cryptomusSign, cryptomusWebhookSign } from "../../src/modules/billing/gateways/cryptomus.js";

const MID = "8b03432e-385b-4670-8d06-064591096795";
const KEY = "test-payment-key-0123456789abcdefWXYZ";

/** A pretend Cryptomus: checks the merchant and signature like the real one, keeps the payments it made */
const fake = {
  payments: new Map<string, { order_id: string; amount: string; status: string; usd?: string }>(),
  calls: [] as string[],
  n: 0,
};
const realFetch = gatewayHttp.fetch;
const fakeFetch = async (url: string, init?: RequestInit) => {
  const path = url.replace("https://api.cryptomus.com/v1", "");
  fake.calls.push(path);
  const body = String(init?.body ?? "");
  const h = init?.headers as Record<string, string>;
  const json = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
  if (h.merchant !== MID || h.sign !== cryptomusSign(body, KEY)) return json(401, { state: 1, message: "Invalid Sign" });
  const b = JSON.parse(body) as Record<string, string>;
  if (path === "/payment/services") return json(200, { state: 0, result: [{ network: "tron", currency: "USDT" }] });
  if (path === "/payment") {
    const uuid = `uuid-${++fake.n}`;
    fake.payments.set(uuid, { order_id: b.order_id, amount: b.amount, status: "check" });
    return json(200, { state: 0, result: { uuid, order_id: b.order_id, amount: b.amount, url: `https://pay.cryptomus.com/pay/${uuid}`, expired_at: Math.floor(Date.now() / 1000) + 7200 } });
  }
  if (path === "/payment/info") {
    const p = fake.payments.get(b.uuid);
    if (!p) return json(404, { state: 1, message: "Not found" });
    return json(200, { state: 0, result: { uuid: b.uuid, order_id: p.order_id, amount: p.amount, payment_status: p.status, payment_amount: p.usd ?? p.amount, payment_amount_usd: p.usd ?? p.amount, payer_currency: "USDT", network: "tron", txid: `tx-${b.uuid}` } });
  }
  return json(404, { state: 1, message: "Unknown" });
};

/** what Cryptomus posts to our webhook (a URL in it, to check the "\/" rule) */
const webhook = (uuid: string, status: string, key = KEY) => {
  const p = fake.payments.get(uuid)!;
  const body: Record<string, unknown> = { type: "payment", uuid, order_id: p?.order_id ?? "x", amount: p?.amount ?? "1.00", status, is_final: true, url: "https://pay.cryptomus.com/pay/x" };
  body.sign = cryptomusWebhookSign(body, key);
  return request(app).post("/api/public/payments/cryptomus/webhook").send(body);
};

const staff = async (email: string, role: "SUPER_ADMIN" | "FINANCE"): Promise<Session> => {
  await createUser(email);
  const secret = generateTotpSecret();
  await prisma.user.update({ where: { email }, data: { role, twoFactorSecret: encryptSecret(secret), twoFactorEnabledAt: new Date() } });
  const first = await request(app).post("/api/auth/login").set("X-DiceLogin-Client", "desktop").send({ email, password: "Passw0rd!" });
  const done = await request(app).post("/api/auth/login/2fa").set("X-DiceLogin-Client", "desktop").send({ ticket: first.body.ticket, code: totpAt(secret, currentStep()) });
  return { accessToken: done.body.accessToken, refreshToken: done.body.refreshToken, email };
};

describe("Cryptomus signatures", () => {
  it("signs md5(base64(json) + key) and checks a webhook written the PHP way", () => {
    expect(cryptomusSign('{"a":1}', "k")).toMatch(/^[0-9a-f]{32}$/);
    const body: Record<string, unknown> = { uuid: "u1", order_id: "o1", status: "paid", url: "https://a/b" };
    // exactly what PHP's json_encode writes: slashes as \/
    body.sign = cryptomusSign('{"uuid":"u1","order_id":"o1","status":"paid","url":"https:\\/\\/a\\/b"}', KEY);
    expect(cryptomus.verifyWebhook({ merchantId: MID, paymentKey: KEY }, body)).toEqual({ providerRef: "u1", orderId: "o1" });
    expect(() => cryptomus.verifyWebhook({ merchantId: MID, paymentKey: KEY }, { ...body, status: "paid_over" })).toThrow(/signature/);
    expect(() => cryptomus.verifyWebhook({ merchantId: MID, paymentKey: "other" }, body)).toThrow(/signature/);
  });
});

describe.skipIf(!hasTestDb)("payment gateways (Cryptomus)", () => {
  let root: Session;
  let finance: Session;
  let dan: Session;
  let invoiceId = "";
  let uuid = "";

  beforeAll(async () => {
    gatewayHttp.fetch = fakeFetch as typeof gatewayHttp.fetch;
    await resetDb();
    await setLaunchPromo(false);
    clearSettingsCache();
    root = await staff("root@test.dev", "SUPER_ADMIN");
    finance = await staff("money@test.dev", "FINANCE");
    await createUser("dan@test.dev");
    dan = await login("dan@test.dev");
  });
  afterAll(() => {
    gatewayHttp.fetch = realFetch;
  });

  it("staff set the credentials; only a super admin can, a wrong key is refused, the key never comes back", async () => {
    const list = await as(finance).get("/api/admin/billing/gateways");
    expect(list.status).toBe(200);
    expect(list.body.gateways[0]).toMatchObject({ id: "cryptomus", configured: false, enabled: false });
    expect(list.body.gateways[0].webhookUrl).toMatch(/\/public\/payments\/cryptomus\/webhook$/);
    expect((await as(finance).put("/api/admin/billing/gateways/cryptomus", { enabled: true, credentials: { merchantId: MID, paymentKey: KEY } })).status).toBe(403);

    const incomplete = await as(root).put("/api/admin/billing/gateways/cryptomus", { enabled: true, credentials: { merchantId: MID } });
    expect(incomplete.body.error.code).toBe("GATEWAY_INCOMPLETE");
    const wrong = await as(root).put("/api/admin/billing/gateways/cryptomus", { enabled: true, credentials: { merchantId: MID, paymentKey: "wrong-key-1234" } });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error.code).toBe("GATEWAY_AUTH");

    // saved while off (not checked), then tested, then turned on with the saved key (blank keeps it)
    expect((await as(root).put("/api/admin/billing/gateways/cryptomus", { enabled: false, credentials: { merchantId: MID, paymentKey: KEY } })).status).toBe(200);
    expect((await as(root).post("/api/admin/billing/gateways/cryptomus/test", {})).status).toBe(200);
    const on = await as(root).put("/api/admin/billing/gateways/cryptomus", { enabled: true, credentials: { paymentKey: "" } });
    expect(on.status).toBe(200);
    const g = on.body.gateways[0];
    expect(g).toMatchObject({ enabled: true, configured: true, values: { merchantId: MID, paymentKey: "••••WXYZ" } });
    expect(JSON.stringify(on.body)).not.toContain(KEY);

    const stored = await prisma.paymentGateway.findUniqueOrThrow({ where: { provider: "cryptomus" } });
    expect(stored.credentials.startsWith("enc:v1:")).toBe(true);
    const log = await prisma.adminAuditLog.findMany({ where: { action: "gateway.update" } });
    expect(log.length).toBe(2);
    expect(JSON.stringify(log)).not.toContain(KEY);
  });

  it("a customer sees it and opens the payment page; asking again gives the same page", async () => {
    const billing = await as(dan).get("/api/billing");
    expect(billing.body.gateways).toEqual([expect.objectContaining({ id: "cryptomus", name: "Cryptomus" })]);
    const inv = await as(dan).post("/api/billing/checkout", { planId: "business", interval: "month" });
    expect(inv.status).toBe(201);
    invoiceId = inv.body.invoice.id;
    const total = inv.body.invoice.total as number;

    const pay = await as(dan).post(`/api/billing/invoices/${invoiceId}/pay/cryptomus`, {});
    expect(pay.status).toBe(201);
    expect(pay.body.payment.url).toMatch(/^https:\/\/pay\.cryptomus\.com\/pay\//);
    expect(pay.body.payment.amount).toBe(total);
    uuid = pay.body.payment.url.split("/").pop();
    expect(fake.payments.get(uuid)?.amount).toBe((total / 100).toFixed(2));
    const again = await as(dan).post(`/api/billing/invoices/${invoiceId}/pay/cryptomus`, {});
    expect(again.body.payment.id).toBe(pay.body.payment.id);
    expect((await as(dan).post(`/api/billing/invoices/${invoiceId}/pay/nopay`, {})).status).toBe(404);
  });

  it("a webhook with a bad signature is refused; one the gateway doesn't back up changes nothing", async () => {
    expect((await webhook(uuid, "paid", "not-the-key")).status).toBe(401);
    // signed, but Cryptomus itself still says "check": the invoice stays open
    expect((await webhook(uuid, "paid")).status).toBe(200);
    expect((await prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId } })).status).toBe("open");
    expect(fake.calls).toContain("/payment/info");
  });

  it("paid: the invoice is paid and the plan starts, once — even when the webhook comes twice at the same moment", async () => {
    fake.payments.get(uuid)!.status = "paid";
    const [a, b] = await Promise.all([webhook(uuid, "paid"), webhook(uuid, "paid")]);
    expect([a.status, b.status]).toEqual([200, 200]);
    const inv = await prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
    expect(inv).toMatchObject({ status: "paid", provider: "cryptomus", providerRef: `tx-${uuid}` });
    const sub = await prisma.subscription.findUniqueOrThrow({ where: { userId: inv.userId! } });
    expect(sub).toMatchObject({ planId: "business", status: "active" });
    const end = sub.currentPeriodEnd.getTime();
    await webhook(uuid, "paid");
    expect((await prisma.subscription.findUniqueOrThrow({ where: { userId: inv.userId! } })).currentPeriodEnd.getTime()).toBe(end);
    const gp = await prisma.gatewayPayment.findFirstOrThrow({ where: { invoiceId } });
    expect(gp).toMatchObject({ status: "paid", paidWith: expect.stringContaining("USDT") });
    const status = await as(dan).get(`/api/billing/invoices/${invoiceId}/payment-status`);
    expect(status.body).toMatchObject({ invoiceStatus: "paid", payment: { status: "paid" } });
  });

  it("too little paid: the plan doesn't start and staff see it; coming back asks the gateway", async () => {
    const inv = (await as(dan).post("/api/billing/checkout", { planId: "business", interval: "year" })).body.invoice;
    const pay = (await as(dan).post(`/api/billing/invoices/${inv.id}/pay/cryptomus`, {})).body.payment;
    const id = pay.url.split("/").pop();
    Object.assign(fake.payments.get(id)!, { status: "wrong_amount", usd: "5.00" });
    // no webhook: the customer is back and the page asks (the last check is long enough ago)
    await prisma.gatewayPayment.updateMany({ where: { id: pay.id }, data: { updatedAt: new Date(Date.now() - 60_000) } });
    const status = await as(dan).get(`/api/billing/invoices/${inv.id}/payment-status`);
    expect(status.body).toMatchObject({ invoiceStatus: "open", payment: { status: "wrong_amount" } });

    const counts = await as(finance).get("/api/admin/counts");
    expect(counts.body.counts.payments).toBe(1);
    const list = await as(finance).get("/api/admin/billing/gateway-payments?status=attention");
    expect(list.body.items).toHaveLength(1);
    expect(list.body.items[0]).toMatchObject({ status: "wrong_amount", amountPaid: 500, gateway: "Cryptomus" });
    expect(list.body.items[0].note).toMatch(/Paid 5.00 USD of/);

    // the customer sent the rest: Cryptomus now says paid
    fake.payments.get(id)!.status = "paid";
    expect((await as(finance).post(`/api/admin/billing/gateway-payments/${pay.id}/check`, {})).body.status).toBe("paid");
    expect((await prisma.invoice.findUniqueOrThrow({ where: { id: inv.id } })).status).toBe("paid");
  });

  it("money for an invoice that was cancelled meanwhile: kept for staff, who close it", async () => {
    const inv = (await as(dan).post("/api/billing/checkout", { planId: "pro", interval: "month", profiles: 10 })).body.invoice;
    const pay = (await as(dan).post(`/api/billing/invoices/${inv.id}/pay/cryptomus`, {})).body.payment;
    expect((await as(dan).post(`/api/billing/invoices/${inv.id}/cancel`, {})).status).toBe(200);
    fake.payments.get(pay.url.split("/").pop())!.status = "paid";
    await webhook(pay.url.split("/").pop(), "paid");
    const gp = await prisma.gatewayPayment.findUniqueOrThrow({ where: { id: pay.id } });
    expect(gp.status).toBe("review");
    expect(gp.note).toMatch(/not applied/);
    expect((await prisma.invoice.findUniqueOrThrow({ where: { id: inv.id } })).status).toBe("void");

    expect((await as(finance).post(`/api/admin/billing/gateway-payments/${pay.id}/close`, { note: "x" })).status).toBe(400);
    expect((await as(finance).post(`/api/admin/billing/gateway-payments/${pay.id}/close`, { note: "Refunded on Cryptomus" })).status).toBe(200);
    expect((await prisma.gatewayPayment.findUniqueOrThrow({ where: { id: pay.id } })).status).toBe("closed");
    expect(await prisma.adminAuditLog.count({ where: { action: "gateway-payment.close" } })).toBe(1);
  });

  it("turned off: customers can't start one, but payments already started still finish; removing forgets the key", async () => {
    const inv = (await as(dan).post("/api/billing/checkout", { planId: "business", interval: "month" })).body.invoice;
    const pay = (await as(dan).post(`/api/billing/invoices/${inv.id}/pay/cryptomus`, {})).body.payment;
    await as(root).put("/api/admin/billing/gateways/cryptomus", { enabled: false });
    expect((await as(dan).get("/api/billing")).body.gateways).toEqual([]);
    expect((await as(dan).post(`/api/billing/invoices/${inv.id}/pay/cryptomus`, {})).body.error.code).toBe("GATEWAY_OFF");
    fake.payments.get(pay.url.split("/").pop())!.status = "paid";
    expect((await webhook(pay.url.split("/").pop(), "paid")).status).toBe(200);
    expect((await prisma.invoice.findUniqueOrThrow({ where: { id: inv.id } })).status).toBe("paid");

    expect((await as(root).delete("/api/admin/billing/gateways/cryptomus")).status).toBe(200);
    expect(await prisma.paymentGateway.count()).toBe(0);
  });
});
