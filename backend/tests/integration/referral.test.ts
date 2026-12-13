import crypto from "crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";

// no real email in tests
vi.mock("../../src/shared/utils/sendEmail.js", async (orig) => ({
  ...(await orig<object>()),
  sendEmail: async () => undefined,
  sendSecurityEmail: async () => undefined,
}));

import { app, as, createUser, hasTestDb, login, prisma, request, resetDb, setLaunchPromo, type Session } from "./helpers.js";
import { encryptSecret } from "../../src/shared/utils/secretBox.js";
import { currentStep, generateTotpSecret, totpAt } from "../../src/shared/utils/totp.js";
import { clearSettingsCache } from "../../src/modules/system/settings.js";

const sha = (v: string) => crypto.createHash("sha256").update(v).digest("hex");

const staff = async (email: string, role: "SUPER_ADMIN" | "FINANCE"): Promise<Session> => {
  await createUser(email);
  const secret = generateTotpSecret();
  await prisma.user.update({ where: { email }, data: { role, twoFactorSecret: encryptSecret(secret), twoFactorEnabledAt: new Date() } });
  const first = await request(app).post("/api/auth/login").set("X-DiceLogin-Client", "desktop").send({ email, password: "Passw0rd!" });
  const done = await request(app).post("/api/auth/login/2fa").set("X-DiceLogin-Client", "desktop").send({ ticket: first.body.ticket, code: totpAt(secret, currentStep()) });
  return { accessToken: done.body.accessToken, refreshToken: done.body.refreshToken, email };
};

/** Sign up through the real e-mail code flow, with a referral code */
const signUp = async (email: string, ref?: string) => {
  expect((await request(app).post("/api/auth/send-otp").send({ email })).status).toBe(200);
  await prisma.user.update({ where: { email }, data: { otp: sha("135790") } });
  const v = await request(app).post("/api/auth/verify-signup").send({ email, otp: "135790", password: "Passw0rd!", ...(ref ? { ref } : {}) });
  expect(v.status).toBe(200);
  return login(email);
};

const idOf = async (email: string) => (await prisma.user.findUniqueOrThrow({ where: { email } })).id;
const balance = async (s: Session) => (await as(s).get("/api/billing/referrals")).body.balance as { available: number; waiting: number };

