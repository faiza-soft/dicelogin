import { beforeAll, describe, expect, it } from "vitest";
import { app, as, createUser, hasTestDb, login, prisma, request, resetDb, type Session } from "./helpers.js";
import { encryptSecret } from "../../src/shared/utils/secretBox.js";
import { currentStep, generateTotpSecret, totpAt } from "../../src/shared/utils/totp.js";
import { clearSettingsCache } from "../../src/modules/system/settings.js";

// Crypto payments checked by hand: payment methods, "I paid" (TxID + screenshot), approve / reject.
// Addresses and transaction IDs below are made up.

const staff = async (email: string, role: "FINANCE" | "SUPPORT"): Promise<Session> => {
  await createUser(email);
  const secret = generateTotpSecret();
  await prisma.user.update({ where: { email }, data: { role, twoFactorSecret: encryptSecret(secret), twoFactorEnabledAt: new Date() } });
  const first = await request(app).post("/api/auth/login").set("X-DiceLogin-Client", "desktop").send({ email, password: "Passw0rd!" });
  const done = await request(app)
    .post("/api/auth/login/2fa")
    .set("X-DiceLogin-Client", "desktop")
    .send({ ticket: first.body.ticket, code: totpAt(secret, currentStep()) });
  return { accessToken: done.body.accessToken, refreshToken: done.body.refreshToken, email };
};

const png = `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32, 7)]).toString("base64")}`;
const TRON_ADDR = "TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE";
const EVM_ADDR = "0x1111111111111111111111111111111111111111";
const tx = (n: number) => n.toString(16).padStart(64, "a");

const manual = async (enabled: boolean) => {
  await prisma.systemSetting.upsert({ where: { key: "manualPayments" }, create: { key: "manualPayments", value: { enabled } }, update: { value: { enabled } } });
  clearSettingsCache();
};

