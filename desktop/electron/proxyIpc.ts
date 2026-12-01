// Proxy actions from the app: data used, where an open profile's proxy exits now, "Change IP" links.
import { ipcMain, type IpcMainInvokeEvent } from "electron";
import http from "http";
import https from "https";
import { lookupGeo } from "./geo";
import { runningProxies } from "./launcher";
import { isTrustedSender } from "./origins";

const guarded =
  <T>(fn: (...args: unknown[]) => Promise<T> | T) =>
  async (event: IpcMainInvokeEvent, ...args: unknown[]) => {
    if (!isTrustedSender(event)) return { ok: false as const, error: "Not allowed." };
    try {
      return { ok: true as const, data: await fn(...args) };
    } catch (err) {
      return { ok: false as const, error: (err as Error).message };
    }
  };

/** Call a provider's "change IP / rotate" link (from this computer, like opening it in a browser) */
export const callChangeIpUrl = (raw: string) =>
  new Promise<{ status: number; body: string }>((resolve, reject) => {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      reject(new Error("That isn't a valid link."));
      return;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      reject(new Error("Only http and https links are allowed."));
      return;
    }
    const get = url.protocol === "https:" ? https.get : http.get;
    const req = get(url, { headers: { "User-Agent": "DiceLogin" }, timeout: 20000 }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (c: string) => {
        if (body.length < 500) body += c;
      });
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body: body.slice(0, 300) }));
    });
    req.on("timeout", () => req.destroy(new Error("The provider didn't answer in 20 seconds.")));
    req.on("error", reject);
  });

export function registerProxyIpc() {
  // bytes through each open profile's proxy since it opened
  ipcMain.handle("proxy:traffic", guarded(() => Object.fromEntries(runningProxies().map(({ id, proxy }) => [id, proxy.bytes()]))));

  // where the open profile's proxy exits right now (not cached)
  ipcMain.handle(
    "proxy:exit-ip",
    guarded(async (id) => {
      const entry = runningProxies().find((r) => r.id === id);
      if (!entry) return null;
      const g = await lookupGeo(entry.proxy.upstream, { fresh: true });
      return { ip: g.ip, countryCode: g.countryCode, timezone: g.timezone };
    }),
  );

  ipcMain.handle(
    "proxy:change-ip",
    guarded(async (url) => {
      const r = await callChangeIpUrl(String(url));
      if (r.status >= 400) throw new Error(`The provider answered ${r.status}${r.body ? `: ${r.body}` : ""}`);
      return r;
    }),
  );
}
