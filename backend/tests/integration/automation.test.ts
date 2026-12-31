import fs from "fs";
import http from "http";
import type { AddressInfo } from "net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app, as, baseProfile, createUser, givePlan, hasTestDb, login, prisma, request, resetDb, type Session } from "./helpers.js";
import { clearSettingsCache } from "../../src/modules/system/settings.js";
import { isPrivateAddress, sign } from "../../src/modules/automation/webhook.service.js";

const v1 = (key: string) => {
  const h = (r: request.Test) => r.set("Authorization", `Bearer ${key}`);
  return {
    get: (url: string) => h(request(app).get(`/api/v1${url}`)),
    post: (url: string, body?: object) => h(request(app).post(`/api/v1${url}`)).send(body ?? {}),
    patch: (url: string, body?: object) => h(request(app).patch(`/api/v1${url}`)).send(body ?? {}),
    delete: (url: string) => h(request(app).delete(`/api/v1${url}`)),
  };
};

// a local receiver for webhooks
type Got = { headers: http.IncomingHttpHeaders; body: string };
const received: Got[] = [];
let receiver: http.Server;
let hookUrl = "";
const waitFor = async (pred: () => boolean, ms = 3000) => {
  const end = Date.now() + ms;
  while (!pred() && Date.now() < end) await new Promise((r) => setTimeout(r, 25));
  return pred();
};

describe("SSRF guard", () => {
  it.each([
    ["10.1.2.3", true],
    ["127.0.0.1", true],
    ["169.254.169.254", true],
    ["172.20.0.1", true],
    ["192.168.1.1", true],
    ["100.64.0.1", true],
    ["::1", true],
    ["fd00::1", true],
    ["::ffff:10.0.0.1", true],
    ["8.8.8.8", false],
    ["2606:4700::1111", false],
  ])("%s private=%s", (ip, want) => {
    expect(isPrivateAddress(ip)).toBe(want);
  });
});

