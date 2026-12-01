"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, CircleAlert, Loader2, Minus } from "lucide-react";
import { API_URL } from "@/lib/api";
import { cn } from "@/lib/utils";

type Status = "ok" | "warn" | "info";
type Row = { group: string; label: string; value: string; status: Status; note?: string };

type IpInfo = { ip: string; local?: boolean; country?: string | null; countryCode?: string | null; city?: string | null; timezone?: string | null; isp?: string | null };

const FONT_PROBES = [
  "Arial", "Arial Black", "Calibri", "Cambria", "Candara", "Comic Sans MS", "Consolas", "Constantia", "Corbel", "Courier New",
  "Franklin Gothic Medium", "Gabriola", "Georgia", "Impact", "Lucida Console", "Lucida Sans Unicode", "Microsoft Sans Serif",
  "Palatino Linotype", "Segoe UI", "Tahoma", "Times New Roman", "Trebuchet MS", "Verdana", "Helvetica Neue", "Menlo", "Monaco",
  "SF Pro Text", "Avenir", "Futura", "Gill Sans", "Optima", "Ubuntu", "DejaVu Sans", "Liberation Sans", "Noto Sans", "Roboto",
  "Open Sans", "Fira Code", "Source Code Pro", "JetBrains Mono",
];

const sha256 = async (text: string) => {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
};

/** Fonts that render differently from the fallback = installed */
const detectFonts = () => {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return [];
  const text = "mmmmmmmmmlli10OQ@#&";
  const base = ["monospace", "sans-serif", "serif"].map((b) => {
    ctx.font = `72px ${b}`;
    return ctx.measureText(text).width;
  });
  return FONT_PROBES.filter((f) =>
    ["monospace", "sans-serif", "serif"].some((b, i) => {
      ctx.font = `72px "${f}", ${b}`;
      return ctx.measureText(text).width !== base[i];
    }),
  );
};

const webgl = () => {
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    if (!gl) return null;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    return {
      vendor: String(ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR)),
      renderer: String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)),
    };
  } catch {
    return null;
  }
};

const canvasHash = async () => {
  const c = document.createElement("canvas");
  c.width = 240;
  c.height = 60;
  const ctx = c.getContext("2d");
  if (!ctx) return "unavailable";
  ctx.textBaseline = "top";
  ctx.font = "16px Arial";
  ctx.fillStyle = "#f60";
  ctx.fillRect(100, 1, 62, 20);
  ctx.fillStyle = "#069";
  ctx.fillText("DiceLogin ✓ fingerprint", 2, 15);
  ctx.fillStyle = "rgba(102, 204, 0, 0.7)";
  ctx.fillText("DiceLogin ✓ fingerprint", 4, 17);
  return (await sha256(c.toDataURL())).slice(0, 16);
};

/** Public and local addresses WebRTC would reveal (uses a public STUN server) */
const webrtcAddresses = () =>
  new Promise<string[]>((resolve) => {
    const found = new Set<string>();
    let pc: RTCPeerConnection;
    try {
      pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
    } catch {
      resolve([]);
      return;
    }
    const done = () => {
      try {
        pc.close();
      } catch {
        /* closed */
      }
      resolve([...found]);
    };
    pc.createDataChannel("x");
    pc.onicecandidate = (e) => {
      if (!e.candidate) return done();
      const m = /candidate:\S+ \d \S+ \d+ (\S+) \d+ typ (\S+)/.exec(e.candidate.candidate);
      if (m && !m[1].endsWith(".local")) found.add(`${m[1]} (${m[2] === "srflx" ? "public" : m[2] === "host" ? "local" : m[2]})`);
    };
    void pc.createOffer().then((o) => pc.setLocalDescription(o));
    setTimeout(done, 4000);
  });

