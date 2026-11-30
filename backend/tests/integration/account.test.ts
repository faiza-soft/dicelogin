import { beforeAll, describe, expect, it } from "vitest";
import { app, as, createUser, hasTestDb, login, prisma, request, resetDb, type Session } from "./helpers.js";
import { currentStep, totpAt } from "../../src/shared/utils/totp.js";

describe.skipIf(!hasTestDb)("account: overview, password and two-step sign-in", () => {
  let s: Session;
  let secret = "";
  let backupCodes: string[] = [];

  beforeAll(async () => {
    await resetDb();
    await createUser("acct@test.dev");
    s = await login("acct@test.dev");
  });

  it("overview shows the account and the workspace numbers", async () => {
    const res = await as(s).get("/api/account/overview");
    expect(res.status).toBe(200);
    expect(res.body.account).toMatchObject({ email: "acct@test.dev", twoFactorEnabled: false });
    expect(res.body.workspace).toMatchObject({ role: "OWNER", profiles: 0, members: 1 });
  });

  it("sets up two-step sign-in: a wrong code is refused, the right one turns it on", async () => {
    const setup = await as(s).post("/api/account/2fa/setup");
    expect(setup.status).toBe(200);
    secret = setup.body.secret;
    expect(setup.body.otpauthUrl).toContain(`secret=${secret}`);

    // the secret is stored encrypted
    const row = await prisma.user.findUnique({ where: { email: "acct@test.dev" } });
    expect(row!.twoFactorPendingSecret).not.toContain(secret);

    expect((await as(s).post("/api/account/2fa/enable", { code: "000000" })).status).toBe(400);
    const ok = await as(s).post("/api/account/2fa/enable", { code: totpAt(secret, currentStep()) });
    expect(ok.status).toBe(200);
    backupCodes = ok.body.backupCodes;
    expect(backupCodes).toHaveLength(10);

    const stored = await prisma.user.findUnique({ where: { email: "acct@test.dev" } });
    expect(stored!.twoFactorBackupCodes).not.toContain(backupCodes[0]);
    expect((await as(s).get("/api/auth/me")).body.user.twoFactorEnabled).toBe(true);
  });

  it("login now asks for a code; a ticket is not a session", async () => {
    const first = await request(app)
      .post("/api/auth/login")
      .set("X-DiceLogin-Client", "desktop")
      .send({ email: "acct@test.dev", password: "Passw0rd!", deviceName: "TEST-2FA" });
    expect(first.status).toBe(200);
    expect(first.body.twoFactorRequired).toBe(true);
    expect(first.body.accessToken).toBeUndefined();

    // the ticket can't be used as an access token
    expect((await as(first.body.ticket).get("/api/auth/me")).status).toBe(401);

    const wrong = await request(app)
      .post("/api/auth/login/2fa")
      .set("X-DiceLogin-Client", "desktop")
      .send({ ticket: first.body.ticket, code: "123456" });
    expect(wrong.status).toBe(400);

    // next step's code (the current one was just used to turn 2FA on)
    const code = totpAt(secret, currentStep() + 1);
    const done = await request(app)
      .post("/api/auth/login/2fa")
      .set("X-DiceLogin-Client", "desktop")
      .send({ ticket: first.body.ticket, code });
    expect(done.status).toBe(200);
    expect(done.body.accessToken).toBeTruthy();

    // the same code can't be used twice
    const again = await request(app)
      .post("/api/auth/login/2fa")
      .set("X-DiceLogin-Client", "desktop")
      .send({ ticket: first.body.ticket, code });
    expect(again.status).toBe(400);
  });

  it("a backup code works once", async () => {
    const first = await request(app).post("/api/auth/login").send({ email: "acct@test.dev", password: "Passw0rd!" });
    const ok = await request(app).post("/api/auth/login/2fa").send({ ticket: first.body.ticket, code: backupCodes[0].toUpperCase() });
    expect(ok.status).toBe(200);
    expect(ok.body.backupCodesLeft).toBe(9);
    const reuse = await request(app).post("/api/auth/login/2fa").send({ ticket: first.body.ticket, code: backupCodes[0] });
    expect(reuse.status).toBe(400);
  });

  it("turning 2FA off needs the password and a code", async () => {
    expect((await as(s).post("/api/account/2fa/disable", { password: "wrong", code: backupCodes[1] })).status).toBe(400);
    const off = await as(s).post("/api/account/2fa/disable", { password: "Passw0rd!", code: backupCodes[1] });
    expect(off.status).toBe(200);
    const res = await request(app).post("/api/auth/login").set("X-DiceLogin-Client", "desktop").send({ email: "acct@test.dev", password: "Passw0rd!" });
    expect(res.body.accessToken).toBeTruthy();
  });

  it("changing the password keeps this device and signs out the others", async () => {
    const other = await login("acct@test.dev", "Passw0rd!", "OTHER-PC");
    const bad = await as(s).post("/api/account/password", { currentPassword: "nope", newPassword: "NewPass1!" });
    expect(bad.status).toBe(400);

    const ok = await as(s).post("/api/account/password", { currentPassword: "Passw0rd!", newPassword: "NewPass1!" });
    expect(ok.status).toBe(200);
    expect((await as(s).get("/api/auth/me")).status).toBe(200);
    expect((await as(other).get("/api/auth/devices")).status).toBe(401);
    await login("acct@test.dev", "NewPass1!");
  });
});
