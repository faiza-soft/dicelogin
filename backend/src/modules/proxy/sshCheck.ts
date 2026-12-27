// Checking an SSH proxy: log in, ask ip-api.com through the SSH connection (a forwarded TCP stream,
// like `ssh -L`) and read its JSON answer. The password may be a private key.
import { Client } from "ssh2";

export type SshLogin = { host: string; port: number; username: string | null; password: string | null };

const isPrivateKey = (s: string | null) => !!s && /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(s);

/** A key pasted into a one-line password box loses its line breaks — put them back (64 characters a line) */
export const normalizeKey = (text: string) => {
  const m = text.trim().match(/^(-----BEGIN [A-Z ]*PRIVATE KEY-----)\s*([\s\S]*?)\s*(-----END [A-Z ]*PRIVATE KEY-----)$/);
  if (!m) return text;
  const body = m[2].replace(/\s+/g, "");
  return `${m[1]}\n${body.match(/.{1,64}/g)?.join("\n") ?? ""}\n${m[3]}\n`;
};

/** GET http://ip-api.com<path> through the SSH server → the parsed JSON */
export const ipApiOverSsh = (login: SshLogin, path: string, timeoutMs = 15_000) =>
  new Promise<unknown>((resolve, reject) => {
    const ssh = new Client();
    const timer = setTimeout(() => finish(new Error("The SSH server did not answer.")), timeoutMs);
    let settled = false;
    const finish = (err: Error | null, value?: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      ssh.end();
      if (err) reject(err);
      else resolve(value);
    };
    ssh.on("ready", () => {
      ssh.forwardOut("127.0.0.1", 0, "ip-api.com", 80, (err, stream) => {
        if (err) return finish(new Error("The SSH server doesn't allow forwarding connections (TCP forwarding is off)."));
        let raw = "";
        stream.on("data", (d: Buffer) => (raw += d.toString("utf8")));
        stream.on("close", () => {
          const body = raw.slice(raw.indexOf("\r\n\r\n") + 4);
          try {
            finish(null, JSON.parse(body));
          } catch {
            finish(new Error("IP check failed"));
          }
        });
        stream.end(`GET ${path} HTTP/1.0\r\nHost: ip-api.com\r\nUser-Agent: DiceLogin\r\nConnection: close\r\n\r\n`);
      });
    });
    ssh.on("error", (err) =>
      finish(new Error(/authentication/i.test(err.message) ? "The SSH server refused the user name or password." : `SSH: ${err.message}`)),
    );
    ssh.connect({
      host: login.host,
      port: login.port,
      username: login.username || "root",
      ...(isPrivateKey(login.password) ? { privateKey: normalizeKey(login.password!) } : { password: login.password ?? "" }),
      readyTimeout: timeoutMs,
      hostVerifier: () => true,
    });
  });
