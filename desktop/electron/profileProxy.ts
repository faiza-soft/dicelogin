// Each open profile gets its own local proxy (127.0.0.1, no password) that forwards to the real one.
//  - the browser never sees the proxy password
//  - HTTP / HTTPS / SOCKS5 / SOCKS4 upstreams all look the same to the browser
//  - we can count the data the profile uses (metered residential proxies)
//  - failover: if the main proxy doesn't answer, the first working backup is used
import * as ProxyChain from "proxy-chain";
import { tunnelTo, type TunnelProxy } from "./proxyTunnel";

const PChain = ((ProxyChain as unknown as { default?: typeof ProxyChain }).default ?? ProxyChain) as typeof ProxyChain;

export type Upstream = TunnelProxy & { name?: string };

export const upstreamUrl = (p: Upstream) => {
  const scheme = p.type === "socks5" ? "socks5" : p.type === "socks4" ? "socks4" : "http";
  // SOCKS4 has no passwords — only a user id
  const auth =
    p.username && scheme !== "socks4"
      ? `${encodeURIComponent(p.username)}:${encodeURIComponent(p.password ?? "")}@`
      : p.username
        ? `${encodeURIComponent(p.username)}@`
        : "";
  return `${scheme}://${auth}${p.host}:${p.port}`;
};

/** Does the proxy let us through? (TCP + handshake to a well-known host, no data) */
export const proxyAnswers = async (p: Upstream, timeoutMs = 6000) => {
  try {
    const s = await tunnelTo(p, "www.gstatic.com", 443, timeoutMs);
    s.destroy();
    return true;
  } catch {
    return false;
  }
};

export type ProfileProxy = {
  url: string;
  upstream: Upstream;
  /** bytes sent + received through this profile's proxy so far */
  bytes: () => number;
  close: () => Promise<void>;
};

export const startProfileProxy = async (upstream: Upstream): Promise<ProfileProxy> => {
  const target = upstreamUrl(upstream);
  const server = new PChain.Server({
    port: 0,
    host: "127.0.0.1",
    verbose: false,
    prepareRequestFunction: () => ({ upstreamProxyUrl: target }),
  });
  let closedBytes = 0;
  server.on("connectionClosed", ({ stats }: { stats?: { srcTxBytes?: number; srcRxBytes?: number } }) => {
    if (stats) closedBytes += (stats.srcTxBytes ?? 0) + (stats.srcRxBytes ?? 0);
  });
  try {
    await server.listen();
  } catch (err) {
    throw new Error(`The proxy could not be started: ${(err as Error).message}`);
  }
  const port = (server.server.address() as { port: number }).port;
  return {
    url: `http://127.0.0.1:${port}`,
    upstream,
    bytes: () => {
      let open = 0;
      for (const id of server.getConnectionIds()) {
        const s = server.getConnectionStats(Number(id));
        if (s) open += (s.srcTxBytes ?? 0) + (s.srcRxBytes ?? 0);
      }
      return closedBytes + open;
    },
    close: async () => {
      try {
        await server.close(true);
      } catch {
        /* already closed */
      }
    },
  };
};

/**
 * The proxy this profile opens with. With backups: the main one is checked first and the first backup
 * that answers is used instead (never no proxy). Without backups nothing is checked (faster open).
 */
export const chooseUpstream = async (main: Upstream, backups: Upstream[]) => {
  if (!backups.length) return { upstream: main, warning: null as string | null };
  if (await proxyAnswers(main)) return { upstream: main, warning: null };
  for (const b of backups) {
    if (await proxyAnswers(b)) {
      return { upstream: b, warning: `The profile's proxy didn't answer — opened with backup proxy ${b.name || `${b.host}:${b.port}`}.` };
    }
  }
  throw new Error("Neither the profile's proxy nor its backup proxies answer. The profile was not opened.");
};
