// Everything that differs between Windows, macOS and Linux: where browsers are installed, which
// Chrome for Testing build to download, how to close a browser, how to list processes, whether the
// system keychain is really there.
import { execFile, execFileSync, type ChildProcess } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { mt } from "./i18n";

export type HostOs = "windows" | "mac" | "linux";

export const hostOs = (): HostOs => (process.platform === "win32" ? "windows" : process.platform === "darwin" ? "mac" : "linux");

const home = () => os.homedir();

/** Usual Chrome / Chromium locations, most likely first */
export const chromeCandidates = (): string[] => {
  switch (hostOs()) {
    case "windows":
      return [
        path.join(process.env.PROGRAMFILES ?? "C:\\Program Files", "Google\\Chrome\\Application\\chrome.exe"),
        path.join(process.env["PROGRAMFILES(X86)"] ?? "C:\\Program Files (x86)", "Google\\Chrome\\Application\\chrome.exe"),
        path.join(process.env.LOCALAPPDATA ?? "", "Google\\Chrome\\Application\\chrome.exe"),
        path.join(process.env.PROGRAMFILES ?? "C:\\Program Files", "Chromium\\Application\\chrome.exe"),
      ];
    case "mac":
      return [
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        path.join(home(), "Applications/Google Chrome.app/Contents/MacOS/Google Chrome"),
        "/Applications/Chromium.app/Contents/MacOS/Chromium",
      ];
    default:
      // snap / flatpak builds are sandboxed and can't use DiceLogin's DevTools pipe — real packages first
      return ["/opt/google/chrome/chrome", "/usr/bin/google-chrome-stable", "/usr/bin/google-chrome", "/usr/lib/chromium/chromium", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
  }
};

export const firefoxCandidates = (): string[] => {
  switch (hostOs()) {
    case "windows":
      return [
        path.join(process.env.PROGRAMFILES ?? "C:\\Program Files", "Mozilla Firefox\\firefox.exe"),
        path.join(process.env["PROGRAMFILES(X86)"] ?? "C:\\Program Files (x86)", "Mozilla Firefox\\firefox.exe"),
        path.join(process.env.LOCALAPPDATA ?? "", "Mozilla Firefox\\firefox.exe"),
      ];
    case "mac":
      return ["/Applications/Firefox.app/Contents/MacOS/firefox", path.join(home(), "Applications/Firefox.app/Contents/MacOS/firefox")];
    default:
      return ["/usr/lib/firefox/firefox", "/opt/firefox/firefox", "/usr/lib64/firefox/firefox", "/usr/bin/firefox"];
  }
};

/** What the "choose the browser" dialog accepts, and how a picked file becomes the program to run */
export const browserPicker = (kind: "chrome" | "firefox") => {
  const os_ = hostOs();
  if (os_ === "windows") {
    const exe = kind === "chrome" ? "chrome.exe" : "firefox.exe";
    return {
      title: mt("Choose {exe}", { exe }),
      filters: [{ name: kind === "chrome" ? "Chrome" : "Firefox", extensions: ["exe"] }],
      properties: ["openFile"] as ("openFile" | "treatPackageAsDirectory")[],
      resolve: (picked: string) => (path.basename(picked).toLowerCase() === exe ? picked : null),
    };
  }
  if (os_ === "mac") {
    // the person picks the .app; the program is inside it
    return {
      title: kind === "chrome" ? mt("Choose Google Chrome (or Chromium)") : mt("Choose Firefox"),
      filters: [{ name: mt("Applications"), extensions: ["app"] }],
      properties: ["openFile"] as ("openFile" | "treatPackageAsDirectory")[],
      resolve: (picked: string) => {
        if (!picked.endsWith(".app")) return null;
        const dir = path.join(picked, "Contents", "MacOS");
        const name = fs.existsSync(dir) ? fs.readdirSync(dir).find((n) => (kind === "chrome" ? /chrom/i.test(n) : /^firefox$/i.test(n))) : undefined;
        return name ? path.join(dir, name) : null;
      },
    };
  }
  return {
    title: kind === "chrome" ? mt("Choose the Chrome or Chromium program") : mt("Choose the Firefox program"),
    filters: [],
    properties: ["openFile"] as ("openFile" | "treatPackageAsDirectory")[],
    resolve: (picked: string) => (kind === "chrome" ? /chrom/i.test(path.basename(picked)) : /firefox/i.test(path.basename(picked))) ? picked : null,
  };
};

// ─── Chrome for Testing (DiceCore engines) ───────────────────

export type CftPlatform = "win64" | "mac-arm64" | "mac-x64" | "linux64";

export const cftPlatform = (): CftPlatform =>
  hostOs() === "windows" ? "win64" : hostOs() === "mac" ? (process.arch === "arm64" ? "mac-arm64" : "mac-x64") : "linux64";

/** The program inside an extracted Chrome for Testing download */
export const cftExecutable = (platform: CftPlatform = cftPlatform()) =>
  platform === "win64"
    ? path.join("chrome-win64", "chrome.exe")
    : platform === "linux64"
      ? path.join("chrome-linux64", "chrome")
      : path.join(`chrome-${platform}`, "Google Chrome for Testing.app", "Contents", "MacOS", "Google Chrome for Testing");

// ─── Browser versions ────────────────────────────────────────

const versionCache = new Map<string, string | null>();

/** Installed Chrome's full version ("146.0.7680.153") */
export const chromeVersion = (exe: string): string | null => {
  if (versionCache.has(exe)) return versionCache.get(exe)!;
  let v: string | null = null;
  try {
    if (hostOs() === "windows") {
      // a folder named after the version sits next to chrome.exe; an unpacked Chromium has "<version>.manifest"
      const versions = fs.readdirSync(path.dirname(exe)).flatMap((n) => /^(\d+\.\d+\.\d+\.\d+)(\.manifest)?$/.exec(n)?.[1] ?? []);
      versions.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
      v = versions[0] ?? null;
    } else if (hostOs() === "mac") {
      const plist = fs.readFileSync(path.join(path.dirname(exe), "..", "Info.plist"), "utf8");
      v = /<key>CFBundleShortVersionString<\/key>\s*<string>([\d.]+)<\/string>/.exec(plist)?.[1] ?? null;
    } else {
      const out = execFileSync(exe, ["--version"], { encoding: "utf8", timeout: 10000, stdio: ["ignore", "pipe", "ignore"] });
      v = /(\d+\.\d+\.\d+\.\d+)/.exec(out)?.[1] ?? null;
    }
  } catch {
    v = null;
  }
  versionCache.set(exe, v);
  return v;
};

/** Firefox: application.ini → Version=146.0.1 (next to the program, or in Resources on a Mac) */
export const firefoxVersion = (exe: string): string | null => {
  let real = exe;
  try {
    real = fs.realpathSync(exe);
  } catch {
    /* keep the given path */
  }
  for (const ini of [path.join(path.dirname(real), "application.ini"), path.join(path.dirname(real), "..", "Resources", "application.ini")]) {
    try {
      const v = /^Version=([\d.]+)/m.exec(fs.readFileSync(ini, "utf8"))?.[1];
      if (v) return v;
    } catch {
      /* try the next place */
    }
  }
  return null;
};

// ─── Closing browsers ────────────────────────────────────────

/** Force a browser and all of its processes to close */
export const killTree = (pid: number) => {
  if (hostOs() === "windows") {
    try {
      execFileSync("taskkill", ["/F", "/T", "/PID", String(pid)], { stdio: "ignore", windowsHide: true });
    } catch {
      /* already closed */
    }
    return;
  }
  // macOS / Linux: the browser's helper processes end when it does
  try {
    process.kill(pid, "SIGKILL");
  } catch {
    /* already closed */
  }
};

/**
 * Ask a browser to close normally (so it saves its session and cookies); force it after `graceMs`.
 * Windows needs the browser's own process (`mainPid`) for that; elsewhere SIGTERM does it.
 */
export const closeGracefully = (proc: ChildProcess, mainPid: string | null, graceMs = 8000) => {
  if (!proc.pid) {
    proc.kill();
    return;
  }
  const pid = proc.pid;
  const force = setTimeout(() => killTree(pid), graceMs);
  proc.once("exit", () => clearTimeout(force));
  if (hostOs() === "windows") execFile("taskkill", ["/PID", mainPid ?? String(pid)], { windowsHide: true }, () => undefined);
  else proc.kill("SIGTERM");
};

// ─── Processes (CPU / memory) ────────────────────────────────

export type Proc = { pid: number; parent: number; memory: number; cpu100ns: number };

/** "1-02:03:04", "02:03:04", "03:04", "3:04.56" → seconds */
export const psTimeSeconds = (t: string) => {
  const [days, rest] = t.includes("-") ? t.split("-") : ["0", t];
  const parts = rest.split(":").map(Number);
  while (parts.length < 3) parts.unshift(0);
  const [h, m, s] = parts;
  return Number(days) * 86400 + h * 3600 + m * 60 + s;
};

/** `ps -A -o pid=,ppid=,rss=,time=` output → processes (rss is KB) */
export const parsePs = (out: string): Proc[] =>
  out
    .split(/\r?\n/)
    .map((l) => l.trim().split(/\s+/))
    .filter((p) => p.length >= 4 && /^\d+$/.test(p[0]) && /^\d+$/.test(p[1]) && /^\d+$/.test(p[2]))
    .map(([pid, ppid, rss, time]) => ({ pid: Number(pid), parent: Number(ppid), memory: Number(rss) * 1024, cpu100ns: Math.round(psTimeSeconds(time) * 1e7) }))
    .filter((p) => Number.isFinite(p.cpu100ns));

export const listProcessesPosix = () =>
  new Promise<Proc[]>((resolve) =>
    execFile("ps", ["-A", "-o", "pid=,ppid=,rss=,time="], { timeout: 15000, maxBuffer: 8 * 1024 * 1024 }, (err, out) => resolve(err ? [] : parsePs(out))),
  );

// ─── Secure storage ──────────────────────────────────────────

/**
 * Electron's safeStorage uses DPAPI (Windows), the Keychain (macOS) or the desktop's secret service
 * (Linux). On a Linux desktop without one it falls back to a fixed key — not secret, so treat it as missing.
 */
export const secureStorageReady = (safeStorage: { isEncryptionAvailable: () => boolean; getSelectedStorageBackend?: () => string }) => {
  if (!safeStorage.isEncryptionAvailable()) return false;
  if (hostOs() === "linux" && safeStorage.getSelectedStorageBackend?.() === "basic_text") return false;
  return true;
};
