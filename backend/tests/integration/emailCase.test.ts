import crypto from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const sent = vi.hoisted(() => [] as string[]);
vi.mock("../../src/shared/utils/sendEmail.js", async (orig) => ({
  ...(await orig<object>()),
  sendEmail: async (to: string, _otp: string, purpose = "signup") => void sent.push(`${purpose} ${to}`),
  sendAccountExistsEmail: async (to: string) => void sent.push(`exists ${to}`),
  sendSecurityEmail: async () => undefined,
}));

import { app, createUser, hasTestDb, prisma, request, resetDb } from "./helpers.js";
import { sendOtpService } from "../../src/modules/auth/auth.service.js";

const post = (path: string, body: object) => request(app).post(`/api/auth/${path}`).set("X-DiceLogin-Client", "desktop").send(body);
const signIn = async (email: string, password = "Passw0rd!") => (await post("login", { email, password })).status;
const code = (id: string) => prisma.user.update({ where: { id }, data: { otp: crypto.createHash("sha256").update("135790").digest("hex") } });

describe.skipIf(!hasTestDb)("emails in capitals or small letters", () => {
  beforeEach(async () => {
    await resetDb();
    sent.length = 0;
  });

  it("signs in however the email is written, but only with the same email", async () => {
    await createUser("joy_saha@test.dev");
    await createUser("Big@Test.dev");
    for (const e of ["joy_saha@test.dev", "Joy_Saha@test.dev", "JOY_SAHA@TEST.DEV", "big@test.dev", "BIG@TEST.DEV", "Big@Test.dev"]) expect(await signIn(e), e).toBe(200);
    for (const e of ["joyxsaha@test.dev", "joy%@test.dev", "%", "joy@test.dev", "joy_saha@test.de"]) expect(await signIn(e), e).toBe(401);
    expect(await signIn("JOY_SAHA@test.dev", "wrong-password")).toBe(401);
  });

  it("signing up in capitals keeps one account, in small letters", async () => {
    expect((await post("send-otp", { email: "New@Test.dev" })).status).toBe(200);
    // one code a minute per email, capitals or not
    expect((await post("send-otp", { email: "NEW@test.dev" })).status).toBe(429);
    await sendOtpService("NEW@test.dev"); // (past that limit)
    const [user, ...more] = await prisma.user.findMany();
    expect(more).toEqual([]);
    expect(user.email).toBe("new@test.dev");
    await code(user.id);
    expect((await post("verify-signup", { email: "nEw@test.dev", otp: "135790", password: "Passw0rd!" })).status).toBe(200);
    // it exists now: no second account
    await sendOtpService("NEW@TEST.DEV");
    expect(await prisma.user.count()).toBe(1);
    expect(sent.at(-1)).toBe("exists new@test.dev");
  });

  it("resets the password however the email is written; the code goes to the account's own address", async () => {
    await createUser("Joy@Test.dev");
    expect((await post("password/forgot", { email: "joy@test.dev" })).status).toBe(200);
    expect(sent).toEqual(["reset Joy@Test.dev"]);
    await code((await prisma.user.findFirstOrThrow()).id);
    expect((await post("password/reset", { email: "JOY@test.dev", otp: "135790", password: "N3wPassw0rd!" })).status).toBe(200);
    expect(await signIn("joy@test.dev", "N3wPassw0rd!")).toBe(200);
  });

  it("two accounts from before that differ only in capitals both keep working", async () => {
    await createUser("ann@test.dev", "First-pass-1");
    await createUser("Ann@test.dev", "Second-pass-2");
    await prisma.user.create({ data: { email: "ANN@test.dev", password: "" } }); // never finished signing up
    expect(await signIn("ann@test.dev", "First-pass-1")).toBe(200);
    expect(await signIn("Ann@test.dev", "Second-pass-2")).toBe(200);
    expect(await signIn("ANN@test.dev", "First-pass-1")).toBe(200);
  });
});
