import { beforeAll, describe, expect, it, vi } from "vitest";

// no real email in tests
vi.mock("../../src/shared/utils/sendEmail.js", async (orig) => ({
  ...(await orig<object>()),
  sendEmail: async () => undefined,
  sendSecurityEmail: async () => undefined,
}));

import { as, baseProfile, createUser, givePlan, hasTestDb, login, prisma, resetDb, setLaunchPromo, type Session } from "./helpers.js";
import { encryptSecret } from "../../src/shared/utils/secretBox.js";
import { currentStep, generateTotpSecret, totpAt } from "../../src/shared/utils/totp.js";
import { app, request } from "./helpers.js";
import { clearSettingsCache } from "../../src/modules/system/settings.js";

const UNLIMITED = 1_000_000;

const staff = async (email: string, role: "SUPER_ADMIN" | "ADMIN" | "FINANCE" | "SUPPORT"): Promise<Session> => {
  await createUser(email);
  const secret = generateTotpSecret();
  await prisma.user.update({ where: { email }, data: { role, twoFactorSecret: encryptSecret(secret), twoFactorEnabledAt: new Date() } });
  const first = await request(app).post("/api/auth/login").set("X-DiceLogin-Client", "desktop").send({ email, password: "Passw0rd!" });
  const done = await request(app).post("/api/auth/login/2fa").set("X-DiceLogin-Client", "desktop").send({ ticket: first.body.ticket, code: totpAt(secret, currentStep()) });
  return { accessToken: done.body.accessToken, refreshToken: done.body.refreshToken, email };
};

const invite = (email: string) => ({ email, role: "MEMBER", groupIds: [] });
const none = { profileLimit: null, memberLimit: null, syncStorageMb: null, snapshotsKept: null, apiRpm: null };

describe.skipIf(!hasTestDb)("extra limits given by hand", () => {
  let cat: Session;
  let catId = "";
  let root: Session;
  let finance: Session;
  let admin: Session;
  let support: Session;

  beforeAll(async () => {
    await resetDb();
    await setLaunchPromo(false);
    clearSettingsCache();
    await createUser("cat@test.dev");
    cat = await login("cat@test.dev");
    catId = (await prisma.user.findUniqueOrThrow({ where: { email: "cat@test.dev" } })).id;
    root = await staff("root@test.dev", "SUPER_ADMIN");
    finance = await staff("money@test.dev", "FINANCE");
    admin = await staff("boss@test.dev", "ADMIN");
    support = await staff("help@test.dev", "SUPPORT");
  });

  it("a Free account is held to Free's limits first", async () => {
    for (let i = 0; i < 5; i++) expect((await as(cat).post("/api/profiles", { ...baseProfile, name: `P${i}` })).status).toBe(201);
    expect((await as(cat).post("/api/profiles", { ...baseProfile, name: "P6" })).body.error.code).toBe("PLAN_LIMIT_PROFILES");
    expect((await as(cat).post("/api/team/members", invite("one@test.dev"))).body.error.code).toBe("PLAN_LIMIT_MEMBERS");
  });

  it("only super admins and finance give limits, with a reason", async () => {
    const body = { ...none, profileLimit: UNLIMITED, until: null, reason: "Partner account" };
    expect((await as(admin).put(`/api/admin/billing/users/${catId}/grant`, body)).status).toBe(403);
    expect((await as(support).put(`/api/admin/billing/users/${catId}/grant`, body)).status).toBe(403);
    expect((await as(root).put(`/api/admin/billing/users/${catId}/grant`, { ...body, reason: "" })).status).toBe(400);
    expect((await as(root).put(`/api/admin/billing/users/${catId}/grant`, { ...none, until: null, reason: "Nothing" })).body.error.code).toBe("EMPTY_GRANT");
    expect((await as(root).put(`/api/admin/billing/users/${catId}/grant`, { ...body, until: "2001-01-01T00:00:00.000Z" })).body.error.code).toBe("INVALID_DATE");
    expect((await as(admin).get(`/api/admin/billing/users/${catId}/grant`)).body.grant).toBeNull();
  });

  it("unlimited profiles and team members on a Free account, with no end date", async () => {
    const res = await as(finance).put(`/api/admin/billing/users/${catId}/grant`, { ...none, profileLimit: UNLIMITED, memberLimit: 2, apiRpm: 600, until: null, reason: "Partner account" });
    expect(res.status).toBe(200);
    expect((await as(cat).post("/api/profiles", { ...baseProfile, name: "P6" })).status).toBe(201);
    expect((await as(cat).post("/api/team/members", invite("one@test.dev"))).status).toBe(201);
    expect((await as(cat).post("/api/team/members", invite("two@test.dev"))).status).toBe(201);
    expect((await as(cat).post("/api/team/members", invite("three@test.dev"))).body.error.code).toBe("PLAN_LIMIT_MEMBERS");

    const billing = await as(cat).get("/api/billing");
    expect(billing.body.plan).toMatchObject({ id: "free", profileLimit: UNLIMITED });
    expect(billing.body.grant).toMatchObject({ profileLimit: UNLIMITED, apiRpm: 600, until: null });
    expect(billing.body.grant.reason).toBeUndefined(); // the staff note stays with staff
    const overview = await as(cat).get("/api/account/overview");
    expect(overview.body.workspace.plan).toMatchObject({ profileLimit: UNLIMITED, hasExtra: true, extraUntil: null });

    const log = await prisma.adminAuditLog.findFirst({ where: { action: "grant.set", targetId: catId } });
    expect(log?.details).toMatchObject({ reason: "Partner account", from: null, to: { profileLimit: UNLIMITED, memberLimit: 2, apiRpm: 600 } });
    await prisma.teamMember.deleteMany({ where: { ownerId: catId } });
  });

  it("a grant never takes away what the plan gives", async () => {
    await givePlan("cat@test.dev", "business");
    const plan = await prisma.plan.findUniqueOrThrow({ where: { id: "business" } });
    await as(root).put(`/api/admin/billing/users/${catId}/grant`, { ...none, memberLimit: 0, profileLimit: 1, until: null, reason: "Smaller by mistake" });
    const billing = await as(cat).get("/api/billing");
    expect(billing.body.plan).toMatchObject({ id: "business", memberLimit: plan.memberLimit, profileLimit: plan.profileLimit });
    await prisma.subscription.deleteMany({ where: { userId: catId } });
  });

  it("ends on its date, and can be taken away", async () => {
    await as(root).put(`/api/admin/billing/users/${catId}/grant`, { ...none, profileLimit: UNLIMITED, until: new Date(Date.now() + 60_000).toISOString(), reason: "Trial week" });
    expect((await as(cat).get("/api/billing")).body.plan.profileLimit).toBe(UNLIMITED);
    await prisma.limitGrant.update({ where: { userId: catId }, data: { until: new Date(Date.now() - 1000) } });
    expect((await as(cat).get("/api/billing")).body).toMatchObject({ plan: { id: "free", profileLimit: 5 }, grant: null });
    expect((await as(cat).post("/api/profiles", { ...baseProfile, name: "P8" })).body.error.code).toBe("PLAN_LIMIT_PROFILES");

    expect((await as(admin).delete(`/api/admin/billing/users/${catId}/grant`)).status).toBe(403);
    expect((await as(root).delete(`/api/admin/billing/users/${catId}/grant`)).status).toBe(200);
    expect((await as(root).delete(`/api/admin/billing/users/${catId}/grant`)).body.error.code).toBe("NO_GRANT");
    expect(await prisma.adminAuditLog.count({ where: { action: "grant.remove", targetId: catId } })).toBe(1);
  });
});
