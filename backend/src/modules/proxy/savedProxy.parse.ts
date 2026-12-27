// Bulk import — এক লাইনে এক proxy। যেসব format চলে:
//   host:port
//   host:port:username:password
//   username:password@host:port
//   socks5://username:password@host:port   (scheme দিলে সেটাই type; ssh://user:pass@host:22 = SSH)
//   CSV: type,host,port,username,password[,name]   (header লাইন বাদ যায়)
export const PROXY_TYPES = ["http", "https", "socks5", "socks4", "ssh"] as const;
export type SavedProxyType = (typeof PROXY_TYPES)[number];

export type ParsedProxy = {
  type: SavedProxyType;
  host: string;
  port: number;
  username: string | null;
  password: string | null;
  name: string;
};

export type ParseResult = { proxies: ParsedProxy[]; errors: { line: number; text: string; reason: string }[] };

const HOST_RE = /^(?:[a-zA-Z0-9-]+\.)*[a-zA-Z0-9-]+$/;

const toPort = (v: string) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 65535 ? n : null;
};

const normType = (v: string | undefined, fallback: SavedProxyType): SavedProxyType | null => {
  if (!v) return fallback;
  const t = v.toLowerCase();
  if (t === "socks" || t === "socks5h") return "socks5";
  if (t === "socks4a") return "socks4";
  return (PROXY_TYPES as readonly string[]).includes(t) ? (t as SavedProxyType) : null;
};

const safeDecode = (v: string) => {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
};

const parseLine = (raw: string, fallback: SavedProxyType): ParsedProxy | string => {
  let line = raw.trim();
  let type: SavedProxyType | null = fallback;

  // CSV
  if (line.includes(",")) {
    const [t, host, port, username, password, name] = line.split(",").map((c) => c.trim());
    type = normType(t, fallback);
    if (!type) return `Unknown type "${t}"`;
    const p = toPort(port ?? "");
    if (!host || !HOST_RE.test(host)) return "Invalid host";
    if (!p) return "Invalid port";
    return { type, host, port: p, username: username || null, password: password || null, name: (name ?? "").slice(0, 100) };
  }

  const scheme = line.match(/^([a-z0-9]+):\/\//i);
  if (scheme) {
    type = normType(scheme[1], fallback);
    if (!type) return `Unknown type "${scheme[1]}"`;
    line = line.slice(scheme[0].length);
  }

  let username: string | null = null;
  let password: string | null = null;
  let hostPort = line;

  const at = line.lastIndexOf("@");
  if (at !== -1) {
    const cred = line.slice(0, at);
    hostPort = line.slice(at + 1);
    const c = cred.indexOf(":");
    username = safeDecode(c === -1 ? cred : cred.slice(0, c)) || null;
    password = c === -1 ? null : safeDecode(cred.slice(c + 1)) || null;
  }

  const parts = hostPort.split(":");
  if (at === -1 && parts.length >= 4) {
    // host:port:user:pass (password-এ ":" থাকতে পারে)
    username = parts[2] || null;
    password = parts.slice(3).join(":") || null;
  } else if (parts.length !== 2) {
    return "Use host:port, host:port:user:pass or user:pass@host:port";
  }

  const host = parts[0];
  const port = toPort(parts[1]);
  if (!host || !HOST_RE.test(host)) return "Invalid host";
  if (!port) return "Invalid port";
  return { type, host, port, username, password, name: "" };
};

export const parseProxyList = (text: string, fallback: SavedProxyType = "http"): ParseResult => {
  const result: ParseResult = { proxies: [], errors: [] };
  text.split(/\r?\n/).forEach((raw, idx) => {
    const line = raw.trim();
    if (!line || line.startsWith("#")) return;
    if (/^type\s*,\s*host/i.test(line)) return; // CSV header
    const parsed = parseLine(line, fallback);
    if (typeof parsed === "string") result.errors.push({ line: idx + 1, text: line.slice(0, 120), reason: parsed });
    else result.proxies.push(parsed);
  });
  return result;
};
