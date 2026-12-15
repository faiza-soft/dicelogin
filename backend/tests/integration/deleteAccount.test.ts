import { beforeAll, describe, expect, it } from "vitest";
import { as, baseProfile, createUser, givePlan, hasTestDb, login, prisma, resetDb, type Session } from "./helpers.js";
import { currentStep, totpAt } from "../../src/shared/utils/totp.js";

describe.skipIf(!hasTestDb)("deleting your own account", () => {
  let owner: Session;
  let member: Session;
  let OWNER = "";

  beforeAll(async () => {
    await resetDb();
    await createUser("leaver@test.dev");
    await createUser("teammate@test.dev");
    await createUser("other@test.dev");
    await givePlan("leaver@test.dev", "team");
    owner = await login("leaver@test.dev");
    member = await login("teammate@test.dev");
    OWNER = (await prisma.user.findUniqueOrThrow({ where: { email: "leaver@test.dev" } })).id;

    await as(owner).post("/api/profiles", { ...baseProfile, name: "Mine" });
    const inv = await as(owner).post("/api/team/members", { email: "teammate@test.dev", role: "MEMBER" });
    await as(member).post(`/api/team/invitations/${inv.body.member.id}/accept`);
    // one paid and one open invoice
    const plan = await prisma.plan.findUniqueOrThrow({ where: { id: "team" } });
    await prisma.invoice.create({ data: { number: "INV-PAID-1", userId: OWNER, customerEmail: "leaver@test.dev", planId: plan.id, interval: "month", description: "Team", subtotal: 3900, total: 3900, status: "paid", paidAt: new Date() } });
    // credit: its own (goes with it), and a reward it earned someone else (stays with them)
    const MATE = (await prisma.user.findUniqueOrThrow({ where: { email: "teammate@test.dev" } })).id;
    await prisma.creditEntry.create({ data: { userId: OWNER, amount: 500, kind: "manual", note: "own credit" } });
    await prisma.creditEntry.create({ data: { userId: MATE, amount: 300, kind: "referral", referredUserId: OWNER } });
    await prisma.invoice.create({ data: { number: "INV-OPEN-1", userId: OWNER, customerEmail: "leaver@test.dev", planId: plan.id, interval: "month", description: "Team", subtotal: 3900, total: 3900 } });
  });

  it("shows what goes with the account first", async () => {
    const res = await as(owner).get("/api/account/delete");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ profiles: 1, members: 1, otherTeams: 0, twoFactor: false, plan: { name: "Team" } });
  });

  it("needs the password and the email typed out", async () => {
    expect((await as(owner).post("/api/account/delete", { password: "wrong", confirm: "leaver@test.dev" })).body.error.code).toBe("WRONG_PASSWORD");
    expect((await as(owner).post("/api/account/delete", { password: "Passw0rd!", confirm: "someone@else.dev" })).body.error.code).toBe("CONFIRM_MISMATCH");
    expect(await prisma.user.count({ where: { id: OWNER } })).toBe(1);
  });

  it("with two-step sign-in on, it needs a code too", async () => {
    const s = await login("other@test.dev");
    const { secret } = (await as(s).post("/api/account/2fa/setup")).body;
    await as(s).post("/api/account/2fa/enable", { code: totpAt(secret, currentStep()) });
    expect((await as(s).post("/api/account/delete", { password: "Passw0rd!", confirm: "other@test.dev" })).body.error.code).toBe("INVALID_2FA_CODE");
    expect((await as(s).post("/api/account/delete", { password: "Passw0rd!", confirm: "other@test.dev", code: totpAt(secret, currentStep() + 1) })).status).toBe(200);
    expect(await prisma.user.count({ where: { email: "other@test.dev" } })).toBe(0);
  });

  it("deletes the workspace; paid invoices stay with the email, open ones go; the teammate keeps their own account", async () => {
    const res = await as(owner).post("/api/account/delete", { password: "Passw0rd!", confirm: " Leaver@Test.dev " });
    expect(res.status).toBe(200);
    expect(await prisma.user.count({ where: { id: OWNER } })).toBe(0);
    expect(await prisma.profile.count({ where: { userId: OWNER } })).toBe(0);
    expect(await prisma.teamMember.count({ where: { ownerId: OWNER } })).toBe(0);
    expect(await prisma.creditEntry.count({ where: { userId: OWNER } })).toBe(0);
    expect(await prisma.creditEntry.count({ where: { referredUserId: OWNER } })).toBe(1);
    const invoices = await prisma.invoice.findMany({ where: { number: { in: ["INV-PAID-1", "INV-OPEN-1"] } } });
    expect(invoices).toHaveLength(1);
    expect(invoices[0]).toMatchObject({ number: "INV-PAID-1", userId: null, customerEmail: "leaver@test.dev" });
    // signed out everywhere
    expect((await as(owner).get("/api/account/overview")).status).toBe(401);
    expect((await as(member).get("/api/account/overview")).status).toBe(200);
  });

  it("staff accounts can't delete themselves here", async () => {
    await createUser("staff@test.dev");
    await prisma.user.update({ where: { email: "staff@test.dev" }, data: { role: "SUPPORT" } });
    const s = await login("staff@test.dev");
    const res = await as(s).post("/api/account/delete", { password: "Passw0rd!", confirm: "staff@test.dev" });
    expect(res.body.error?.code).toBe("STAFF_ACCOUNT");
  });
});
