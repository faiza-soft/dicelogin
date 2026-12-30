"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Globe, Loader2 } from "lucide-react";
import { tr } from "@/i18n/t";
import { bannerDownloads } from "./bannerDownloads";

const NAME = { chromium: "DiceCore", firefox: "DiceFox" } as const;
const LATER = "dicelogin.engine-updates-later";
const LATER_MS = 3 * 24 * 60 * 60 * 1000;

const keyOf = (updates: DiceLoginEngineUpdate[]) => updates.map((u) => `${u.engine}/${u.major}${u.stealth ? "s" : ""}`).join(",");

/** "Later" hides these versions for three days; a newer one shows at once */
const putOff = (key: string) => {
  try {
    const v = JSON.parse(localStorage.getItem(LATER) ?? "null") as { key: string; until: number } | null;
    return !!v && v.key === key && v.until > Date.now();
  } catch {
    return false;
  }
};

/** Above the dashboard: a new DiceCore / DiceFox version is out, "Update" downloads it and shows how far it is */
export default function EngineUpdateBanner() {
  const [updates, setUpdates] = useState<DiceLoginEngineUpdate[]>([]);
  const [mode, setMode] = useState<DiceLoginEngineSettings["engineUpdates"]>("ask");
  const [hidden, setHidden] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<DiceLoginEngineProgress | null>(null);

  useEffect(() => {
    const api = window.dicelogin?.engines;
    if (!api?.onCheck || !api.checkStatus) return;
    const show = async (c: DiceLoginEngineCheck) => {
      // the setting may have changed since
      const s = await api.settings?.();
      if (s) setMode(s.engineUpdates);
      setUpdates(c.updates);
    };
    void api.checkStatus().then((r) => (r.ok ? show(r.data) : undefined));
    const offCheck = api.onCheck((c) => void show(c));
    const offProgress = api.onProgress((p) => setProgress(bannerDownloads.has(`${p.engine}/${p.major}`) ? p : null));
    return () => {
      offCheck();
      offProgress();
    };
  }, []);

  const key = keyOf(updates);
  if (!busy && (mode !== "ask" || updates.length === 0 || hidden === key || putOff(key))) return null;

  const update = async () => {
    const keys = updates.map((u) => `${u.engine}/${u.major}`);
    keys.forEach((k) => bannerDownloads.add(k));
    setBusy(true);
    try {
      const r = await window.dicelogin!.engines!.update!();
      if (r.ok && r.data) toast.success(tr("Browsers updated. Profiles on Auto use the new version the next time they open."));
      else toast.error(tr("The browser update couldn't download. Check the internet connection and try again."));
    } finally {
      keys.forEach((k) => bannerDownloads.delete(k));
      setBusy(false);
      setProgress(null);
    }
  };

  const later = () => {
    localStorage.setItem(LATER, JSON.stringify({ key, until: Date.now() + LATER_MS }));
    setHidden(key);
  };

  return (
    <div role="status" className="flex flex-wrap items-center gap-3 border-b border-border bg-primary-soft px-6 py-2 text-sm">
      {busy ? <Loader2 size={16} className="animate-spin text-primary" /> : <Globe size={16} className="text-primary" />}
      {busy ? (
        <p className="flex-1 text-foreground">
          <span className="font-medium">
            {progress ? `${NAME[progress.engine]} ${progress.major} · ` : ""}
            {progress?.stage === "extract" ? tr("Unpacking…") : tr("Downloading {percent}%", { percent: progress?.percent ?? 0 })}
          </span>
          <span className="text-muted-foreground"> {tr("Open profiles keep running.")}</span>
        </p>
      ) : (
        <>
          <p className="flex-1 text-foreground">
            <span className="font-medium">
              {tr("New browser version: {names}", { names: updates.map((u) => `${NAME[u.engine]} ${u.major}${u.stealth ? ` (${tr("Stealth")})` : ""}`).join(", ") })}
            </span>
            <span className="text-muted-foreground"> {tr("Profiles with a fixed version stay on it.")}</span>
          </p>
          <button
            type="button"
            onClick={() => void update()}
            className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary-hover"
          >
            {tr("Update")}
          </button>
          <button
            type="button"
            onClick={later}
            className="inline-flex h-8 items-center rounded-md px-3 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            {tr("Later")}
          </button>
        </>
      )}
    </div>
  );
}