describe.skipIf(!hasTestDb)("crypto payments", () => {
  let buyer: Session;
  let other: Session;
  let finance: Session;
  let support: Session;
  let tron: string;
  let bsc: string;

  beforeAll(async () => {
    await resetDb();
    // plans are sold only after the launch offer
    await prisma.systemSetting.update({ where: { key: "launchPromo" }, data: { value: { until: null } } });
    clearSettingsCache();
    await createUser("payer@test.dev");
    await createUser("other@test.dev");
    buyer = await login("payer@test.dev");
    other = await login("other@test.dev");
    finance = await staff("money@test.dev", "FINANCE");
    support = await staff("help@test.dev", "SUPPORT");
    await manual(true);
  });

  it("payment methods: only finance / super admins change them, addresses are checked", async () => {
    expect((await as(support).post("/api/admin/billing/payment-methods", { coin: "USDT", network: "TRC20", address: TRON_ADDR })).status).toBe(403);
    const wrong = await as(finance).post("/api/admin/billing/payment-methods", { coin: "USDT", network: "TRC20", address: EVM_ADDR });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error.code).toBe("INVALID_ADDRESS");
    expect((await as(finance).post("/api/admin/billing/payment-methods", { coin: "USDT", network: "SOL", address: TRON_ADDR })).status).toBe(400);

    const a = await as(finance).post("/api/admin/billing/payment-methods", { coin: "usdt", network: "TRC20", address: TRON_ADDR });
    expect(a.status).toBe(201);
    expect(a.body.method.coin).toBe("USDT");
    tron = a.body.method.id;
    const b = await as(finance).post("/api/admin/billing/payment-methods", { coin: "USDT", network: "BEP20", address: EVM_ADDR, sortOrder: 1 });
    bsc = b.body.method.id;
    const off = await as(finance).post("/api/admin/billing/payment-methods", { coin: "USDT", network: "ERC20", address: EVM_ADDR, active: false });
    expect(off.status).toBe(201);

    // customers see only the active ones, with a readable network name
    const overview = await as(buyer).get("/api/billing");
    expect(overview.body.paymentMethods.map((m: { coin: string; networkLabel: string }) => `${m.coin} ${m.networkLabel}`)).toEqual([
      "USDT Tron (TRC20)",
      "USDT BNB Smart Chain (BEP20)",
    ]);
  });

  it("coins go only on their own networks; a method can carry the wallet's own QR code", async () => {
    // TRX only on Tron; a coin we don't take is refused
    const trxOnBsc = await as(finance).post("/api/admin/billing/payment-methods", { coin: "TRX", network: "BEP20", address: EVM_ADDR });
    expect(trxOnBsc.body.error.code).toBe("INVALID_NETWORK");
    expect((await as(finance).post("/api/admin/billing/payment-methods", { coin: "DOGE", network: "TRC20", address: TRON_ADDR })).body.error.code).toBe("INVALID_COIN");
    // changing only the network is checked against the coin too
    expect((await as(finance).patch(`/api/admin/billing/payment-methods/${tron}`, { network: "LTC" })).status).toBe(400);

    // the QR code: an image checked by its bytes, shown to customers, and removable
    const fake = `data:image/png;base64,${Buffer.from("<svg onload=alert(1)>").toString("base64")}`;
    expect((await as(finance).patch(`/api/admin/billing/payment-methods/${tron}`, { qrImage: fake })).body.error.code).toBe("INVALID_QR");
    const set = await as(finance).patch(`/api/admin/billing/payment-methods/${tron}`, { qrImage: png });
    expect(set.status).toBe(200);
    expect(set.body.method.qrImage).toMatch(/^data:image\/png;base64,/);
    expect(set.body.method).not.toHaveProperty("qrImageType");
    const seen = (await as(buyer).get("/api/billing")).body.paymentMethods;
    expect(seen.find((m: { id: string }) => m.id === tron).qrImage).toMatch(/^data:image\/png;base64,/);
    expect(seen.find((m: { id: string }) => m.id === bsc).qrImage).toBeNull();
    // the admin log says a new image was set, without the image itself
    const log = await prisma.adminAuditLog.findFirst({ where: { action: "payment_method.update" }, orderBy: { createdAt: "desc" } });
    expect(JSON.stringify(log?.details)).toContain("new image");
    expect(JSON.stringify(log?.details)).not.toContain("base64");
    expect((await as(finance).patch(`/api/admin/billing/payment-methods/${tron}`, { qrImage: null })).body.method.qrImage).toBeNull();
  });

  it("sending by hand can be turned off (it is by default); only a super admin switches it", async () => {
    await prisma.systemSetting.delete({ where: { key: "manualPayments" } });
    clearSettingsCache();
    const invoice = (await as(buyer).post("/api/billing/checkout", { planId: "pro", interval: "month" })).body.invoice;
    expect((await as(buyer).get("/api/billing")).body.paymentMethods).toEqual([]);
    const off = await as(buyer).post(`/api/billing/invoices/${invoice.id}/payment`, { methodId: tron, txId: tx(99), screenshot: png });
    expect(off.body.error.code).toBe("MANUAL_PAYMENTS_OFF");
    expect((await as(finance).get("/api/admin/billing/manual-payments")).body.enabled).toBe(false);
    // only a super admin switches it
    expect((await as(finance).put("/api/admin/billing/manual-payments", { enabled: true })).status).toBe(403);
    expect((await as(buyer).post(`/api/billing/invoices/${invoice.id}/cancel`)).status).toBe(200);

    await manual(true);
    expect((await as(buyer).get("/api/billing")).body.paymentMethods.length).toBeGreaterThan(0);
  });

  it("the customer sends TxID + screenshot; bad ones are refused", async () => {
    const invoice = (await as(buyer).post("/api/billing/checkout", { planId: "business", interval: "month" })).body.invoice;
    const send = (body: Record<string, unknown>, who = buyer, id = invoice.id) => as(who).post(`/api/billing/invoices/${id}/payment`, body);

    expect((await send({ methodId: tron, txId: "not-a-tx-id", screenshot: png })).body.error.code).toBe("INVALID_TXID");
    // an EVM-style ID on Tron is still 64 hex characters → stored without 0x
    expect((await send({ methodId: tron, txId: tx(1), screenshot: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" })).body.error.code).toBe(
      "INVALID_SCREENSHOT",
    );
    // a "PNG" that isn't one
    const fake = `data:image/png;base64,${Buffer.from("<html><script>alert(1)</script></html>").toString("base64")}`;
    expect((await send({ methodId: tron, txId: tx(1), screenshot: fake })).body.error.code).toBe("INVALID_SCREENSHOT");
    // someone else's invoice
    expect((await send({ methodId: tron, txId: tx(1), screenshot: png }, other)).status).toBe(404);

    // a pasted explorer link works: the ID is taken out of it
    const ok = await send({ methodId: tron, txId: `https://tronscan.org/#/transaction/${tx(1).toUpperCase()}`, screenshot: png });
    expect(ok.status).toBe(201);
    expect(ok.body.payment).toMatchObject({ status: "pending", coin: "USDT", network: "TRC20", txId: tx(1), address: TRON_ADDR });
    expect(ok.body.payment.screenshot).toBeUndefined();

    // one waiting payment per invoice
    expect((await send({ methodId: bsc, txId: tx(2), screenshot: png })).body.error.code).toBe("PAYMENT_PENDING");
    // while it's checked the invoice can't be cancelled and no new invoice can be made
    expect((await as(buyer).post(`/api/billing/invoices/${invoice.id}/cancel`)).body.error.code).toBe("PAYMENT_PENDING");
    expect((await as(buyer).post("/api/billing/checkout", { planId: "business", interval: "month", extraMembers: 1 })).body.error.code).toBe("PAYMENT_PENDING");

    const overview = await as(buyer).get("/api/billing");
    expect(overview.body.openInvoice.payment).toMatchObject({ status: "pending", networkLabel: "Tron (TRC20)" });

    // the screenshot: the owner and staff only
    const mine = await as(buyer).get(`/api/billing/payments/${ok.body.payment.id}/screenshot`);
    expect(mine.body.dataUrl).toBe(png);
    expect((await as(other).get(`/api/billing/payments/${ok.body.payment.id}/screenshot`)).status).toBe(404);
    expect((await as(support).get(`/api/admin/billing/payments/${ok.body.payment.id}/screenshot`)).status).toBe(403);
    expect((await as(finance).get(`/api/admin/billing/payments/${ok.body.payment.id}/screenshot`)).body.dataUrl).toBe(png);
  });

  it("staff reject with a reason; the customer can send again", async () => {
    const list = await as(finance).get("/api/admin/billing/payments?status=pending");
    expect(list.body.items).toHaveLength(1);
    const row = list.body.items[0];
    expect(row.explorerUrl).toBe(`https://tronscan.org/#/transaction/${tx(1)}`);
    expect(row.user.email).toBe("payer@test.dev");
    expect(new Date(row.suggestedPeriodEnd).getTime()).toBeGreaterThan(Date.now() + 27 * 86400_000);

    expect((await as(support).post(`/api/admin/billing/payments/${row.id}/reject`, { reason: "Not found" })).status).toBe(403);
    expect((await as(finance).post(`/api/admin/billing/payments/${row.id}/reject`, { reason: "No transaction with this ID" })).status).toBe(200);
    // twice → already reviewed
    expect((await as(finance).post(`/api/admin/billing/payments/${row.id}/approve`, { amountReceived: 900 })).body.error.code).toBe(
      "PAYMENT_REVIEWED",
    );

    const overview = await as(buyer).get("/api/billing");
    expect(overview.body.openInvoice.payment).toMatchObject({ status: "rejected", rejectReason: "No transaction with this ID" });
    // a rejected TxID may be sent again (e.g. with a better screenshot)
    const again = await as(buyer).post(`/api/billing/invoices/${overview.body.openInvoice.id}/payment`, { methodId: tron, txId: tx(1), screenshot: png });
    expect(again.status).toBe(201);
  });

  it("approve: default amount and period, or staff's own; the plan starts", async () => {
    const pending = (await as(finance).get("/api/admin/billing/payments?status=pending")).body.items[0];
    const until = new Date(Date.now() + 45 * 86400_000);
    const ok = await as(finance).post(`/api/admin/billing/payments/${pending.id}/approve`, {
      amountReceived: 850,
      periodEnd: until.toISOString(),
      note: "paid 8.50 USDT, gave the full month",
    });
    expect(ok.status).toBe(200);
    expect(ok.body.invoice).toMatchObject({ status: "paid", amountPaid: 850, providerRef: tx(1), provider: "crypto:USDT/TRC20" });
    expect(new Date(ok.body.subscription.currentPeriodEnd).getTime()).toBe(until.getTime());

    const overview = await as(buyer).get("/api/billing");
    expect(overview.body.plan.id).toBe("business");
    expect(overview.body.openInvoice).toBeNull();

    // revenue counts what arrived
    expect((await as(finance).get("/api/admin/billing/summary")).body).toMatchObject({ revenue30: 850, pendingPayments: 0 });

    // the same TxID can't pay another invoice
    const next = (await as(buyer).post("/api/billing/checkout", { planId: "business", interval: "month" })).body.invoice;
    const reuse = await as(buyer).post(`/api/billing/invoices/${next.id}/payment`, { methodId: bsc, txId: `0x${tx(1)}`, screenshot: png });
    expect(reuse.body.error.code).toBe("TXID_USED");

    // an EVM ID without 0x gets it; approving with defaults adds a month to the running plan
    const sent = await as(buyer).post(`/api/billing/invoices/${next.id}/payment`, { methodId: bsc, txId: tx(3), screenshot: png });
    expect(sent.body.payment.txId).toBe(`0x${tx(3)}`);
    const row = (await as(finance).get("/api/admin/billing/payments?status=pending")).body.items[0];
    expect(new Date(row.suggestedPeriodEnd).getTime()).toBeGreaterThan(until.getTime() + 27 * 86400_000);
    const second = await as(finance).post(`/api/admin/billing/payments/${row.id}/approve`, { amountReceived: next.total });
    expect(second.status).toBe(200);
    expect(new Date(second.body.subscription.currentPeriodEnd).toISOString()).toBe(row.suggestedPeriodEnd);
  });

  it("voiding an invoice rejects a waiting payment; removing a used method only turns it off", async () => {
    const inv = (await as(buyer).post("/api/billing/checkout", { planId: "business", interval: "year" })).body.invoice;
    const sent = await as(buyer).post(`/api/billing/invoices/${inv.id}/payment`, { methodId: bsc, txId: tx(4), screenshot: png });
    expect((await as(finance).post(`/api/admin/billing/invoices/${inv.id}/void`)).status).toBe(200);
    expect((await prisma.paymentSubmission.findUniqueOrThrow({ where: { id: sent.body.payment.id } })).status).toBe("rejected");

    const del = await as(finance).delete(`/api/admin/billing/payment-methods/${bsc}`);
    expect(del.body.removed).toBe(false);
    expect((await prisma.paymentMethod.findUniqueOrThrow({ where: { id: bsc } })).active).toBe(false);
    // history keeps the address it was paid to
    expect((await prisma.paymentSubmission.findUniqueOrThrow({ where: { id: sent.body.payment.id } })).address).toBe(EVM_ADDR);

    const unused = await as(finance).post("/api/admin/billing/payment-methods", { coin: "TRX", network: "TRC20", address: TRON_ADDR });
    expect((await as(finance).delete(`/api/admin/billing/payment-methods/${unused.body.method.id}`)).body.removed).toBe(true);

    const log = await prisma.adminAuditLog.findMany({ where: { action: { startsWith: "payment" } }, select: { action: true } });
    expect(new Set(log.map((l) => l.action))).toEqual(
      new Set(["payment_method.create", "payment_method.update", "payment.reject", "payment.approve", "payment_method.disable", "payment_method.delete"]),
    );
  });
});