describe.skipIf(!hasTestDb)("automation platform (P5)", () => {
  let owner: Session;
  let free: Session;
  let OWNER = "";
  let readKey = "";
  let fullKey = "";
  let fullKeyId = "";
  let secret = "";

  beforeAll(async () => {
    await resetDb();
    await createUser("owner@test.dev");
    await givePlan("owner@test.dev", "business");
    await createUser("free@test.dev");
    owner = await login("owner@test.dev");
    free = await login("free@test.dev");
    OWNER = (await prisma.user.findUniqueOrThrow({ where: { email: "owner@test.dev" } })).id;

    receiver = http.createServer((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        received.push({ headers: req.headers, body });
        res.writeHead(req.url === "/fail" ? 500 : 200).end("ok");
      });
    });
    await new Promise<void>((r) => receiver.listen(0, "127.0.0.1", r));
    hookUrl = `http://127.0.0.1:${(receiver.address() as AddressInfo).port}/hook`;
  });
  afterAll(() => {
    receiver?.close();
    delete process.env.WEBHOOK_ALLOW_PRIVATE;
  });

  // ─── API keys ───
  it("a plan without the API gets no keys (after the launch offer)", async () => {
    await prisma.systemSetting.update({ where: { key: "launchPromo" }, data: { value: { until: null } } });
    clearSettingsCache();
    await prisma.plan.update({ where: { id: "free" }, data: { apiRpm: 0 } });
    try {
      const res = await as(free).post("/api/api-keys", { name: "x", scopes: ["profiles:read"] });
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("PLAN_NO_API");
    } finally {
      await prisma.plan.update({ where: { id: "free" }, data: { apiRpm: 30 } });
      await prisma.systemSetting.update({ where: { key: "launchPromo" }, data: { value: { until: "2099-01-01T00:00:00.000Z" } } });
      clearSettingsCache();
    }
  });

  it("creates keys, shows the full key only once and stores only a hash", async () => {
    const r1 = await as(owner).post("/api/api-keys", { name: "Reader", scopes: ["profiles:read"] });
    expect(r1.status).toBe(201);
    readKey = r1.body.key;
    expect(readKey).toMatch(/^dl_live_/);
    const r2 = await as(owner).post("/api/api-keys", {
      name: "Robot",
      scopes: ["profiles:read", "profiles:write", "groups:read", "groups:write", "proxies:read", "launch", "webhooks"],
    });
    fullKey = r2.body.key;
    fullKeyId = r2.body.apiKey.id;

    const list = await as(owner).get("/api/api-keys");
    expect(list.body.keys.map((k: { name: string }) => k.name).sort()).toEqual(["Reader", "Robot"]);
    expect(JSON.stringify(list.body)).not.toContain(fullKey);
    const row = await prisma.apiKey.findUniqueOrThrow({ where: { id: fullKeyId } });
    expect(row.hash).not.toContain(fullKey.slice(8));
    expect(fullKey.startsWith(row.prefix)).toBe(true);
  });

  it("v1 only takes API keys — not a signed-in session", async () => {
    expect((await request(app).get("/api/v1/profiles")).body.error.code).toBe("API_KEY_REQUIRED");
    const withSession = await request(app).get("/api/v1/profiles").set("Authorization", `Bearer ${owner.accessToken}`);
    expect(withSession.status).toBe(401);
    expect((await v1("dl_live_" + "x".repeat(32)).get("/profiles")).body.error.code).toBe("INVALID_API_KEY");
  });

  it("permissions: a read key reads, can't write; a write key creates (and the audit log names the key)", async () => {
    expect((await v1(readKey).get("/profiles")).status).toBe(200);
    const denied = await v1(readKey).post("/profiles", { ...baseProfile, name: "nope" });
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe("MISSING_SCOPE");
    expect((await v1(readKey).get("/groups")).status).toBe(403);

    const created = await v1(fullKey).post("/profiles", { ...baseProfile, name: "From API" });
    expect(created.status).toBe(201);
    expect((await v1(fullKey).get(`/profiles/${created.body.profile.id}`)).body.profile.name).toBe("From API");
    expect((await v1(fullKey).post("/groups", { name: "API group" })).status).toBe(201);

    await new Promise((r) => setTimeout(r, 200));
    const log = await as(owner).get("/api/audit");
    expect(log.body.items.find((i: { action: string }) => i.action === "profile.create").actorEmail).toContain('API key "Robot"');
  });

  it("the X-DiceLogin-Workspace header can't move a key into another team", async () => {
    const other = await request(app)
      .get("/api/v1/profiles")
      .set("Authorization", `Bearer ${fullKey}`)
      .set("X-DiceLogin-Workspace", "someoneelse12345");
    expect(other.status).toBe(200);
  });

  it("creates profiles from only a name; many at once each get a real Chrome user agent for their version", async () => {
    const one = await v1(fullKey).post("/profiles", { name: "Only a name" });
    expect(one.status).toBe(201);
    expect(one.body.profile).toMatchObject({ name: "Only a name", os: "windows", osVersion: "11", browserType: "chromium" });
    expect(one.body.profile.userAgent).toMatch(new RegExp(`Windows NT 10\\.0.*Chrome/${one.body.profile.browserVersion}\\.`));

    const fox = await v1(fullKey).post("/profiles", { name: "Fox", os: { type: "mac" }, browser: { type: "firefox", version: 160 } });
    expect(fox.body.profile).toMatchObject({ os: "mac", osVersion: "15", browserType: "firefox", browserVersion: 160 });
    expect(fox.body.profile.userAgent).toContain("Firefox/160.0");

    const many = await v1(fullKey).post("/profiles/bulk-create", {
      settings: { tags: ["api"] },
      count: 3,
      namePattern: "API {n}",
      proxies: { mode: "list", list: "1.1.1.1:8080:u:p" },
    });
    expect(many.status).toBe(201);
    expect(many.body.created.map((c: { name: string }) => c.name)).toEqual(["API 1", "API 2", "API 3"]);
    const rows = await prisma.profile.findMany({ where: { name: { startsWith: "API " } }, select: { userAgent: true, browserVersion: true, tags: true } });
    expect(rows).toHaveLength(3);
    for (const r of rows) expect(r.userAgent).toContain(` Chrome/${r.browserVersion}.0.0.0 Safari/`);
    expect(rows.every((r) => r.tags.includes("api"))).toBe(true);
  });

  it("PATCH changes only what was sent; a new browser gets a matching user agent", async () => {
    const made = await v1(fullKey).post("/profiles", {
      name: "Keep me",
      tags: ["a"],
      tabs: ["https://example.com"],
      proxy: { setting: "custom", type: "socks5", host: "203.0.113.10", port: 1080, username: "u", password: "p" },
      fingerprint: { webrtc: "protect", timezone: "proxy", language: "proxy", location: "proxy" },
    });
    const P = made.body.profile.id;
    expect((await v1(fullKey).patch(`/profiles/${P}`, { remark: "hello", fingerprint: { webrtc: "default" } })).status).toBe(200);
    const after = (await v1(fullKey).get(`/profiles/${P}`)).body.profile;
    expect(after).toMatchObject({ name: "Keep me", remark: "hello", tags: ["a"], userAgent: made.body.profile.userAgent });
    expect(after.tabs.map((t: { url: string }) => t.url)).toEqual(["https://example.com"]);
    expect(after.proxy).toMatchObject({ host: "203.0.113.10", port: 1080, username: "u", password: "p" });
    expect(after.fingerprint).toMatchObject({ webrtc: "default", timezone: "proxy" });

    const fox = (await v1(fullKey).patch(`/profiles/${P}`, { browser: { type: "firefox" } })).body.profile;
    expect(fox.browserType).toBe("firefox");
    expect(fox.userAgent).toContain("Firefox/");
    expect(fox.name).toBe("Keep me");
    // null still clears
    expect((await v1(fullKey).patch(`/profiles/${P}`, { proxy: null })).body.profile.proxy).toBeNull();
  });

  it("the app's own reports (locks, opens, launch results) can't be sent with a key", async () => {
    const P = (await v1(fullKey).post("/profiles", { name: "No fakes" })).body.profile.id;
    for (const path of [`/profiles/${P}/launch-events`, `/profiles/${P}/lock`, `/profiles/${P}/opened`, "/profiles/locks/heartbeat"]) {
      expect((await v1(fullKey).post(path, { source: "app", result: "opened", deviceId: "abcdefgh12" })).status).toBe(404);
    }
    expect((await v1(fullKey).get(`/profiles/${P}/activity`)).body.items).toEqual([]);
  });

  it("rate limit per key from the plan", async () => {
    await prisma.plan.update({ where: { id: "business" }, data: { apiRpm: 3 } });
    try {
      const codes = [];
      for (let i = 0; i < 5; i++) codes.push((await v1(readKey).get("/profiles")).status);
      // the earlier requests this minute may already count — at least the last one is refused
      expect(codes.at(-1)).toBe(429);
      const last = await v1(readKey).get("/profiles");
      expect(last.headers["retry-after"]).toBeTruthy();
    } finally {
      await prisma.plan.update({ where: { id: "business" }, data: { apiRpm: 300 } });
    }
  });

  it("serves the OpenAPI description without a key", async () => {
    const spec = await request(app).get("/api/v1/openapi.json");
    expect(spec.status).toBe(200);
    expect(spec.body.openapi).toBe("3.1.0");
    expect(Object.keys(spec.body.paths)).toEqual(expect.arrayContaining(["/profiles", "/profiles/{id}/launch", "/webhooks"]));
  });

  it("the docs page lists every endpoint of the OpenAPI description, and the plans' real limits", async () => {
    const doc = fs.readFileSync(new URL("../../../frontend/content/docs/api.md", import.meta.url), "utf8");
    const { paths } = (await request(app).get("/api/v1/openapi.json")).body as { paths: Record<string, object> };
    // /flows/{id} and /schedules/{id} are described on the /flows and /schedules rows
    const missing = Object.keys(paths).filter((p) => !doc.includes(`\`${p}`) && !/^\/(flows|schedules)\/\{id\}$/.test(p));
    expect(missing).toEqual([]);
    const plans = await prisma.plan.findMany({ where: { id: { in: ["free", "pro", "business"] } }, select: { id: true, name: true, apiRpm: true } });
    for (const plan of plans) expect(doc).toContain(`${plan.name} ${plan.apiRpm}`);
  });

  it("trash, settings history and assigning a proxy work with a key", async () => {
    const id = (await v1(fullKey).post("/profiles", { name: "History" })).body.profile.id as string;
    await v1(fullKey).patch(`/profiles/${id}`, { name: "Renamed" });
    const { revisions } = (await v1(fullKey).get(`/profiles/${id}/revisions`)).body;
    expect(revisions).toHaveLength(1);
    expect((await v1(readKey).post(`/profiles/${id}/revisions/${revisions[0].id}/restore`)).status).toBe(403);
    expect((await v1(fullKey).post(`/profiles/${id}/revisions/${revisions[0].id}/restore`)).status).toBe(200);
    expect((await v1(fullKey).get(`/profiles/${id}`)).body.profile.name).toBe("History");

    const proxyKey = (await as(owner).post("/api/api-keys", { name: "Proxies", scopes: ["proxies:write"] })).body.key as string;
    const proxy = await v1(proxyKey).post("/proxies", { type: "http", host: "203.0.113.9", port: 8080 });
    const assigned = await v1(proxyKey).post(`/proxies/${proxy.body.proxy.id}/assign`, { profileIds: [id] });
    expect(assigned.body.assigned).toBe(1);

    await v1(fullKey).delete(`/profiles/${id}`);
    const inTrash = async () => (await v1(fullKey).get("/profiles/trash")).body.profiles.some((p: { id: string }) => p.id === id);
    expect(await inTrash()).toBe(true);
    expect((await v1(fullKey).post("/profiles/trash/restore", { ids: [id] })).body.restored).toBe(1);
    await v1(fullKey).delete(`/profiles/${id}`);
    // names only what really went: not an id that isn't in this account's trash
    expect((await v1(fullKey).post("/profiles/trash/purge", { ids: [id, "someone-elses-id"] })).body).toMatchObject({ purged: 1, ids: [id] });
    expect(await inTrash()).toBe(false);
  });

  // ─── Webhooks ───
  it("refuses private addresses", async () => {
    delete process.env.WEBHOOK_ALLOW_PRIVATE;
    const res = await v1(fullKey).post("/webhooks", { url: "http://127.0.0.1:9/x", events: ["profile.created"] });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_URL");
  });

  it("delivers signed events to the webhook URL", async () => {
    process.env.WEBHOOK_ALLOW_PRIVATE = "1";
    const res = await v1(fullKey).post("/webhooks", { url: hookUrl, events: ["profile.created", "profile.opened", "launch.failed"] });
    expect(res.status).toBe(201);
    secret = res.body.secret;
    expect(secret).toMatch(/^whsec_/);
    expect(JSON.stringify((await v1(fullKey).get("/webhooks")).body)).not.toContain(secret);

    received.length = 0;
    await as(owner).post("/api/profiles", { ...baseProfile, name: "Hooked" });
    expect(await waitFor(() => received.length > 0)).toBe(true);
    const got = received[0];
    expect(got.headers["x-dicelogin-event"]).toBe("profile.created");
    const body = JSON.parse(got.body);
    expect(body).toMatchObject({ event: "profile.created", workspaceId: OWNER, data: { profileName: "Hooked" } });
    const [, t, v] = /^t=(\d+),v1=([0-9a-f]+)$/.exec(String(got.headers["x-dicelogin-signature"]))!;
    expect(v).toBe(sign(secret, Number(t), got.body));
  });

  it("launch events: Activity, and profile.opened / launch.failed webhooks", async () => {
    const P = (await as(owner).post("/api/profiles", { ...baseProfile, name: "Runner" })).body.profile.id;
    await waitFor(() => received.length >= 2);
    received.length = 0;
    expect((await as(owner).post(`/api/profiles/${P}/launch-events`, { source: "local-api", result: "opened", deviceName: "PC-1", headless: true })).status).toBe(201);
    await as(owner).post(`/api/profiles/${P}/launch-events`, { source: "app", result: "failed", error: "Proxy did not answer" });
    await as(owner).post(`/api/profiles/${P}/launch-events`, { source: "app", result: "closed", durationMs: 60000 }); // not subscribed
    expect(await waitFor(() => received.length >= 2)).toBe(true);
    await new Promise((r) => setTimeout(r, 200));
    expect(received.map((r) => JSON.parse(r.body).event).sort()).toEqual(["launch.failed", "profile.opened"]);

    const act = await v1(fullKey).get(`/profiles/${P}/activity`);
    expect(act.body.items.map((i: { result: string }) => i.result)).toEqual(["closed", "failed", "opened"]);
    expect(act.body.items[2]).toMatchObject({ source: "local-api", headless: true, deviceName: "PC-1" });
    expect((await as(owner).post(`/api/profiles/${P}/launch-events`, { result: "exploded" })).status).toBe(400);
  });

  it("test ping and the delivery log; failures are logged", async () => {
    const hooks = (await v1(fullKey).get("/webhooks")).body.webhooks;
    const ping = await v1(fullKey).post(`/webhooks/${hooks[0].id}/test`);
    expect(ping.body.ok).toBe(true);
    const failing = (await v1(fullKey).post("/webhooks", { url: hookUrl.replace("/hook", "/fail"), events: ["profile.created"] })).body.webhook;
    const bad = await v1(fullKey).post(`/webhooks/${failing.id}/test`);
    expect(bad.body.ok).toBe(false);
    expect(bad.body.delivery).toMatchObject({ status: 500, ok: false });
    const log = await v1(fullKey).get(`/webhooks/${hooks[0].id}/deliveries`);
    expect(log.body.deliveries.length).toBeGreaterThanOrEqual(3);
    await v1(fullKey).delete(`/webhooks/${failing.id}`);
  });

  // ─── Remote launch ───
  it("sends launch commands to a connected app over the stream", async () => {
    const P = (await as(owner).post("/api/profiles", { ...baseProfile, name: "Remote" })).body.profile.id;
    expect((await v1(fullKey).post(`/profiles/${P}/launch`, {})).body.error.code).toBe("NO_DEVICE");

    const server = app.listen(0);
    const port = (server.address() as AddressInfo).port;
    const ctrl = new AbortController();
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/devices/stream?deviceId=pc1-aaaaaaaaaaaa&deviceName=OFFICE-PC`, {
        headers: { Authorization: `Bearer ${owner.accessToken}`, "X-DiceLogin-Client": "desktop" },
        signal: ctrl.signal,
      });
      expect(res.status).toBe(200);
      const reader = res.body!.getReader();
      const dec = new TextDecoder();
      let text = "";
      const readUntil = async (needle: string) => {
        while (!text.includes(needle)) {
          const { value, done } = await reader.read();
          if (done) break;
          text += dec.decode(value);
        }
        return text.includes(needle);
      };
      expect(await readUntil("event: ready")).toBe(true);

      expect((await v1(fullKey).get("/devices")).body.devices).toEqual([expect.objectContaining({ deviceId: "pc1-aaaaaaaaaaaa", deviceName: "OFFICE-PC" })]);
      const sent = await v1(fullKey).post(`/profiles/${P}/launch`, { headless: true });
      expect(sent.status).toBe(202);
      expect(sent.body.deviceName).toBe("OFFICE-PC");
      expect(await readUntil("event: command")).toBe(true);
      const cmd = JSON.parse(text.split("event: command\ndata: ")[1].split("\n")[0]);
      expect(cmd).toMatchObject({ type: "launch", profileId: P, headless: true });

      // a key without "launch" can't
      expect((await v1(readKey).post(`/profiles/${P}/launch`, {})).status).toBe(403);
    } finally {
      ctrl.abort();
      server.close();
    }
  });

  it("a web browser session can't open the remote-control stream", async () => {
    const res = await request(app).get("/api/devices/stream?deviceId=pc1-aaaaaaaaaaaa").set("Authorization", `Bearer ${owner.accessToken}`);
    expect(res.status).toBe(403);
  });

  it("revoked keys stop working at once", async () => {
    expect((await as(owner).delete(`/api/api-keys/${fullKeyId}`)).status).toBe(200);
    expect((await v1(fullKey).get("/profiles")).body.error.code).toBe("INVALID_API_KEY");
  });
});
