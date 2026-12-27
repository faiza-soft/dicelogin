// SSH as a proxy: one SSH connection per open profile, and a small SOCKS5 server on 127.0.0.1 that sends each
// connection through it (like `ssh -D`). Everything else — the profile's local proxy, geo lookups, traffic —
// sees an ordinary SOCKS5 proxy. The password field may hold a private key (OpenSSH / PEM text) instead.
import net from "net";
import { Client, type ConnectConfig } from "ssh2";

export type SshProxy = { host: string; port: number; username: string | null; password: string | null };
export type SshBridge = {
  upstream: { type: "socks5"; host: string; port: number; username: null; password: null };
  close: () => Promise<void>;
};

const isPrivateKey = (s: string | null) => !!s && /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(s);

/** A key pasted into a one-line password box loses its line breaks — put them back (64 characters a line) */
export const normalizeKey = (text: string) => {
  const m = text.trim().match(/^(-----BEGIN [A-Z ]*PRIVATE KEY-----)\s*([\s\S]*?)\s*(-----END [A-Z ]*PRIVATE KEY-----)$/);
  if (!m) return text;
  const body = m[2].replace(/\s+/g, "");
  return `${m[1]}\n${body.match(/.{1,64}/g)?.join("\n") ?? ""}\n${m[3]}\n`;
};

/** The SSH login, from the proxy's user and password (or private key) */
export const sshConfig = (p: SshProxy, timeoutMs = 15_000): ConnectConfig => ({
  host: p.host,
  port: p.port,
  username: p.username || "root",
  ...(isPrivateKey(p.password) ? { privateKey: normalizeKey(p.password!) } : { password: p.password ?? "" }),
  readyTimeout: timeoutMs,
  keepaliveInterval: 20_000,
  keepaliveCountMax: 3,
  // like a proxy, the server isn't pinned to a known key
  hostVerifier: () => true,
});

/** SOCKS5 (no auth, CONNECT only) → where the client wants to go */
const readSocksRequest = (s: net.Socket) =>
  new Promise<{ host: string; port: number }>((resolve, reject) => {
    let buf = Buffer.alloc(0);
    let greeted = false;
    const fail = (why: string) => {
      s.off("data", onData);
      reject(new Error(why));
    };
    const onData = (chunk: Buffer) => {
      buf = Buffer.concat([buf, chunk]);
      if (!greeted) {
        if (buf.length < 2) return;
        if (buf[0] !== 5) return fail("Not SOCKS5");
        const n = buf[1];
        if (buf.length < 2 + n) return;
        buf = buf.subarray(2 + n);
        greeted = true;
        s.write(Buffer.from([5, 0])); // no password: only this computer can reach 127.0.0.1
      }
      if (buf.length < 5) return;
      if (buf[0] !== 5 || buf[1] !== 1) return fail("Only CONNECT");
      const atyp = buf[3];
      let host: string;
      let at: number;
      if (atyp === 1) {
        if (buf.length < 10) return;
        host = [...buf.subarray(4, 8)].join(".");
        at = 8;
      } else if (atyp === 3) {
        const len = buf[4];
        if (buf.length < 5 + len + 2) return;
        host = buf.toString("utf8", 5, 5 + len);
        at = 5 + len;
      } else if (atyp === 4) {
        if (buf.length < 22) return;
        host = (buf.subarray(4, 20).toString("hex").match(/.{4}/g) ?? []).join(":");
        at = 20;
      } else return fail("Unknown address type");
      s.off("data", onData);
      const rest = buf.subarray(at + 2);
      if (rest.length) s.unshift(rest);
      resolve({ host, port: buf.readUInt16BE(at) });
    };
    s.on("data", onData);
  });

const reply = (s: net.Socket, code: number) => s.write(Buffer.from([5, code, 0, 1, 0, 0, 0, 0, 0, 0]));

/** Log in over SSH and open the local SOCKS5 server; rejects when the server can't be reached or refuses the login */
export const startSshBridge = (p: SshProxy, timeoutMs = 15_000): Promise<SshBridge> =>
  new Promise((resolve, reject) => {
    const ssh = new Client();
    let ready = false;
    const sockets = new Set<net.Socket>();
    const server = net.createServer((s) => {
      sockets.add(s);
      s.on("close", () => sockets.delete(s));
      s.on("error", () => s.destroy());
      readSocksRequest(s).then(
        ({ host, port }) =>
          ssh.forwardOut("127.0.0.1", 0, host, port, (err, stream) => {
            if (err || s.destroyed) {
              if (!s.destroyed) reply(s, 5);
              s.destroy();
              stream?.close();
              return;
            }
            reply(s, 0);
            s.pipe(stream).pipe(s);
            stream.on("error", () => s.destroy());
            s.on("close", () => stream.close());
          }),
        () => s.destroy(),
      );
    });
    const close = () =>
      new Promise<void>((done) => {
        for (const s of sockets) s.destroy();
        ssh.end();
        if (server.listening) server.close(() => done());
        else done();
      });

    ssh.on("ready", () => {
      ready = true;
      server.listen(0, "127.0.0.1", () => {
        const { port } = server.address() as net.AddressInfo;
        resolve({ upstream: { type: "socks5", host: "127.0.0.1", port, username: null, password: null }, close });
      });
    });
    ssh.on("error", (err) => {
      if (!ready) {
        const msg = /authentication/i.test(err.message)
          ? "The SSH server refused the user name or password."
          : /timed out|ETIMEDOUT/i.test(err.message)
            ? "The SSH server did not answer."
            : `SSH: ${err.message}`;
        void close().then(() => reject(new Error(msg)));
      }
    });
    // the SSH connection dropped: close the local server so the browser sees the proxy as gone
    ssh.on("close", () => void close());
    try {
      ssh.connect(sshConfig(p, timeoutMs));
    } catch (err) {
      reject(new Error(`SSH: ${(err as Error).message}`));
    }
  });
