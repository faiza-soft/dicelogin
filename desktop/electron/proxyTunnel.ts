// A TCP connection to host:port through the profile's proxy — HTTP CONNECT or SOCKS5 (with or without a password).
// Used to ask an IP-location service from the proxy's address. No extra libraries.
import net from "net";

export type TunnelProxy = { type: string; host: string; port: number; username: string | null; password: string | null };

const connectTcp = (host: string, port: number, timeoutMs: number) =>
  new Promise<net.Socket>((resolve, reject) => {
    const s = net.connect({ host, port });
    const t = setTimeout(() => s.destroy(new Error("Proxy did not answer")), timeoutMs);
    s.once("connect", () => {
      clearTimeout(t);
      resolve(s);
    });
    s.once("error", (e) => {
      clearTimeout(t);
      reject(e);
    });
  });

/** Read until `enough(buffer)` is true */
const readUntil = (s: net.Socket, enough: (b: Buffer) => boolean, timeoutMs: number) =>
  new Promise<Buffer>((resolve, reject) => {
    let buf = Buffer.alloc(0);
    const t = setTimeout(() => done(new Error("Proxy did not answer")), timeoutMs);
    const onData = (c: Buffer) => {
      buf = Buffer.concat([buf, c]);
      if (enough(buf)) done(null);
    };
    const onEnd = () => done(new Error("Proxy closed the connection"));
    const done = (err: Error | null) => {
      clearTimeout(t);
      s.off("data", onData);
      s.off("end", onEnd);
      s.off("error", onErr);
      if (err) reject(err);
      else resolve(buf);
    };
    const onErr = (e: Error) => done(e);
    s.on("data", onData);
    s.once("end", onEnd);
    s.once("error", onErr);
  });

const httpConnect = async (p: TunnelProxy, host: string, port: number, timeoutMs: number) => {
  const s = await connectTcp(p.host, p.port, timeoutMs);
  const auth = p.username ? `Proxy-Authorization: Basic ${Buffer.from(`${p.username}:${p.password ?? ""}`).toString("base64")}\r\n` : "";
  s.write(`CONNECT ${host}:${port} HTTP/1.1\r\nHost: ${host}:${port}\r\n${auth}\r\n`);
  const head = await readUntil(s, (b) => b.includes("\r\n\r\n"), timeoutMs);
  const status = /^HTTP\/1\.[01] (\d{3})/.exec(head.toString("latin1"))?.[1];
  if (status !== "200") {
    s.destroy();
    throw new Error(status === "407" ? "Proxy password was refused" : `Proxy answered ${status ?? "badly"}`);
  }
  return s;
};

const socks5Connect = async (p: TunnelProxy, host: string, port: number, timeoutMs: number) => {
  const s = await connectTcp(p.host, p.port, timeoutMs);
  const fail = (msg: string) => {
    s.destroy();
    return new Error(msg);
  };
  const withAuth = !!p.username;
  s.write(Buffer.from(withAuth ? [5, 2, 0, 2] : [5, 1, 0]));
  const hello = await readUntil(s, (b) => b.length >= 2, timeoutMs);
  if (hello[0] !== 5) throw fail("Not a SOCKS5 proxy");
  if (hello[1] === 2) {
    const u = Buffer.from(p.username ?? "");
    const pw = Buffer.from(p.password ?? "");
    s.write(Buffer.concat([Buffer.from([1, u.length]), u, Buffer.from([pw.length]), pw]));
    const auth = await readUntil(s, (b) => b.length >= 2, timeoutMs);
    if (auth[1] !== 0) throw fail("Proxy password was refused");
  } else if (hello[1] !== 0) {
    throw fail("Proxy needs a sign-in method DiceLogin doesn't support");
  }
  const name = Buffer.from(host);
  const portBuf = Buffer.from([(port >> 8) & 255, port & 255]);
  s.write(Buffer.concat([Buffer.from([5, 1, 0, 3, name.length]), name, portBuf]));
  const reply = await readUntil(
    s,
    (b) => {
      if (b.length < 5) return false;
      const len = b[3] === 1 ? 4 : b[3] === 4 ? 16 : 1 + b[4];
      return b.length >= 4 + len + 2;
    },
    timeoutMs,
  );
  if (reply[1] !== 0) throw fail(`Proxy couldn't reach ${host} (code ${reply[1]})`);
  return s;
};

/** SOCKS4a: the proxy resolves the host name (no local DNS) */
const socks4Connect = async (p: TunnelProxy, host: string, port: number, timeoutMs: number) => {
  const s = await connectTcp(p.host, p.port, timeoutMs);
  const user = Buffer.from(p.username ?? "");
  s.write(Buffer.concat([Buffer.from([4, 1, (port >> 8) & 255, port & 255, 0, 0, 0, 1]), user, Buffer.from([0]), Buffer.from(host), Buffer.from([0])]));
  const reply = await readUntil(s, (b) => b.length >= 8, timeoutMs);
  if (reply[1] !== 0x5a) {
    s.destroy();
    throw new Error(`Proxy refused the connection (SOCKS4 code ${reply[1]})`);
  }
  return s;
};

/** Raw socket to host:port via the proxy (caller wraps it in TLS) */
export const tunnelTo = (p: TunnelProxy, host: string, port: number, timeoutMs = 8000) =>
  p.type === "socks5"
    ? socks5Connect(p, host, port, timeoutMs)
    : p.type === "socks4"
      ? socks4Connect(p, host, port, timeoutMs)
      : httpConnect(p, host, port, timeoutMs);