export default function FingerprintCheck() {
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const out: Row[] = [];
      const add = (group: string, label: string, value: unknown, status: Status = "info", note?: string) =>
        out.push({ group, label, value: value === undefined || value === null || value === "" ? "—" : String(value), status, note });

      // Network
      let ip: IpInfo | null = null;
      try {
        ip = (await (await fetch(`${API_URL.replace(/\/$/, "")}/public/ip`, { cache: "no-store" })).json()) as IpInfo;
      } catch {
        ip = null;
      }
      add("Network", "IP address", ip?.ip ?? "Couldn’t reach DiceLogin");
      add("Network", "Location of the IP", ip?.country ? [ip.city, ip.country].filter(Boolean).join(", ") : ip?.local ? "Local network" : null);
      add("Network", "Provider", ip?.isp);

      const rtc = await webrtcAddresses();
      const publicRtc = rtc.filter((r) => r.endsWith("(public)")).map((r) => r.split(" ")[0]);
      const leak = !!ip?.ip && !ip.local && publicRtc.some((a) => a !== ip!.ip);
      add(
        "Network",
        "WebRTC addresses",
        rtc.length ? rtc.join(", ") : "None shown",
        leak ? "warn" : "ok",
        leak ? "WebRTC shows a different public address than your connection — your real IP may leak." : "WebRTC doesn’t reveal another address.",
      );

      // Time and language
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const tzMatch = ip?.timezone ? tz === ip.timezone : null;
      add(
        "Time and language",
        "Time zone",
        tz,
        tzMatch === null ? "info" : tzMatch ? "ok" : "warn",
        tzMatch === null ? undefined : tzMatch ? "Matches where your IP is." : `Your IP is in ${ip?.timezone} — sites can see the difference.`,
      );
      add("Time and language", "Languages", navigator.languages.join(", "));
      add("Time and language", "Number / date format", Intl.DateTimeFormat().resolvedOptions().locale);

      // Browser
      const ua = navigator.userAgent;
      add("Browser", "User-agent", ua);
      const uad = (navigator as unknown as { userAgentData?: { brands: { brand: string; version: string }[]; platform: string; getHighEntropyValues: (k: string[]) => Promise<Record<string, unknown>> } })
        .userAgentData;
      if (uad) {
        const hi = await uad.getHighEntropyValues(["platformVersion", "fullVersionList", "architecture", "bitness", "model"]);
        const uaOs = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
        const chMatch = !uaOs || uaOs === uad.platform;
        add("Browser", "Client Hints platform", `${uad.platform} ${hi.platformVersion ?? ""}`, chMatch ? "ok" : "warn", chMatch ? "Agrees with the user-agent." : "Disagrees with the user-agent.");
        const chromeMajor = /Chrome\/(\d+)/.exec(ua)?.[1];
        const chBrand = uad.brands.find((b) => /Chrome|Chromium/.test(b.brand))?.version;
        const verMatch = !chromeMajor || !chBrand || chromeMajor === chBrand;
        add("Browser", "Client Hints brands", uad.brands.map((b) => `${b.brand} ${b.version}`).join(", "), verMatch ? "ok" : "warn", verMatch ? "Same version as the user-agent." : "Different version from the user-agent.");
      } else {
        add("Browser", "Client Hints", "Not offered (Firefox, Safari, or a non-secure page)");
      }
      add("Browser", "navigator.platform", navigator.platform);
      add("Browser", "Do Not Track", navigator.doNotTrack === "1" ? "On" : "Off");
      add("Browser", "Cookies enabled", navigator.cookieEnabled ? "Yes" : "No");

      // Device
      add("Device", "Screen", `${screen.width} × ${screen.height} (available ${screen.availWidth} × ${screen.availHeight})`);
      add("Device", "Pixel ratio", window.devicePixelRatio);
      add("Device", "Color depth", `${screen.colorDepth}-bit`);
      add("Device", "CPU cores", navigator.hardwareConcurrency);
      add("Device", "Memory", (navigator as unknown as { deviceMemory?: number }).deviceMemory ? `${(navigator as unknown as { deviceMemory: number }).deviceMemory} GB (rounded)` : null);
      add("Device", "Touch points", navigator.maxTouchPoints);

      // Graphics and fonts
      const gl = webgl();
      add("Graphics and fonts", "WebGL vendor", gl?.vendor);
      add("Graphics and fonts", "WebGL renderer", gl?.renderer);
      add("Graphics and fonts", "Canvas hash", await canvasHash());
      const fonts = detectFonts();
      add("Graphics and fonts", "Fonts found (of 40 checked)", `${fonts.length}: ${fonts.slice(0, 12).join(", ")}${fonts.length > 12 ? " …" : ""}`);

      if (alive) setRows(out);
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (!rows) {
    return (
      <p className="flex items-center justify-center gap-2 py-16 text-muted-foreground">
        <Loader2 size={18} className="animate-spin" /> Reading what this browser shows…
      </p>
    );
  }

  const groups = [...new Set(rows.map((r) => r.group))];
  const warnings = rows.filter((r) => r.status === "warn").length;

  return (
    <div className="space-y-6">
      <div
        className={cn(
          "rounded-xl border p-5",
          warnings ? "border-warning/40 bg-warning/5" : "border-success/40 bg-success/5",
        )}
      >
        <p className="font-semibold text-foreground">
          {warnings ? `${warnings} thing${warnings === 1 ? "" : "s"} don’t line up` : "Everything we checked lines up"}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          This checks that your browser tells a consistent story. A clean result doesn’t mean a site can’t recognise you —
          sites also look at behaviour and account history.
        </p>
      </div>
      {groups.map((g) => (
        <section key={g} className="overflow-hidden rounded-xl border border-border bg-card">
          <h2 className="border-b border-border bg-muted/50 px-5 py-2.5 text-sm font-semibold text-foreground">{g}</h2>
          <dl className="divide-y divide-border">
            {rows
              .filter((r) => r.group === g)
              .map((r) => (
                <div key={r.label} className="grid gap-1 px-5 py-3 sm:grid-cols-[200px_1fr]">
                  <dt className="flex items-center gap-2 text-sm text-muted-foreground">
                    {r.status === "ok" ? (
                      <CheckCircle2 size={15} className="text-success" />
                    ) : r.status === "warn" ? (
                      <CircleAlert size={15} className="text-warning" />
                    ) : (
                      <Minus size={15} className="text-subtle-foreground" />
                    )}
                    {r.label}
                  </dt>
                  <dd className="min-w-0">
                    <span className="break-words font-mono text-[13px] text-foreground">{r.value}</span>
                    {r.note && <span className="mt-0.5 block text-xs text-muted-foreground">{r.note}</span>}
                  </dd>
                </div>
              ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
