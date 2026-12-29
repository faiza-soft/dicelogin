"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Layers, LayoutGrid, Loader2, Play, Square } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import { cn } from "@/lib/utils";
import { tr, trn } from "@/i18n/t";

type Open = { id: string; name: string; number?: number; browserType: string };
type SyncState = { mainId: string; followerIds: string[] } | null;

/** The synchronizer's state, kept up to date from the app (it can stop by itself when the main window closes) */
export function useWindowSync() {
  const [state, setState] = useState<SyncState>(null);
  useEffect(() => {
    const api = window.dicelogin?.windows;
    if (!api) return;
    void api.syncState().then((r) => r.ok && setState(r.data));
    return api.onSync((e) => {
      setState(e.state);
      if (e.message) toast(e.message);
    });
  }, []);
  return state;
}

/** Profiles → Windows: arrange the open windows, and the synchronizer */
export default function WindowsDialog({ open, profiles, sync, onClose }: { open: boolean; profiles: Open[]; sync: SyncState; onClose: () => void }) {
  const api = typeof window !== "undefined" ? window.dicelogin?.windows : undefined;
  // DiceFox on a Firefox without DiceLogin's script (one chosen in Settings) can't be moved or followed
  const [unsupported, setUnsupported] = useState<string[]>([]);
  useEffect(() => {
    if (!open || !api) return;
    void api.unsupported?.().then((r) => r.ok && setUnsupported(r.data));
  }, [open, api]);
  const chrome = profiles.filter((p) => !unsupported.includes(p.id));
  const firefox = profiles.length - chrome.length;
  const [pickedMain, setMainId] = useState<string | null>(null);
  const [pickedFollowers, setFollowers] = useState<Set<string> | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // while it runs: what runs; otherwise what was picked, or the first open profile as main and all others following
  const ids = chrome.map((p) => p.id);
  const mainId = sync ? sync.mainId : pickedMain && ids.includes(pickedMain) ? pickedMain : (ids[0] ?? null);
  const followers = sync ? new Set(sync.followerIds) : (pickedFollowers ?? new Set(ids.filter((id) => id !== mainId)));

  const arrange = async (layout: "grid" | "cascade") => {
    if (!api) return;
    setBusy(layout);
    const r = await api.arrange(layout);
    setBusy(null);
    if (!r.ok) toast.error(r.error);
    else toast.success(trn(r.data.moved, "Arranged {n} window", "Arranged {n} windows"));
  };

  const start = async () => {
    if (!api || !mainId) return;
    setBusy(tr("sync"));
    const r = await api.startSync(mainId, [...followers].filter((id) => id !== mainId));
    setBusy(null);
    if (!r.ok) toast.error(r.error);
    else toast.success(tr("Synchronizer on — what you do in the main window is done in the others"));
  };

  const stop = async () => {
    if (!api) return;
    setBusy(tr("sync"));
    await api.stopSync();
    setBusy(null);
  };

  const label = (p: Open) => `${p.number ? `#${p.number} ` : ""}${p.name}`;
  const running = !!sync;
  const chosen = [...followers].filter((id) => id !== mainId).length;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{tr("Windows")}</DialogTitle>
          <DialogDescription>{tr("Arrange the open profiles’ windows, or work in many at once with the synchronizer.")}</DialogDescription>
        </DialogHeader>

        <section className="space-y-2">
          <p className="text-sm font-medium text-foreground">{tr("Arrange")}</p>
          <div className="flex gap-2">
            <button type="button" disabled={!chrome.length || !!busy} onClick={() => void arrange("grid")} className={btn.secondary}>
              {busy === "grid" ? <Loader2 size={14} className="animate-spin" /> : <LayoutGrid size={14} />} {tr("Side by side")}
            </button>
            <button type="button" disabled={!chrome.length || !!busy} onClick={() => void arrange("cascade")} className={btn.secondary}>
              {busy === "cascade" ? <Loader2 size={14} className="animate-spin" /> : <Layers size={14} />} {tr("Stacked")}
            </button>
          </div>
        </section>

        <section className="space-y-2">
          <p className="text-sm font-medium text-foreground">{tr("Synchronizer")}</p>
          <p className="text-xs text-muted-foreground">
            {tr("Clicks, scrolling, typing, keys and the addresses you go to in the main window are done in the windows that follow it. Arrange them side by side first, so each page has the same layout.")}
          </p>
          {chrome.length < 2 ? (
            <p className="rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">{tr("Open at least two profiles.")}</p>
          ) : (
            <div className="max-h-64 overflow-auto rounded-md border border-border">
              {chrome.map((p) => {
                const isMain = p.id === mainId;
                return (
                  <div key={p.id} className="flex items-center gap-3 border-b border-border px-3 py-2 text-sm last:border-0">
                    <span className="min-w-0 flex-1 truncate">
                      {label(p)}
                      {p.browserType === "firefox" && <span className="ml-1.5 text-xs text-muted-foreground">DiceFox</span>}
                    </span>
                    <label className={cn("flex items-center gap-1.5 text-xs", running && "opacity-60")}>
                      <input type="radio" name="sync-main" disabled={running} checked={isMain} onChange={() => setMainId(p.id)} /> {tr("Main")}
                    </label>
                    <label className={cn("flex items-center gap-1.5 text-xs", (running || isMain) && "opacity-60")}>
                      <input
                        type="checkbox"
                        disabled={running || isMain}
                        checked={!isMain && followers.has(p.id)}
                        onChange={(e) => {
                          const next = new Set(followers);
                          if (e.target.checked) next.add(p.id);
                          else next.delete(p.id);
                          setFollowers(next);
                        }}
                      />{" "}
                      {tr("Follows")}
                    </label>
                  </div>
                );
              })}
            </div>
          )}
          {firefox > 0 && (
            <p className="text-xs text-muted-foreground">
              {trn(firefox, "{n} DiceFox profile runs on a Firefox you chose in Settings, which can’t be arranged or synchronized. The DiceFox that DiceLogin downloads can.", "{n} DiceFox profiles run on a Firefox you chose in Settings, which can’t be arranged or synchronized. The DiceFox that DiceLogin downloads can.")}
            </p>
          )}
          <div className="flex justify-end">
            {running ? (
              <button type="button" disabled={busy === "sync"} onClick={() => void stop()} className={btn.secondary}>
                <Square size={14} /> {tr("Stop synchronizer")}
              </button>
            ) : (
              <button type="button" disabled={chrome.length < 2 || !mainId || !chosen || busy === "sync"} onClick={() => void start()} className={btn.primary}>
                {busy === "sync" ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />} {tr("Start")}{chosen ? tr(" ({chosen} following)", { chosen }) : ""}
              </button>
            )}
          </div>
        </section>
      </DialogContent>
    </Dialog>
  );
}
