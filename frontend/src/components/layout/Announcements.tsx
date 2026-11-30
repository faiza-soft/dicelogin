"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Info, Wrench, X } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

type Announcement = { id: string; title: string; body: string; level: "info" | "warning" | "critical" };
type Status = { maintenance: { enabled: boolean; message: string }; announcements: Announcement[] };

const KEY = "dicelogin.dismissed-announcements";

const readDismissed = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[];
  } catch {
    return [];
  }
};

/** Maintenance notice + announcements from DiceLogin staff (website audience). Info/warning can be dismissed. */
export default function Announcements() {
  const [status, setStatus] = useState<Status | null>(null);
  // read once on the client (this component only renders after sign-in, never on the server)
  const [dismissed, setDismissed] = useState<string[]>(() => (typeof window === "undefined" ? [] : readDismissed()));

  useEffect(() => {
    api<Status>("/public/status", { query: { audience: "web" }, noWorkspace: true })
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);

  if (!status) return null;
  const dismiss = (id: string) => {
    const next = [...dismissed, id].slice(-50);
    setDismissed(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable */
    }
  };
  const visible = status.announcements.filter((a) => a.level === "critical" || !dismissed.includes(a.id));

  return (
    <div className="space-y-2 empty:hidden">
      {status.maintenance.enabled && (
        <div role="status" className="flex items-start gap-3 rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-foreground">
          <Wrench size={16} className="mt-0.5 shrink-0 text-warning" />
          <span>
            <span className="font-medium">Maintenance in progress.</span>{" "}
            {status.maintenance.message || "Profiles can't be changed or opened for a short while."}
          </span>
        </div>
      )}
      {visible.map((a) => (
        <div
          key={a.id}
          role="status"
          className={cn(
            "flex items-start gap-3 rounded-lg border px-4 py-3 text-sm text-foreground",
            a.level === "critical" ? "border-destructive/40 bg-destructive/5" : a.level === "warning" ? "border-warning/40 bg-warning/5" : "border-info/30 bg-info/5",
          )}
        >
          {a.level === "info" ? (
            <Info size={16} className="mt-0.5 shrink-0 text-info" />
          ) : (
            <AlertTriangle size={16} className={cn("mt-0.5 shrink-0", a.level === "critical" ? "text-destructive" : "text-warning")} />
          )}
          <span className="min-w-0 flex-1">
            <span className="font-medium">{a.title}</span> <span className="whitespace-pre-line text-foreground/85">{a.body}</span>
          </span>
          {a.level !== "critical" && (
            <button aria-label="Dismiss" onClick={() => dismiss(a.id)} className="shrink-0 text-muted-foreground hover:text-foreground">
              <X size={15} />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
