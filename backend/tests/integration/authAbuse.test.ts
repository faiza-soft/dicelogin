import crypto from "crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";

// no real email in tests: record who got what
const sent = vi.hoisted(() => [] as { to: string; kind: string }[]);
vi.mock("../../src/shared/utils/sendEmail.js", async (orig) => ({
  ...(await orig<object>()),
  sendEmail: async (to: string, _otp: string, purpose = "signup") => void sent.push({ to, kind: purpose }),
  sendAccountExistsEmail: async (to: string) => void sent.push({ to, kind: "exists" }),
  sendSecurityEmail: async () => undefined,
}));

const { app, createUser, hasTestDb, login, prisma, request, resetDb } = await import("./helpers.js");

const sha = (v: string) => crypto.createHash("sha256").update(v).digest("hex");
const setCode = (email: string, code: string) => prisma.user.update({ where: { email }, data: { otp: sha(code) } });

describe.skipIf(!hasTestDb)("sign-up, reset and sign-in can't be abused", () => {
  beforeAll(async () => {
    await resetDb();
  });

  it("an existing account gets no sign-up code — and the sign-up step can't replace its password", async () => {
    await createUser("has-account@test.dev");
    await prisma.user.update({ where: { email: "has-account@test.dev" }, data: { twoFactorSecret: "x", twoFactorEnabledAt: new Date() } });

    const res = await request(app).post("/api/auth/send-otp").send({ email: "has-account@test.dev" });
    expect(res.status).toBe(200); // same answer as for a new address
    expect(sent.filter((s) => s.to === "has-account@test.dev").map((s) => s.kind)).toEqual(["exists"]);
    const u = await prisma.user.findUniqueOrThrow({ where: { email: "has-account@test.dev" } });
    expect(u.otp).toBeNull();

    // even with a sign-up code planted, a verified account can't be "signed up" again
    await prisma.user.update({ where: { email: "has-account@test.dev" }, data: { otp: sha("123456"), otpPurpose: "signup", otpExpiresAt: new Date(Date.now() + 60_000) } });
    const v = await request(app).post("/api/auth/verify-signup").send({ email: "has-account@test.dev", otp: "123456", password: "Hijacked1" });
    expect(v.status).toBe(400);
    expect(v.headers["set-cookie"]).toBeUndefined();
    await login("has-account@test.dev"); // the old password still works
  });

  it("a new address still signs up", async () => {
    expect((await request(app).post("/api/auth/send-otp").send({ email: "new@test.dev" })).status).toBe(200);
    expect(sent.at(-1)).toEqual({ to: "new@test.dev", kind: "signup" });
    await setCode("new@test.dev", "246810");
    const v = await request(app).post("/api/auth/verify-signup").send({ email: "new@test.dev", otp: "246810", password: "Passw0rd!" });
    expect(v.status).toBe(200);
  });

  it("asking for a new code doesn't reset the wrong-code count", async () => {
    await createUser("reset@test.dev");
    expect((await request(app).post("/api/auth/password/forgot").send({ email: "reset@test.dev" })).status).toBe(200);
    for (let i = 0; i < 4; i++) {
      const r = await request(app).post("/api/auth/password/reset").send({ email: "reset@test.dev", otp: "000000", password: "Another1" });
      expect(r.status).toBe(400);
    }
    // a new code (past the one-a-minute limit) keeps the 4 wrong tries
    await prisma.user.update({ where: { email: "reset@test.dev" }, data: { otp: sha("111111"), otpExpiresAt: new Date(Date.now() + 60_000) } });
    const fifth = await request(app).post("/api/auth/password/reset").send({ email: "reset@test.dev", otp: "000000", password: "Another1" });
    expect(fifth.status).toBe(429);
    expect(fifth.body.error.code).toBe("OTP_LOCKED");
  });

  it("codes: one a minute per email, whether or not it has an account", async () => {
    const a = await request(app).post("/api/auth/password/forgot").send({ email: "nobody@test.dev" });
    const b = await request(app).post("/api/auth/password/forgot").send({ email: "nobody@test.dev" });
    expect([a.status, b.status]).toEqual([200, 429]);
    expect(b.body.error.code).toBe("RATE_LIMITED");
    const c = await request(app).post("/api/auth/send-otp").send({ email: "has-account@test.dev" });
    expect(c.status).toBe(429); // its first send was in the first test
  });

  it("wrong passwords: 10 per email, then 429 — even the right password waits", async () => {
    await createUser("guess@test.dev");
    for (let i = 0; i < 10; i++) {
      expect((await request(app).post("/api/auth/login").send({ email: "guess@test.dev", password: `wrong-${i}` })).status).toBe(401);
    }
    const blocked = await request(app).post("/api/auth/login").send({ email: "guess@test.dev", password: "Passw0rd!" });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("RATE_LIMITED");
    // other accounts from the same computer still sign in
    await login("has-account@test.dev");
  });
});
