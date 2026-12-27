import { afterAll, beforeAll, describe, expect, it } from "vitest";
import net from "net";
import { Server, utils } from "ssh2";
import { ipApiOverSsh } from "./sshCheck.js";

// ssh2's own server: "alice"/"pw" may log in; a forwarded connection to ip-api.com gets a made-up answer
let port = 0;
let server: Server;
const asked: string[] = [];

beforeAll(async () => {
  server = new Server({ hostKeys: [utils.generateKeyPairSync("ed25519").private] }, (client) => {
    client.on("authentication", (ctx) => (ctx.method === "password" && ctx.username === "alice" && ctx.password === "pw" ? ctx.accept() : ctx.reject(["password"])));
    client.on("ready", () =>
      client.on("tcpip", (accept, _reject, info) => {
        const ch = accept();
        ch.on("data", (d: Buffer) => {
          asked.push(`${info.destIP}:${info.destPort} ${d.toString().split("\r\n")[0]}`);
          ch.end(`HTTP/1.0 200 OK\r\nContent-Type: application/json\r\n\r\n{"status":"success","query":"203.0.113.9","countryCode":"DE"}`);
        });
      }),
    );
    client.on("error", () => undefined);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  port = (server.address() as net.AddressInfo).port;
});
afterAll(() => server.close());

describe("SSH proxy check", () => {
  it("asks ip-api.com through the SSH connection", async () => {
    const data = await ipApiOverSsh({ host: "127.0.0.1", port, username: "alice", password: "pw" }, "/json/?fields=query");
    expect(data).toEqual({ status: "success", query: "203.0.113.9", countryCode: "DE" });
    expect(asked).toEqual(["ip-api.com:80 GET /json/?fields=query HTTP/1.0"]);
  });

  it("a wrong password says so", async () => {
    await expect(ipApiOverSsh({ host: "127.0.0.1", port, username: "alice", password: "x" }, "/")).rejects.toThrow(/refused the user name or password/);
  });
});
