"use client";

import { normalizeSite, useProfileStore } from "@/store/createNewProfileStore";
import { ENGINES } from "@/constants/engines";

const OS_LABEL: Record<string, string> = { windows: "Windows", mac: "macOS", linux: "Linux", android: "Android", ios: "iOS" };
const WEBRTC_LABEL = { protect: "Protect my IP", public_only: "Hide local addresses", default: "Browser default" } as const;

/** New profile — live summary (ডান panel) */
const OverviewContain = () => {
  const s = useProfileStore();
  const e = ENGINES[s.engine];
  const sites = s.accounts.map((a) => normalizeSite(a.site)).filter(Boolean);
  const startCount = s.startUrls.split("\n").filter((u) => u.trim()).length;

  const rows: [string, React.ReactNode][] = [
    ["Name", s.name || <span className="text-subtle-foreground">Untitled</span>],
    ["Tags", s.tags.length ? s.tags.join(", ") : "—"],
    ["Browser", `${e.name} · ${s.engineVersion === "auto" ? "Auto" : s.engineVersion}`],
    ["System", OS_LABEL[s.os]],
    [
      "Network",
      s.proxyMode === "saved"
        ? s.savedProxyId
          ? `Saved · ${s.proxyHost}${s.proxyPort ? `:${s.proxyPort}` : ""}`
          : "Saved proxy — not chosen"
        : s.proxyMode === "none" || !s.proxyHost
        ? "Direct"
        : `${s.proxyType.toUpperCase()} · ${s.proxyHost}${s.proxyPort ? `:${s.proxyPort}` : ""}`,
    ],
    ["Accounts", sites.length ? sites.join(", ") : "—"],
    ["Start pages", startCount ? String(startCount) : "—"],
    ["Cookies", s.cookie ? "Imported" : "—"],
    ["WebRTC", WEBRTC_LABEL[s.webrtc]],
    ["Time zone", s.timezoneMode === "proxy" ? "Match the proxy" : s.timezoneMode === "system" ? "This computer" : s.timezone],
    ["Location", s.locationMode === "proxy" ? "Match the proxy" : s.locationMode === "block" ? "Blocked" : "This computer"],
    ["Language", s.languageMode === "proxy" ? "Match the proxy" : s.languageMode === "system" ? "This computer" : s.language],
  ];

  return (
    <div className="space-y-4 text-sm">
      <dl className="space-y-2.5">
        {rows.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[92px_1fr] gap-2">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 break-words text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
      <div>
        <p className="mb-1 text-muted-foreground">User-Agent</p>
        <p className="break-all rounded-md bg-card p-2 font-mono text-xs text-foreground">{s.userAgent || "—"}</p>
      </div>
    </div>
  );
};

export default OverviewContain;
