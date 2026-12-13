import { beforeAll, describe, expect, it } from "vitest";
import { app, as, createUser, hasTestDb, login, prisma, request, resetDb } from "./helpers.js";

describe.skipIf(!hasTestDb)("auth, refresh tokens and signed-in devices", () => {
  beforeAll(async () => {
    await resetDb();
    await createUser("alice@test.dev");
  });

  it("rejects a wrong password with the same message as an unknown email", async () => {
    const wrong = await request(app).post("/api/auth/login").send({ email: "alice@test.dev", password: "nope" });
    const unknown = await request(app).post("/api/auth/login").send({ email: "nobody@test.dev", password: "nope" });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.message).toBe(unknown.body.message);
  });

  it("browser login uses httpOnly cookies and never puts tokens in the body", async () => {
    const res = await request(app).post("/api/auth/login").send({ email: "alice@test.dev", password: "Passw0rd!" });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeUndefined();
    const cookies = ([] as string[]).concat(res.headers["set-cookie"] ?? []);
    expect(cookies.some((c) => c.startsWith("accessToken=") && /HttpOnly/i.test(c))).toBe(true);
  });

  it("Keep me signed in: on, the cookies last 30 days; off, they end with the browser — and a refresh keeps that", async () => {
    const cookiesOf = (res: { headers: Record<string, unknown> }) => ([] as string[]).concat((res.headers["set-cookie"] as string[]) ?? []);
    const refreshCookie = (res: { headers: Record<string, unknown> }) => cookiesOf(res).find((c) => c.startsWith("refreshToken="))!;

    const stay = await request(app).post("/api/auth/login").send({ email: "alice@test.dev", password: "Passw0rd!", remember: true });
    expect(refreshCookie(stay)).toMatch(/Max-Age=2592000/);

    const agent = request.agent(app);
    const once = await agent.post("/api/auth/login").send({ email: "alice@test.dev", password: "Passw0rd!", remember: false });
    expect(once.status).toBe(200);
    expect(refreshCookie(once)).not.toMatch(/Max-Age|Expires/i);
    expect(cookiesOf(once).some((c) => c.startsWith("sessionOnly=1"))).toBe(true);
    const refreshed = await agent.post("/api/auth/refresh").send({});
    expect(refreshed.status).toBe(200);
    expect(refreshCookie(refreshed)).not.toMatch(/Max-Age|Expires/i);
  });

  it("desktop login returns tokens; /me works with the Bearer token", async () => {
    const s = await login("alice@test.dev");
    const me = await as(s).get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe("alice@test.dev");
  });

  it("refresh rotates the token, and reusing an old one revokes the whole family", async () => {
    const s = await login("alice@test.dev");
    const r1 = await request(app).post("/api/auth/refresh").set("X-DiceLogin-Client", "desktop").send({ refreshToken: s.refreshToken });
    expect(r1.status).toBe(200);
    expect(r1.body.refreshToken).not.toBe(s.refreshToken);

    // the old one again (stolen?) → refused, and the new one dies with it
    const reuse = await request(app).post("/api/auth/refresh").set("X-DiceLogin-Client", "desktop").send({ refreshToken: s.refreshToken });
    expect(reuse.status).toBe(401);
    const after = await request(app).post("/api/auth/refresh").set("X-DiceLogin-Client", "desktop").send({ refreshToken: r1.body.refreshToken });
    expect(after.status).toBe(401);
  });

  it("refresh tokens are stored hashed, never in plain text", async () => {
    const s = await login("alice@test.dev");
    const stored = await prisma.refreshToken.findMany({ select: { tokenHash: true } });
    expect(stored.some((t) => t.tokenHash === s.refreshToken)).toBe(false);
  });

  it("lists devices with the current one marked, and signs one out immediately", async () => {
    await resetDb();
    await createUser("bob@test.dev");
    const office = await login("bob@test.dev", undefined, "OFFICE-PC");
    const home = await login("bob@test.dev", undefined, "HOME-LAPTOP");

    const list = await as(office).get("/api/auth/devices");
    expect(list.body.devices.map((d: { name: string; current: boolean }) => [d.name, d.current]).sort()).toEqual([
      ["HOME-LAPTOP", false],
      ["OFFICE-PC", true],
    ]);

    const homeId = list.body.devices.find((d: { name: string }) => d.name === "HOME-LAPTOP").id;
    expect((await as(office).post(`/api/auth/devices/${homeId}/sign-out`)).status).toBe(200);

    // access token (still unexpired) is refused at once; refresh too
    expect((await as(home).get("/api/profiles")).status).toBe(401);
    expect((await request(app).post("/api/auth/refresh").send({ refreshToken: home.refreshToken })).status).toBe(401);
    expect((await as(office).get("/api/profiles")).status).toBe(200);
  });

  it("sign out all other devices keeps only this one", async () => {
    const a = await login("bob@test.dev", undefined, "A");
    const b = await login("bob@test.dev", undefined, "B");
    await as(a).post("/api/auth/devices/sign-out-others");
    expect((await as(b).get("/api/profiles")).status).toBe(401);
    const left = await as(a).get("/api/auth/devices");
    expect(left.body.devices.map((d: { name: string }) => d.name)).toEqual(["A"]);
  });

  it("signing in again on the same computer replaces its old session instead of piling up", async () => {
    const first = await login("bob@test.dev", undefined, "SAME-PC");
    const second = await login("bob@test.dev", undefined, "SAME-PC");
    expect((await as(first).get("/api/profiles")).status).toBe(401);
    const names = (await as(second).get("/api/auth/devices")).body.devices.map((d: { name: string }) => d.name);
    expect(names.filter((n: string) => n === "SAME-PC")).toHaveLength(1);
  });

  it("logout ends this device", async () => {
    const s = await login("bob@test.dev", undefined, "C");
    await request(app).post("/api/auth/logout").set("X-DiceLogin-Client", "desktop").send({ refreshToken: s.refreshToken });
    expect((await as(s).get("/api/profiles")).status).toBe(401);
  });
});
