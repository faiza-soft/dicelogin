"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, ArrowDownToLine, Info, Loader2, Wrench, X } from "lucide-react";
import api from "@/lib/api";
import { cn } from "@/lib/utils";
import { SITE_URL } from "@/constants/data";
import { useUpdateStatus } from "./useUpdateStatus";
import { tr } from "@/i18n/t";

// Notices from DiceLogin (Admin → Announcements / Releases / System):
//  - maintenance mode
//  - announcements for the desktop app (info / warning can be dismissed)
//  - "update required" when this version is older than the minimum — blocks the app until updated

type Announcement = { id: string; title: string; body: string; level: "info" | "warning" | "critical" };
type Status = {
  maintenance: { enabled: boolean; message: string };
  minimumDesktopVersion: string;
  latest: { version: string; downloadUrl: string; downloads?: Record<string, string> } | null;
  announcements: Announcement[];
  updateRequired?: boolean;
};

const DISMISSED = "dicelogin.dismissed-announcements";

/** The Windows installer on Windows; on a Mac or Linux the website's download page (it picks the right file) */
const installerLink = (latest: Status["latest"]) => {
  if (!latest) return "";
  const windows = latest.downloads?.windows || latest.downloadUrl;
  return /win/i.test(navigator.platform) && windows ? windows : `${SITE_URL}/download`;
};
const REFRESH_MS = 15 * 60 * 1000;

const readDismissed = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(DISMISSED) ?? "[]") as string[];
  } catch {
    return [];
  }
};

export default function ServiceNotice() {
  const update = useUpdateStatus();
  const version = update?.version;
  const [status, setStatus] = useState<Status | null>(null);
  const [dismissed, setDismissed] = useState<string[]>(() => (typeof window === "undefined" ? [] : readDismissed()));
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () =>
      api
        .get<Status>("/public/status", { params: { audience: "desktop", ...(version ? { version } : {}) } })
        .then(({ data }) => alive && setStatus(data))
        .catch(() => undefined); // offline — try again later
    void load();
    const t = setInterval(load, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [version]);

  if (!status) return null;

  if (status.updateRequired) {
    const ready = update?.state === "ready";
    const downloading = update?.state === "downloading" ? update.percent : null;
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/95 p-6 backdrop-blur">
        <div className="w-full max-w-md rounded-xl border border-border bg-card p-7 text-center shadow-xl">
          <span className="mx-auto flex size-12 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <ArrowDownToLine size={22} />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-foreground">{tr("Please update DiceLogin")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {tr("This version ({version}) is no longer supported. Version {minimumDesktopVersion} or newer is needed to keep your profiles safe and working.", { version, minimumDesktopVersion: status.minimumDesktopVersion })}
          </p>
          <div className="mt-6 flex flex-col gap-2">
            {ready ? (
              <button
                onClick={() => void window.dicelogin?.update?.install()}
                className="h-10 rounded-md bg-primary text-sm font-medium text-primary-foreground hover:bg-primary-hover"
              >
                {tr("Restart and update")}
              </button>
            ) : downloading !== null ? (
              <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Loader2 size={14} className="animate-spin" /> {tr("Downloading the update… {round}%", { round: Math.round(downloading) })}
              </p>
            ) : (
              <button
                disabled={checking}
                onClick={async () => {
                  setChecking(true);
                  await window.dicelogin?.update?.check();
                  setChecking(false);
                }}
                className="flex h-10 items-center justify-center gap-2 rounded-md bg-primary text-sm font-medium text-primary-foreground hover:bg-primary-hover disabled:opacity-60"
              >
                {checking && <Loader2 size={14} className="animate-spin" />} {tr("Get the update")}
              </button>
            )}
            {status.latest && (
              <a href={installerLink(status.latest)} target="_blank" rel="noreferrer" className="text-sm font-medium text-primary hover:underline">
                {tr("Or download the installer")}
              </a>
            )}
          </div>
        </div>
      </div>
    );
  }

  const dismiss = (id: string) => {
    const next = [...dismissed, id].slice(-50);
    setDismissed(next);
    try {
      localStorage.setItem(DISMISSED, JSON.stringify(next));
    } catch {
      /* storage unavailable */
    }
  };
  const visible = status.announcements.filter((a) => a.level === "critical" || !dismissed.includes(a.id));
  if (!status.maintenance.enabled && visible.length === 0) return null;

  return (
    <div className="shrink-0">
      {status.maintenance.enabled && (
        <div role="status" className="flex items-center gap-3 border-b border-border bg-warning/10 px-6 py-2 text-sm text-foreground">
          <Wrench size={16} className="text-warning" />
          <p className="flex-1">
            <span className="font-medium">{tr("Maintenance in progress.")}</span>{" "}
            {status.maintenance.message || tr("Profiles can't be changed or opened for a short while.")}
          </p>
        </div>
      )}
      {visible.map((a) => (
        <div
          key={a.id}
          role="status"
          className={cn(
            "flex items-center gap-3 border-b border-border px-6 py-2 text-sm text-foreground",
            a.level === "critical" ? "bg-destructive/10" : a.level === "warning" ? "bg-warning/10" : "bg-info/10",
          )}
        >
          {a.level === "info" ? (
            <Info size={16} className="shrink-0 text-info" />
          ) : (
            <AlertTriangle size={16} className={cn("shrink-0", a.level === "critical" ? "text-destructive" : "text-warning")} />
          )}
          <p className="min-w-0 flex-1">
            <span className="font-medium">{a.title}</span> <span className="text-foreground/85">{a.body}</span>
          </p>
          {a.level !== "critical" && (
            <button aria-label={tr("Dismiss")} onClick={() => dismiss(a.id)} className="shrink-0 text-muted-foreground hover:text-foreground">
              <X size={15} />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
