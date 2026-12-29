"use client";

import { normalizeSite, useProfileStore } from "@/store/createNewProfileStore";
import { ENGINES } from "@/constants/engines";
import { tr } from "@/i18n/t";

const OS_LABEL: Record<string, string> = { windows: "Windows", mac: "macOS", linux: "Linux", android: "Android", ios: "iOS" };
const WEBRTC_LABEL = { protect: tr("Protect my IP"), public_only: tr("Hide local addresses"), default: tr("Browser default") } as const;

/** New profile — live summary (ডান panel) */
const OverviewContain = () => {
  const s = useProfileStore();
  const e = ENGINES[s.engine];
  const sites = s.accounts.map((a) => normalizeSite(a.site)).filter(Boolean);
  const startCount = s.startUrls.split("\n").filter((u) => u.trim()).length;

  const proxyMatch = tr("Match the proxy");
  const here = tr("This computer");
  const rows: [string, React.ReactNode][] = [
    [tr("Name"), s.name || <span className="text-subtle-foreground">{tr("Untitled")}</span>],
    [tr("Tags"), s.tags.length ? s.tags.join(", ") : "—"],
    [tr("Browser"), `${e.name} · ${s.engineVersion === "auto" ? tr("Auto") : s.engineVersion}`],
    [tr("System"), OS_LABEL[s.os]],
    [
      tr("Network"),
      s.proxyMode === "saved"
        ? s.savedProxyId
          ? tr("Saved · {address}", { address: `${s.proxyHost}${s.proxyPort ? `:${s.proxyPort}` : ""}` })
          : tr("Saved proxy — not chosen")
        : s.proxyMode === "none" || !s.proxyHost
        ? tr("Direct")
        : `${s.proxyType.toUpperCase()} · ${s.proxyHost}${s.proxyPort ? `:${s.proxyPort}` : ""}`,
    ],
    [tr("Accounts"), sites.length ? sites.join(", ") : "—"],
    [tr("Start pages"), startCount ? String(startCount) : "—"],
    [tr("Cookies"), s.cookie ? tr("Imported") : "—"],
    ["WebRTC", WEBRTC_LABEL[s.webrtc]],
    [tr("Time zone"), s.timezoneMode === "proxy" ? proxyMatch : s.timezoneMode === "system" ? here : s.timezone],
    [tr("Location"), s.locationMode === "proxy" ? proxyMatch : s.locationMode === "block" ? tr("Blocked") : here],
    [tr("Language"), s.languageMode === "proxy" ? proxyMatch : s.languageMode === "system" ? here : s.language],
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
        <p className="mb-1 text-muted-foreground">{tr("User-Agent")}</p>
        <p className="break-all rounded-md bg-card p-2 font-mono text-xs text-foreground">{s.userAgent || "—"}</p>
      </div>
    </div>
  );
};

export default OverviewContain;
