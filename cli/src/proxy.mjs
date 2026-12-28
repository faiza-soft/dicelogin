import { UsageError } from "./args.mjs";

const TYPES = ["http", "https", "socks5", "socks4", "ssh"];

/**
 * "socks5://user:pass@host:1080", "host:port" or "host:port:user:pass" → the profile's proxy object.
 * @param {string} text
 * @param {string} [fallbackType]
 */
export const parseProxy = (text, fallbackType = "http") => {
  const s = text.trim();
  const url = s.match(/^([a-z0-9]+):\/\/(?:([^:@/]*)(?::([^@/]*))?@)?(\[[^\]]+\]|[^:/@]+):(\d{1,5})\/?$/i);
  let out;
  if (url) {
    out = { type: url[1].toLowerCase(), host: url[4], port: Number(url[5]), username: dec(url[2]), password: dec(url[3]) };
  } else {
    const parts = s.split(":");
    if (parts.length !== 2 && parts.length !== 4) throw new UsageError(`Can't read the proxy "${s}". Use type://user:pass@host:port, host:port or host:port:user:pass.`);
    out = { type: fallbackType, host: parts[0], port: Number(parts[1]), username: parts[2] || null, password: parts[3] || null };
  }
  if (!TYPES.includes(out.type)) throw new UsageError(`Proxy type must be one of ${TYPES.join(", ")}.`);
  if (!out.host || !Number.isInteger(out.port) || out.port < 1 || out.port > 65535) throw new UsageError(`Can't read the proxy "${s}": check the host and port.`);
  return { setting: "custom", ...out };
};

const dec = (v) => {
  if (!v) return null;
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
};
