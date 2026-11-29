// Profile browser launcher — user-এর নিজের PC-তে Chrome চালায় (আগে backend server-এ চলত)।
// Renderer profile-এর তথ্য (GET /api/profiles/:id) পাঠায়; এখানে সব মান যাচাই করে spawn করা হয়।
import { app, ipcMain, BrowserWindow, type IpcMainInvokeEvent } from "electron";
import { isTrustedSender } from "./origins";
import { spawn, type ChildProcess } from "child_process";
import fs from "fs";
import path from "path";
import * as ProxyChain from "proxy-chain";
import { getStartPageHtml } from "./startPage";

type LaunchProfile = {
  id: string;
  name: string;
  remark: string;
  browserType: string;
  browserVersion: number;
  os: string;
  osVersion: string;
  userAgent: string;
  proxy: { type: string; host: string; port: number; username: string | null; password: string | null } | null;
  platforms: { platformKey: string }[];
  tabs: { url: string; order: number }[];
  fingerprint: { webrtc?: string; language?: string; customLanguage?: string } | null;
};

type Running = { proc: ChildProcess; proxyUrl?: string };
const running = new Map<string, Running>();

const PChain = ((ProxyChain as unknown as { default?: typeof ProxyChain }).default ?? ProxyChain) as typeof ProxyChain;

// ─── helpers ─────────────────────────────────────────────────

const isWebUrl = (u: string) => {
  try {
    const { protocol } = new URL(u);
    return protocol === "https:" || protocol === "http:";
  } catch {
    return false;
  }
};

/** Chrome কোথায় আছে — env, তারপর Windows-এর সাধারণ জায়গা */
const findChrome = (): string | null => {
  const candidates = [
    process.env.CHROMIUM_PATH,
    path.join(process.env.PROGRAMFILES ?? "C:\\Program Files", "Google\\Chrome\\Application\\chrome.exe"),
    path.join(process.env["PROGRAMFILES(X86)"] ?? "C:\\Program Files (x86)", "Google\\Chrome\\Application\\chrome.exe"),
    path.join(process.env.LOCALAPPDATA ?? "", "Google\\Chrome\\Application\\chrome.exe"),
    path.join(process.env.PROGRAMFILES ?? "C:\\Program Files", "Chromium\\Application\\chrome.exe"),
  ].filter((p): p is string => !!p);
  return candidates.find((p) => fs.existsSync(p)) ?? null;
};

const profilesRoot = () => path.join(app.getPath("userData"), "profiles");

const broadcast = (id: string, state: "running" | "stopped") => {
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send("browser:status", { id, state });
};

const closeProxy = async (url?: string) => {
  if (!url) return;
  try {
    await PChain.closeAnonymizedProxy(url, true);
  } catch {
    /* already closed */
  }
};

/** Renderer থেকে আসা data যাচাই — ভুল হলে Error */
const validate = (raw: unknown): LaunchProfile => {
  const p = raw as Partial<LaunchProfile> | null;
  if (!p || typeof p.id !== "string" || !/^[a-z0-9]{10,40}$/i.test(p.id)) throw new Error("Invalid profile.");
  if (typeof p.userAgent !== "string" || p.userAgent.length > 1000 || /[\r\n]/.test(p.userAgent)) {
    throw new Error("Invalid user-agent.");
  }
  if (p.proxy) {
    const { type, host, port } = p.proxy;
    if (!["http", "https", "socks5"].includes(type) || typeof host !== "string" || !/^[\w.-]{1,253}$/.test(host)) {
      throw new Error("Invalid proxy.");
    }
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid proxy port.");
  }
  return p as LaunchProfile;
};

// ─── launch / stop ───────────────────────────────────────────

