// The profile's own icon on the taskbar / Dock: the engine's logo (DiceCore or DiceFox) with the
// profile's number (#12) on it, so open browsers can be told apart. Nothing in the browser's own
// files is changed — the icon is given to the running browser:
//  • Windows: each browser window gets its own taskbar ID and icon (taskbarWin.ts)
//  • macOS: DiceCore draws it as its Dock tile (DevTools); DiceFox shows the number as a Dock badge
//    (a small script in the engine — firefoxDockScript)
//  • Linux: the browser runs with its own window class, and a hidden .desktop file names the icon
import { app, BrowserWindow, nativeImage } from "electron";
import fs from "fs";
import os from "os";
import path from "path";
import { trackTaskbar, untrackTaskbar } from "./taskbarWin";

export { FIREFOX_BADGE_PREF } from "./firefoxDock";

export type IconEngine = "chromium" | "firefox";

/** "12" for profile #12; nothing for a profile without a number (made before numbers existed) */
export const badgeLabel = (n: unknown) => (typeof n === "number" && Number.isInteger(n) && n > 0 ? String(n) : "");

/** One ID per profile: Windows groups taskbar buttons by it, Linux matches windows to the .desktop file */
export const windowClassOf = (profileId: string) => `dicelogin-profile-${profileId.toLowerCase().replace(/[^a-z0-9-]/g, "")}`;

/** "#12 · Shop" — the name next to the icon (taskbar menu, Dock) */
export const iconTitle = (number: unknown, name: string) => {
  const n = badgeLabel(number);
  const clean = name.replace(/[\t\r\n]+/g, " ").trim().slice(0, 80) || "Untitled profile";
  return n ? `#${n} · ${clean}` : clean;
};

// ─── Pictures ────────────────────────────────────────────────

/** An .ico made of PNG pictures (Windows Vista and later read PNG inside .ico) */
export const pngIco = (images: { size: number; png: Buffer }[]) => {
  const head = Buffer.alloc(6 + images.length * 16);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2); // icon
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, png }, i) => {
    const e = 6 + i * 16;
    head.writeUInt8(size >= 256 ? 0 : size, e); // 0 means 256
    head.writeUInt8(size >= 256 ? 0 : size, e + 1);
    head.writeUInt8(0, e + 2);
    head.writeUInt8(0, e + 3);
    head.writeUInt16LE(1, e + 4);
    head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(png.length, e + 8);
    head.writeUInt32LE(offset, e + 12);
    offset += png.length;
  });
  return Buffer.concat([head, ...images.map((i) => i.png)]);
};

/** The logos the app already shows next to each engine's name */
const logoFile = (engine: IconEngine) => {
  const file = engine === "firefox" ? "dicefox.png" : "dicecore.png";
  const dirs = [
    path.join(process.resourcesPath ?? "", "renderer", "assets", "image"),
    path.join(__dirname, "..", "out", "assets", "image"),
    path.join(__dirname, "..", "..", "out", "assets", "image"),
    path.join(__dirname, "..", "public", "assets", "image"),
    path.join(__dirname, "..", "..", "public", "assets", "image"),
  ];
  for (const d of dirs) {
    const f = path.join(d, file);
    if (fs.existsSync(f)) return f;
  }
  throw new Error(`The ${file} logo is missing.`);
};

// drawn in a hidden page: a canvas there has the system's fonts and smooth text
const DRAW = `async (src, label) => {
  const S = 256;
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const g = c.getContext("2d");
  g.drawImage(img, 0, 0, S, S);
  if (label) {
    const h = 132, pad = 24, edge = 6, maxW = S - edge * 2;
    const font = (px) => "800 " + px + "px 'Segoe UI', system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif";
    let px = 108;
    g.font = font(px);
    let tw = g.measureText(label).width;
    if (tw + pad * 2 > maxW) {
      px = Math.floor((px * (maxW - pad * 2)) / tw);
      g.font = font(px);
      tw = g.measureText(label).width;
    }
    const w = Math.min(maxW, Math.max(h, tw + pad * 2));
    const x = S - edge - w, y = S - edge - h;
    g.beginPath();
    g.roundRect(x, y, w, h, h / 2);
    g.fillStyle = "#111114";
    g.fill();
    g.lineWidth = 10;
    g.strokeStyle = "#ffffff";
    g.stroke();
    g.fillStyle = "#ffffff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(label, x + w / 2, y + h / 2 + px * 0.05);
  }
  return c.toDataURL("image/png");
}`;

let drawing: Promise<unknown> = Promise.resolve();

/** The 256 px picture: logo, and the number in a dark badge at the bottom right */
const drawIcon = (engine: IconEngine, label: string): Promise<Buffer> => {
  const job = drawing.then(async () => {
    const logo = `data:image/png;base64,${fs.readFileSync(logoFile(engine)).toString("base64")}`;
    const win = new BrowserWindow({
      show: false,
      width: 256,
      height: 256,
      webPreferences: { offscreen: true, sandbox: true, contextIsolation: true, nodeIntegration: false },
    });
    try {
      await win.loadURL("about:blank");
      const url = (await win.webContents.executeJavaScript(`(${DRAW})(${JSON.stringify(logo)}, ${JSON.stringify(label)})`)) as string;
      return Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
    } finally {
      win.destroy();
    }
  });
  drawing = job.catch(() => undefined);
  return job;
};

