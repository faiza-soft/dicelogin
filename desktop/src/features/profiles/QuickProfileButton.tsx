"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Loader2, Zap } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import { Select, TextInput } from "@/features/dashboard/components/newProfile/fields";
import { cn } from "@/lib/utils";
import { listProxies, type SavedProxy } from "@/services/proxy.service";
import { hostProfileOs } from "@/store/createNewProfileStore";
import { useRunStore } from "@/store/runStore";
import { tr } from "@/i18n/t";

const KEY = "dicelogin.quickProfile";
const NO_PROXY = "none";
type Settings = { browserType: "chromium" | "firefox"; proxyId: string; url: string };
const DEFAULTS: Settings = { browserType: "chromium", proxyId: NO_PROXY, url: "" };

/** Kept on this computer, so the next quick profile opens the same way */
const readSettings = (): Settings => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>;
    return { browserType: s.browserType === "firefox" ? "firefox" : "chromium", proxyId: s.proxyId || NO_PROXY, url: s.url ?? "" };
  } catch {
    return DEFAULTS;
  }
};

const webAddress = (text: string) => {
  const t = text.trim();
  return !t ? null : /^https?:\/\//i.test(t) ? t : `https://${t}`;
};

/** One click opens a temporary profile; the arrow sets its browser, proxy and start page */
export default function QuickProfileButton() {
  const openQuick = useRunStore((s) => s.openQuick);
  const [busy, setBusy] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [form, setForm] = useState<Settings>(DEFAULTS);
  const [proxies, setProxies] = useState<SavedProxy[] | null>(null);

  useEffect(() => {
    if (!choosing) return;
    void listProxies()
      .then(setProxies)
      .catch(() => setProxies([]));
  }, [choosing]);

  // the chosen proxy may have been deleted meanwhile
  const proxyId = proxies?.some((p) => p.id === form.proxyId) ? form.proxyId : NO_PROXY;

  const start = async (s: Settings) => {
    setBusy(true);
    try {
      await openQuick({ browserType: s.browserType, os: hostProfileOs(), savedProxyId: s.proxyId === NO_PROXY ? null : s.proxyId, url: webAddress(s.url) });
    } finally {
      setBusy(false);
    }
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const next = { ...form, proxyId };
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* no storage: only this one opens this way */
    }
    setChoosing(false);
    void start(next);
  };

  return (
    <>
      <div className="inline-flex">
        <button
          onClick={() => void start(readSettings())}
          disabled={busy}
          title={tr("Open a temporary profile. Everything in it is deleted when you close it.")}
          className={cn(btn.secondary, "rounded-r-none border-r-0")}
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Zap size={16} />} {tr("Quick profile")}
        </button>
        <button
          aria-label={tr("Quick profile options")}
          title={tr("Browser, proxy and start page")}
          disabled={busy}
          onClick={() => {
            setForm(readSettings());
            setChoosing(true);
          }}
          className={cn(btn.secondary, "rounded-l-none px-2")}
        >
          <ChevronDown size={14} />
        </button>
      </div>
      <Dialog open={choosing} onOpenChange={setChoosing}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={save} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{tr("Quick profile")}</DialogTitle>
              <DialogDescription>
                {tr("A temporary browser. When you close it, its cookies, history and saved sites are deleted for good. It counts as one of your plan's profiles while it's open.")}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <label htmlFor="quick-browser" className="text-sm font-medium text-foreground">
                {tr("Browser")}
              </label>
              <Select
                id="quick-browser"
                value={form.browserType}
                onChange={(v) => setForm({ ...form, browserType: v as Settings["browserType"] })}
                options={[
                  { value: "chromium", label: tr("DiceCore (Chromium)") },
                  { value: "firefox", label: tr("DiceFox (Firefox)") },
                ]}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="quick-proxy" className="text-sm font-medium text-foreground">
                {tr("Proxy")}
              </label>
              <Select
                id="quick-proxy"
                value={proxyId}
                onChange={(v) => setForm({ ...form, proxyId: v })}
                options={[
                  { value: NO_PROXY, label: tr("No proxy") },
                  ...(proxies ?? []).map((p) => ({ value: p.id, label: `${p.name || p.host} · ${p.type.toUpperCase()} ${p.host}:${p.port}` })),
                ]}
              />
              {proxies !== null && proxyId === NO_PROXY && <p className="text-xs text-muted-foreground">{tr("Sites see your real IP address.")}</p>}
            </div>
            <div className="space-y-1.5">
              <label htmlFor="quick-url" className="text-sm font-medium text-foreground">
                {tr("Start page")}
              </label>
              <TextInput id="quick-url" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder={tr("example.com (optional)")} maxLength={500} />
            </div>
            <DialogFooter>
              <button type="button" className={btn.ghost} onClick={() => setChoosing(false)}>
                {tr("Cancel")}
              </button>
              <button type="submit" className={btn.primary} disabled={proxies === null}>
                <Zap size={14} /> {tr("Save and open")}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