const launch = async (raw: unknown) => {
  const profile = validate(raw);
  if (running.has(profile.id)) throw new Error("This profile is already open.");
  if (profile.browserType === "firefox") throw new Error("DiceFox (Firefox) profiles can't be opened yet.");

  const chrome = findChrome();
  if (!chrome) throw new Error("Google Chrome was not found on this computer. Install Chrome and try again.");

  const profileDir = path.join(profilesRoot(), profile.id);
  fs.mkdirSync(profileDir, { recursive: true });

  const args = [
    `--user-data-dir=${profileDir}`,
    "--no-first-run",
    "--no-default-browser-check",
    `--user-agent=${profile.userAgent}`,
  ];

  // Proxy — fail-closed: tunnel না হলে browser খোলে না
  let proxyUrl: string | undefined;
  if (profile.proxy) {
    const { type, host, port, username, password } = profile.proxy;
    const scheme = type === "socks5" ? "socks5" : "http";
    if (username && password) {
      try {
        proxyUrl = await PChain.anonymizeProxy(
          `${scheme}://${encodeURIComponent(username)}:${encodeURIComponent(password)}@${host}:${port}`,
        );
      } catch (err) {
        throw new Error(`The proxy could not be started: ${(err as Error).message}`);
      }
      args.push(`--proxy-server=${proxyUrl}`);
    } else {
      args.push(`--proxy-server=${scheme}://${host}:${port}`);
    }
  }

  // Privacy (New profile → Privacy)
  const fp = profile.fingerprint;
  const webrtcPolicy: Record<string, string> = {
    protect: "disable_non_proxied_udp",
    public_only: "default_public_interface_only",
  };
  if (fp?.webrtc && webrtcPolicy[fp.webrtc]) args.push(`--force-webrtc-ip-handling-policy=${webrtcPolicy[fp.webrtc]}`);
  const lang = String(fp?.customLanguage ?? "");
  if (fp?.language === "custom" && /^[a-z]{2,3}(-[A-Za-z0-9]{2,4})?$/.test(lang)) {
    args.push(`--lang=${lang}`, `--accept-lang=${lang},${lang.split("-")[0]}`);
  }

  // Start page, তারপর account site ও start pages (শুধু http/https)
  const startPage = path.join(profileDir, "start_page.html");
  fs.writeFileSync(startPage, getStartPageHtml(profile), "utf-8");
  args.push(`file:///${startPage.replace(/\\/g, "/")}`);
  const tabs = [
    ...(profile.platforms ?? []).map((p) => `https://${p.platformKey}`),
    ...[...(profile.tabs ?? [])].sort((a, b) => a.order - b.order).map((t) => t.url),
  ].filter(isWebUrl);
  args.push(...tabs);

  await new Promise<void>((resolve, reject) => {
    const proc = spawn(chrome, args, { stdio: "ignore" });
    proc.once("error", async (err) => {
      await closeProxy(proxyUrl);
      reject(new Error(`Chrome could not start: ${err.message}`));
    });
    proc.once("spawn", () => {
      running.set(profile.id, { proc, proxyUrl });
      broadcast(profile.id, "running");
      resolve();
    });
    // User নিজে Chrome বন্ধ করলেও UI ও proxy পরিষ্কার হয়
    proc.once("exit", () => {
      const entry = running.get(profile.id);
      if (entry?.proc === proc) {
        running.delete(profile.id);
        void closeProxy(entry.proxyUrl);
        broadcast(profile.id, "stopped");
      }
    });
  });
};

const stop = async (id: unknown) => {
  if (typeof id !== "string") throw new Error("Invalid profile.");
  const entry = running.get(id);
  if (!entry) return;
  entry.proc.kill();
  // 'exit' handler map/proxy/broadcast সামলায়
};

// ─── IPC ─────────────────────────────────────────────────────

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

export function registerLauncherIpc() {
  ipcMain.handle("browser:open", guarded((profile) => launch(profile)));
  ipcMain.handle("browser:close", guarded((id) => stop(id)));
  ipcMain.handle("browser:running", guarded(() => [...running.keys()]));

  // App বন্ধ হলে চালু browser-গুলোও বন্ধ — নইলে হিসাবের বাইরে চলতে থাকে
  app.on("before-quit", () => {
    for (const [, entry] of running) {
      entry.proc.kill();
      void closeProxy(entry.proxyUrl);
    }
  });
}