describe.skipIf(!hasTestDb)("referrals and account credit", () => {
  let ann: Session;
  let bob: Session;
  let root: Session;
  let finance: Session;
  let code = "";
  let bobInvoice = { id: "", total: 0 };

  beforeAll(async () => {
    await resetDb();
    await setLaunchPromo(false);
    clearSettingsCache();
    await createUser("ann@test.dev");
    ann = await login("ann@test.dev");
    root = await staff("root@test.dev", "SUPER_ADMIN");
    finance = await staff("money@test.dev", "FINANCE");
  });

  it("every account gets a code; the website can check one", async () => {
    const mine = await as(ann).get("/api/billing/referrals");
    expect(mine.body.code).toMatch(/^[A-Z2-9]{8}$/);
    code = mine.body.code;
    expect((await as(ann).get("/api/billing/referrals")).body.code).toBe(code); // the same one again
    expect((await request(app).get(`/api/public/referral/${code.toLowerCase()}`)).body).toMatchObject({ valid: true, welcomePercent: 10 });
    expect((await request(app).get("/api/public/referral/NOPE2345")).body.valid).toBe(false);
  });

  it("signing up with the link remembers who invited; a bad code is ignored", async () => {
    bob = await signUp("bob@test.dev", code);
    expect((await prisma.user.findUniqueOrThrow({ where: { email: "bob@test.dev" } })).referredById).toBe(await idOf("ann@test.dev"));
    await signUp("cat@test.dev", "WRONGCODE");
    expect((await prisma.user.findUniqueOrThrow({ where: { email: "cat@test.dev" } })).referredById).toBeNull();
  });

  it("the invited account gets 10% off its first payment; paying gives the one who invited 20%, after 14 days", async () => {
    const quote = await as(bob).post("/api/billing/quote", { kind: "plan", planId: "business", interval: "month" });
    expect(quote.status).toBe(200);
    expect(quote.body.discount).toBe(Math.round(quote.body.subtotal * 0.1));
    expect(quote.body.discountLabel).toBe("Invited by a friend (10% off)");

    const inv = await as(bob).post("/api/billing/checkout", { planId: "business", interval: "month" });
    expect(inv.status).toBe(201);
    expect(inv.body.invoice).toMatchObject({ discountLabel: "Invited by a friend (10% off)", couponCode: null, creditUsed: 0 });
    bobInvoice = inv.body.invoice;
    expect((await as(finance).post(`/api/admin/billing/invoices/${bobInvoice.id}/paid`, { reference: "tx-bob-1" })).status).toBe(200);

    const reward = Math.floor(bobInvoice.total * 0.2);
    expect(await balance(ann)).toEqual({ available: 0, waiting: reward });
    const mine = (await as(ann).get("/api/billing/referrals")).body;
    expect(mine.invited).toEqual([expect.objectContaining({ email: "bo•••@test.dev", paid: true })]);

    // the next payment has no welcome discount
    const again = await as(bob).post("/api/billing/quote", { kind: "plan", planId: "business", interval: "month" });
    expect(again.body.discount).toBe(0);
  });

  it("credit comes off the next invoice and is spent when it's paid", async () => {
    await prisma.creditEntry.updateMany({ where: { kind: "referral" }, data: { availableAt: new Date(Date.now() - 1000) } });
    const { available } = await balance(ann);
    expect(available).toBeGreaterThan(0);
    const inv = (await as(ann).post("/api/billing/checkout", { planId: "business", interval: "month" })).body.invoice;
    expect(inv.creditUsed).toBe(available);
    expect(inv.total).toBe(inv.subtotal - available);
    // not spent until paid
    expect((await balance(ann)).available).toBe(available);
    await as(finance).post(`/api/admin/billing/invoices/${inv.id}/paid`, { reference: "tx-ann-1" });
    expect((await balance(ann)).available).toBe(0);
  });

  it("a refund takes the reward back and gives back credit an invoice used", async () => {
    expect((await as(finance).post(`/api/admin/billing/invoices/${bobInvoice.id}/refund`, { endSubscription: false })).status).toBe(200);
    const reversed = await prisma.creditEntry.findMany({ where: { invoiceId: bobInvoice.id, kind: "reversed" } });
    expect(reversed).toHaveLength(1);
    // refunding twice is refused (only paid invoices), so the reward is never taken back twice
    expect((await as(finance).post(`/api/admin/billing/invoices/${bobInvoice.id}/refund`, {})).status).toBe(400);
  });

  it("credit that covers the whole invoice pays it at once", async () => {
    const carol = await signUp("carol@test.dev");
    const carolId = await idOf("carol@test.dev");
    expect((await as(finance).post(`/api/admin/billing/users/${carolId}/credit`, { amount: 100_000, note: "Sorry for the outage" })).status).toBe(200);
    const inv = (await as(carol).post("/api/billing/checkout", { planId: "business", interval: "month" })).body.invoice;
    expect(inv).toMatchObject({ status: "paid", total: 0 });
    const sub = await prisma.subscription.findUniqueOrThrow({ where: { userId: carolId } });
    expect(sub).toMatchObject({ planId: "business", status: "active", provider: "credit" });
    expect((await balance(carol)).available).toBe(100_000 - inv.creditUsed);
    // refunded: the credit comes back
    await as(finance).post(`/api/admin/billing/invoices/${inv.id}/refund`, { endSubscription: true });
    expect((await balance(carol)).available).toBe(100_000);
    // staff can't take more than there is
    expect((await as(finance).post(`/api/admin/billing/users/${carolId}/credit`, { amount: -200_000, note: "Too much" })).status).toBe(400);
    expect(await prisma.adminAuditLog.count({ where: { action: "credit.adjust" } })).toBe(1);
  });

  it("no reward after the first months, or when referrals are off", async () => {
    await prisma.user.update({ where: { email: "bob@test.dev" }, data: { createdAt: new Date(Date.now() - 400 * 86_400_000) } });
    const before = await prisma.creditEntry.count({ where: { kind: "referral" } });
    const inv = (await as(bob).post("/api/billing/checkout", { planId: "business", interval: "month" })).body.invoice;
    await as(finance).post(`/api/admin/billing/invoices/${inv.id}/paid`, { reference: "tx-bob-2" });
    expect(await prisma.creditEntry.count({ where: { kind: "referral" } })).toBe(before);

    const off = { enabled: false, rewardPercent: 20, months: 12, welcomePercent: 10, holdDays: 14 };
    expect((await as(finance).put("/api/admin/billing/referral-settings", off)).status).toBe(403);
    expect((await as(root).put("/api/admin/billing/referral-settings", off)).status).toBe(200);
    expect((await request(app).get(`/api/public/referral/${code}`)).body.valid).toBe(false);
    await as(root).put("/api/admin/billing/referral-settings", { ...off, enabled: true });
  });

  it("staff see who invited whom, what they paid, and a flag for the same sign-in address", async () => {
    const list = await as(finance).get("/api/admin/billing/referrals");
    expect(list.status).toBe(200);
    expect(list.body.totals).toMatchObject({ invited: 1, paying: 1 });
    expect(list.body.items).toEqual([expect.objectContaining({ email: "bob@test.dev", referrer: expect.objectContaining({ email: "ann@test.dev" }), sameAddress: true })]);
    const credit = await as(finance).get(`/api/admin/billing/users/${await idOf("ann@test.dev")}/credit`);
    expect(credit.body.history.map((h: { kind: string }) => h.kind).sort()).toEqual(["referral", "reversed", "spent"]);
  });
});
