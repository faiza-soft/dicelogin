import bcrypt from "bcrypt";
import request from "supertest";
import app from "../../src/app.js";
import prisma from "../../src/database/prisma.js";
import { clearSettingsCache } from "../../src/modules/system/settings.js";

// Integration test-এর সাহায্যকারী — শুধু TEST_DATABASE_URL-এর database-এ (tests/setup.ts নিশ্চিত করে)

export const hasTestDb = !!process.env.TEST_DATABASE_URL;

/** সব data মুছে শুরু — User মুছলে cascade-এ বাকি সব */
export const resetDb = async () => {
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "User", "LoginEvent", "ProfileSession", "ClientError", "ApiKey", "LaunchEvent", "Webhook", "ProfileTemplate", "ProfileRevision", "ProfileSnapshot", "WorkspaceKey", "Flow", "Run", "Schedule", "PaymentMethod", "SystemSetting", "ContentPage", "ContentMedia", "Invoice", "ProfileTransfer", "Coupon", "AppRelease", "Announcement", "AdminAuditLog", "SalesLead", "SavedReply", "EmailCampaign", "EmailLog", "CreditEntry", "PaymentGateway", "OfferBanner" CASCADE');
  // Custom plans made in earlier tests (their accounts are gone)
  await prisma.$executeRawUnsafe(`DELETE FROM "Plan" WHERE "id" LIKE 'custom-%'`);
  // like production during the launch offer: every workspace unlimited (billing tests end it themselves)
  await prisma.systemSetting.create({ data: { key: "launchPromo", value: { until: "2099-01-01T00:00:00.000Z" }, updatedBy: "test" } });
  clearSettingsCache();
};

export const createUser = async (email: string, password = "Passw0rd!") => {
  await prisma.user.create({ data: { email, password: await bcrypt.hash(password, 4), isVerified: true } });
  return { email, password };
};

/** Put an account on a paid plan for a year (plans come from the billing migration) */
export const givePlan = async (email: string, planId = "business") => {
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  const end = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
  await prisma.subscription.upsert({
    where: { userId: user.id },
    create: { userId: user.id, planId, interval: "year", currentPeriodStart: new Date(), currentPeriodEnd: end },
    update: { planId, status: "active", currentPeriodEnd: end },
  });
};

/** Turn the launch offer on (a far-off end date) or off, for tests that check paid-plan limits */
export const setLaunchPromo = async (on: boolean) => {
  const value = { until: on ? "2099-01-01T00:00:00.000Z" : null };
  await prisma.systemSetting.upsert({ where: { key: "launchPromo" }, create: { key: "launchPromo", value }, update: { value } });
  clearSettingsCache();
};

export type Session = { accessToken: string; refreshToken: string; email: string };

/** Desktop app-এর মতো login (token body-তে) */
export const login = async (email: string, password = "Passw0rd!", deviceName = "TEST-PC"): Promise<Session> => {
  const res = await request(app)
    .post("/api/auth/login")
    .set("X-DiceLogin-Client", "desktop")
    .send({ email, password, deviceName });
  if (res.status !== 200) throw new Error(`login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  return { accessToken: res.body.accessToken, refreshToken: res.body.refreshToken, email };
};

/** Authenticated request — ws দিলে সেই team-এ */
export const as = (s: Session | string, ws?: string) => {
  const token = typeof s === "string" ? s : s.accessToken;
  const withHeaders = (r: request.Test) => {
    r.set("X-DiceLogin-Client", "desktop").set("Authorization", `Bearer ${token}`);
    if (ws) r.set("X-DiceLogin-Workspace", ws);
    return r;
  };
  const agent = request(app);
  return {
    get: (url: string) => withHeaders(agent.get(url)),
    post: (url: string, body?: object) => withHeaders(agent.post(url)).send(body ?? {}),
    patch: (url: string, body?: object) => withHeaders(agent.patch(url)).send(body ?? {}),
    put: (url: string, body?: object) => withHeaders(agent.put(url)).send(body ?? {}),
    delete: (url: string) => withHeaders(agent.delete(url)),
  };
};

export const baseProfile = {
  os: { type: "windows", version: "11" },
  browser: { type: "chromium", version: 146, versionMode: "auto" },
  userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36",
};

export { app, prisma, request };
