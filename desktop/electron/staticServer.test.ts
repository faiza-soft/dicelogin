import fs from "fs";
import http from "http";
import os from "os";
import path from "path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { handler, resolveInRoot } from "./staticServer";

// The production UI server must never hand out a file outside out/ — not even from a folder
// next to it whose name starts the same ("out-old").

const base = fs.mkdtempSync(path.join(os.tmpdir(), "dl-static-"));
const root = path.join(base, "out");
let server: http.Server;
let port = 0;

const get = (p: string) =>
  new Promise<{ status: number; body: string }>((resolve, reject) => {
    // raw path: http.get would not clean up "..", like a real attacker's request
    const req = http.request({ host: "127.0.0.1", port, path: p, method: "GET" }, (res) => {
      let body = "";
      res.on("data", (c) => (body += c));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.on("error", reject);
    req.end();
  });

beforeAll(async () => {
  fs.mkdirSync(path.join(root, "dashboard"), { recursive: true });
  fs.writeFileSync(path.join(root, "index.html"), "home");
  fs.writeFileSync(path.join(root, "404.html"), "missing");
  fs.writeFileSync(path.join(root, "dashboard", "index.html"), "dash");
  fs.mkdirSync(path.join(base, "out-old"));
  fs.writeFileSync(path.join(base, "out-old", "secret.txt"), "secret");
  fs.writeFileSync(path.join(base, "secret.txt"), "secret");
  server = http.createServer(handler(root));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  port = (server.address() as { port: number }).port;
});

afterAll(() => {
  server.close();
  fs.rmSync(base, { recursive: true, force: true });
});

describe("static UI server", () => {
  it("serves pages inside out/", async () => {
    expect(await get("/")).toMatchObject({ status: 200, body: "home" });
    expect(await get("/dashboard/")).toMatchObject({ status: 200, body: "dash" });
    expect(await get("/nope")).toMatchObject({ status: 404, body: "missing" });
  });

  it("never leaves out/, also not into a folder with the same start", async () => {
    for (const p of ["/../out-old/secret.txt", "/%2e%2e/out-old/secret.txt", "/..%2fout-old%2fsecret.txt", "/%2e%2e%2fsecret.txt", "/..%5csecret.txt", "/..%5cout-old%5csecret.txt"]) {
      const r = await get(p);
      expect(r.body, p).not.toBe("secret");
    }
  });

  it("resolveInRoot keeps every path inside", () => {
    expect(resolveInRoot(root, "/dashboard/index.html")).toBe(path.join(root, "dashboard", "index.html"));
    expect(resolveInRoot(root, "/")).toBe(root);
    expect(resolveInRoot(root, "/../out-old/secret.txt")).toBeNull();
    expect(resolveInRoot(root, "/a/../../secret.txt")).toBeNull();
    expect(resolveInRoot(root, "/x\0.html")).toBeNull();
    expect(resolveInRoot(root, "/..file.txt")).toBe(path.join(root, "..file.txt"));
  });
});