const iconsDir = () => path.join(app.getPath("userData"), "profile-icons");

export type ProfileIcon = { png: string; ico: string };

/** The icon files for this engine and number (made once, then kept) */
export const profileIcon = async (engine: IconEngine, number: unknown): Promise<ProfileIcon> => {
  const label = badgeLabel(number);
  const base = path.join(iconsDir(), `${engine === "firefox" ? "dicefox" : "dicecore"}-${label || "plain"}-v1`);
  const png = `${base}.png`;
  const ico = `${base}.ico`;
  if (fs.existsSync(png) && fs.existsSync(ico)) return { png, ico };
  const big = await drawIcon(engine, label);
  const image = nativeImage.createFromBuffer(big);
  const sizes = [256, 64, 48, 32, 24, 16].map((size) => ({
    size,
    png: size === 256 ? big : image.resize({ width: size, height: size, quality: "best" }).toPNG(),
  }));
  fs.mkdirSync(iconsDir(), { recursive: true });
  // written beside and then renamed, so a browser never reads half a file
  const tmp = `${base}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, pngIco(sizes));
  fs.renameSync(tmp, ico);
  fs.writeFileSync(tmp, big);
  fs.renameSync(tmp, png);
  return { png, ico };
};

// ─── Linux: a hidden .desktop file per open profile ──────────

const applicationsDir = () => path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), ".local", "share"), "applications");

/** The .desktop file that gives the profile's windows (matched by their class) its icon and name */
export const desktopEntry = (cls: string, title: string, iconPng: string) =>
  [
    "[Desktop Entry]",
    "Type=Application",
    `Name=${title.replace(/[\r\n]/g, " ")}`,
    `Icon=${iconPng}`,
    `StartupWMClass=${cls}`,
    // opened by DiceLogin, never from the menu
    "Exec=false",
    "NoDisplay=true",
    "Terminal=false",
    "",
  ].join("\n");

let staleRemoved = false;

export const writeDesktopEntry = (cls: string, title: string, iconPng: string) => {
  const dir = applicationsDir();
  fs.mkdirSync(dir, { recursive: true });
  if (!staleRemoved) {
    staleRemoved = true;
    // left behind if DiceLogin was stopped while a browser was open
    for (const f of fs.readdirSync(dir)) {
      if (f.startsWith("dicelogin-profile-") && f.endsWith(".desktop")) fs.rmSync(path.join(dir, f), { force: true });
    }
  }
  fs.writeFileSync(path.join(dir, `${cls}.desktop`), desktopEntry(cls, title, iconPng), "utf-8");
};

export const removeDesktopEntry = (cls: string) => {
  try {
    fs.rmSync(path.join(applicationsDir(), `${cls}.desktop`), { force: true });
  } catch {
    /* already gone */
  }
};

export const desktopEntryPath = (cls: string) => path.join(applicationsDir(), `${cls}.desktop`);

// ─── One open profile ────────────────────────────────────────

export type IconPlan = { engine: IconEngine; id: string; cls: string; title: string; label: string; icon: ProfileIcon | null };

/** Made before the browser starts (Linux needs the .desktop file before the first window); null for headless */
export const planProfileIcon = async (
  profile: { id: string; number?: unknown; name?: string },
  engine: IconEngine,
  headless: boolean,
): Promise<IconPlan | null> => {
  if (headless) return null;
  const plan: IconPlan = {
    engine,
    id: profile.id,
    cls: windowClassOf(profile.id),
    title: iconTitle(profile.number, profile.name ?? ""),
    label: badgeLabel(profile.number),
    icon: null,
  };
  try {
    plan.icon = await profileIcon(engine, profile.number);
    if (process.platform === "linux") writeDesktopEntry(plan.cls, plan.title, plan.icon.png);
  } catch (err) {
    console.error("Profile icon:", (err as Error).message);
  }
  return plan;
};

/** Browser arguments: Linux windows get the profile's own class (X11 WM_CLASS, Wayland app ID) */
export const iconArgs = (plan: IconPlan | null) => {
  if (!plan || process.platform !== "linux") return [];
  return plan.engine === "firefox" ? ["--class", plan.cls, "--name", plan.cls] : [`--class=${plan.cls}`];
};

/** Once the browser runs: Windows gives its windows the profile's taskbar button */
export const showProfileIcon = (plan: IconPlan | null, pid: number | undefined) => {
  if (!plan?.icon || !pid || process.platform !== "win32") return;
  trackTaskbar(pid, { id: `DiceLogin.Profile.${plan.id}`, ico: plan.icon.ico, name: plan.title });
};

export const hideProfileIcon = (plan: IconPlan | null, pid: number | undefined) => {
  if (!plan) return;
  if (pid) untrackTaskbar(pid);
  if (process.platform === "linux") removeDesktopEntry(plan.cls);
};

/** macOS: how setting the Dock tile went, per profile ("ok" or the error) — tests read it */
export const dockTileResults = new Map<string, string>();

/** macOS DiceCore: the Dock tile of this browser becomes the profile's icon */
export const dockTileImage = (plan: IconPlan | null) => {
  if (!plan?.icon || process.platform !== "darwin") return null;
  try {
    return fs.readFileSync(plan.icon.png).toString("base64");
  } catch {
    return null;
  }
};
