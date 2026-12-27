import { afterAll, beforeAll, describe, expect, it } from "vitest";
import net from "net";
import { Server, utils } from "ssh2";
import { tunnelTo } from "./proxyTunnel";
import http from "http";
import { chooseUpstream, openUpstream, startProfileProxy } from "./profileProxy";
import { normalizeKey, sshConfig, startSshBridge } from "./sshTunnel";

// A real SSH server (ssh2's own) that allows "alice"/"pw" and forwards to any port on this computer
let sshPort = 0;
let echoPort = 0;
const servers: { close: () => void }[] = [];

beforeAll(async () => {
  const echo = net.createServer((s) => s.on("data", (d) => s.write(`echo:${d}`)));
  await new Promise<void>((r) => echo.listen(0, "127.0.0.1", r));
  echoPort = (echo.address() as net.AddressInfo).port;
  servers.push(echo);

  const hostKey = utils.generateKeyPairSync("ed25519").private;
  const ssh = new Server({ hostKeys: [hostKey] }, (client) => {
    client.on("authentication", (ctx) => {
      if (ctx.method === "password" && ctx.username === "alice" && ctx.password === "pw") ctx.accept();
      else ctx.reject(["password"]);
    });
    client.on("ready", () => {
      client.on("tcpip", (accept, reject, info) => {
        // a name only the SSH server knows: answers a plain HTTP page
        if (info.destIP === "only-remote.test") {
          const ch = accept();
          ch.once("data", () => ch.end("HTTP/1.1 200 OK\r\nContent-Length: 6\r\nConnection: close\r\n\r\nremote"));
          return;
        }
        const out = net.connect(info.destPort, info.destIP === "localhost" ? "127.0.0.1" : info.destIP, () => {
          const ch = accept();
          ch.pipe(out).pipe(ch);
        });
        out.on("error", () => reject());
      });
    });
    client.on("error", () => undefined);
  });
  await new Promise<void>((r) => ssh.listen(0, "127.0.0.1", r));
  sshPort = (ssh.address() as net.AddressInfo).port;
  servers.push(ssh);
});

afterAll(() => {
  for (const s of servers) s.close();
});

const talk = async (proxy: { type: string; host: string; port: number; username: string | null; password: string | null }) => {
  const s = await tunnelTo(proxy, "127.0.0.1", echoPort, 5000);
  const answer = new Promise<string>((r) => s.once("data", (d) => r(String(d))));
  s.write("hi");
  const text = await answer;
  s.destroy();
  return text;
};

describe("SSH proxy", () => {
  it("connections go through the SSH server via the local SOCKS5 bridge", async () => {
    const bridge = await startSshBridge({ host: "127.0.0.1", port: sshPort, username: "alice", password: "pw" });
    expect(bridge.upstream).toMatchObject({ type: "socks5", host: "127.0.0.1" });
    expect(await talk(bridge.upstream)).toBe("echo:hi");
    expect(await talk(bridge.upstream)).toBe("echo:hi");
    await bridge.close();
    await expect(talk(bridge.upstream)).rejects.toThrow();
  });

  it("a browser's plain http:// request through the profile's proxy reaches a name only the SSH server knows", async () => {
    const opened = await openUpstream({ type: "ssh", host: "127.0.0.1", port: sshPort, username: "alice", password: "pw" });
    const local = await startProfileProxy(opened.upstream, opened.close);
    const { port } = new URL(local.url);
    const body = await new Promise<string>((resolve, reject) => {
      const req = http.request({ host: "127.0.0.1", port: Number(port), path: "http://only-remote.test/x", headers: { Host: "only-remote.test" } }, (res) => {
        let b = "";
        res.on("data", (d) => (b += d));
        res.on("end", () => resolve(b));
      });
      req.on("error", reject);
      req.end();
    });
    expect(body).toBe("remote");
    await local.close();
  });

  it("a wrong password or a server that isn't there says so", async () => {
    await expect(startSshBridge({ host: "127.0.0.1", port: sshPort, username: "alice", password: "nope" })).rejects.toThrow(/refused the user name or password/);
    const closed = net.createServer();
    await new Promise<void>((r) => closed.listen(0, "127.0.0.1", r));
    const deadPort = (closed.address() as net.AddressInfo).port;
    await new Promise<void>((r) => closed.close(() => r()));
    await expect(startSshBridge({ host: "127.0.0.1", port: deadPort, username: "a", password: "b" })).rejects.toThrow(/SSH/);
  });

  it("a profile's SSH proxy opens as a bridge; one that can't log in doesn't open", async () => {
    const opened = await openUpstream({ type: "ssh", host: "127.0.0.1", port: sshPort, username: "alice", password: "pw", name: "My SSH" });
    expect(opened.upstream).toMatchObject({ type: "socks5", name: "My SSH" });
    expect(await talk(opened.upstream)).toBe("echo:hi");
    await opened.close();

    const chosen = await chooseUpstream({ type: "ssh", host: "127.0.0.1", port: sshPort, username: "alice", password: "pw" }, []);
    expect(await talk(chosen.upstream)).toBe("echo:hi");
    await chosen.close();
    await expect(chooseUpstream({ type: "ssh", host: "127.0.0.1", port: sshPort, username: "alice", password: "nope" }, [])).rejects.toThrow(/refused/);
  });

  it("an SSH proxy that can't be opened is skipped for a backup", async () => {
    const bad = { type: "ssh", host: "127.0.0.1", port: sshPort, username: "alice", password: "nope" };
    const spare = { type: "socks5", host: "127.0.0.1", port: 1, username: null, password: null, name: "Spare" };
    const opened: string[] = [];
    // the backup "answers" because proxyAnswers is given a stand-in that opens it as a working bridge
    const bridge = await startSshBridge({ host: "127.0.0.1", port: sshPort, username: "alice", password: "pw" });
    const r = await chooseUpstream(bad, [spare], async (u) => {
      opened.push(u.type);
      if (u.type === "ssh") return openUpstream(u);
      return { upstream: bridge.upstream, close: bridge.close };
    }).catch((e: Error) => e);
    expect(opened).toEqual(["ssh", "socks5"]);
    // proxyAnswers asks www.gstatic.com through the bridge — without internet it doesn't answer, which is fine here
    if (!(r instanceof Error)) expect(r.warning).toContain("Spare");
    await bridge.close();
  });

  it("a private key in the password field is used as the key", () => {
    const key = utils.generateKeyPairSync("ed25519").private;
    expect(sshConfig({ host: "h", port: 22, username: null, password: key })).toMatchObject({ username: "root", privateKey: key });
    expect(sshConfig({ host: "h", port: 22, username: "u", password: "pw" })).toMatchObject({ username: "u", password: "pw" });
    // pasted into a one-line box: the line breaks are gone, and the key still reads
    const flat = key.replace(/\r?\n/g, "");
    const restored = String(sshConfig({ host: "h", port: 22, username: null, password: flat }).privateKey);
    expect(utils.parseKey(restored)).not.toBeInstanceOf(Error);
    expect(normalizeKey(key).replace(/\s+/g, "")).toBe(key.replace(/\s+/g, ""));
  });
});
