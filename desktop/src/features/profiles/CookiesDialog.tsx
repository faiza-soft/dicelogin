"use client";

import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { ChevronDown, ChevronRight, Copy, Download, Loader2, Plus, Search, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import { Select } from "@/features/dashboard/components/newProfile/fields";
import { FORMAT_EXT, FORMAT_LABEL, bySite, cookieKey, formatCookies, type Cookie, type CookieFormat } from "@/lib/cookieFormats";
import { logCookiesEvent } from "@/services/template.service";
import { cn } from "@/lib/utils";
import { askPin } from "@/store/pinStore";
import { useCan } from "@/store/workspaceStore";
import { tr } from "@/i18n/t";

type Target = { id: string; name: string; browserType: string; hasPin?: boolean } | null;

const fieldCls = "h-8 w-full rounded-md border border-input bg-card px-2 text-xs outline-none focus:border-foreground/40";

const isoDay = (sec?: number) => (sec ? new Date(sec * 1000).toISOString().slice(0, 10) : "");

/** Profile → Cookies: see, edit, delete and export the profile's cookies on this computer */
export default function CookiesDialog({ profile, running, onClose }: { profile: Target; running: boolean; onClose: () => void }) {
  const can = useCan();
  const [cookies, setCookies] = useState<Cookie[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [format, setFormat] = useState<CookieFormat>("json");
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ domain: "", name: "", value: "", path: "/" });

  const desktop = typeof window !== "undefined" ? window.dicelogin?.browser : undefined;
  const firefox = profile?.browserType === "firefox";

  useEffect(() => {
    if (!profile || !desktop?.getCookies) return;
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset when another profile is opened
    setCookies(null);
    setError(null);
    setDirty(false);
    // a profile with a PIN: the PIN first (the cookies are on this computer, the check is on the server)
    const unlocked = profile.hasPin ? askPin(profile.id, profile.name).then(() => true, () => false) : Promise.resolve(true);
    void unlocked.then(async (ok) => {
      if (!alive) return;
      if (!ok) {
        setError(tr("The PIN wasn't entered."));
        return;
      }
      const r = await desktop.getCookies(profile.id, profile.browserType);
      if (!alive) return;
      if (r.ok) setCookies(r.data);
      else setError(r.error);
    });
    return () => {
      alive = false;
    };
  }, [profile, desktop]);

  const sites = useMemo(() => {
    const term = q.trim().toLowerCase();
    return bySite((cookies ?? []).filter((c) => !term || c.domain.includes(term) || c.name.toLowerCase().includes(term)));
  }, [cookies, q]);

  /** with a search: only the cookies it shows are exported or copied (a small export of the one site you need) */
  const filtered = q.trim() !== "";
  const picked = filtered ? sites.flatMap(([, list]) => list) : (cookies ?? []);

  if (!profile) return null;

  const update = (key: string, patch: Partial<Cookie>) => {
    setCookies((list) => (list ?? []).map((c) => (cookieKey(c) === key ? { ...c, ...patch } : c)));
    setDirty(true);
  };
  const remove = (keys: string[]) => {
    setCookies((list) => (list ?? []).filter((c) => !keys.includes(cookieKey(c))));
    setDirty(true);
  };

  const add = () => {
    const domain = draft.domain.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (!domain || !draft.name.trim()) return;
    const cookie: Cookie = {
      name: draft.name.trim(),
      value: draft.value,
      domain: domain.replace(/^\./, ""),
      hostOnly: !domain.startsWith("."),
      path: draft.path || "/",
      secure: true,
      httpOnly: false,
      expires: Math.floor(Date.now() / 1000) + 365 * 86400,
    };
    setCookies((list) => [...(list ?? []).filter((c) => cookieKey(c) !== cookieKey(cookie)), cookie]);
    setDraft({ domain: "", name: "", value: "", path: "/" });
    setAdding(false);
    setDirty(true);
  };

  const save = async () => {
    if (!cookies || !desktop?.setCookies) return;
    setBusy(true);
    const r = await desktop.setCookies(profile.id, profile.browserType, JSON.stringify(cookies));
    setBusy(false);
    if (!r.ok) {
      toast.error(r.error);
      return;
    }
    void logCookiesEvent(profile.id, "edit", cookies.length);
    toast.success(tr("Saved {data} cookies", { data: r.data }));
    setDirty(false);
  };

  const exportFile = async () => {
    if (!picked.length || !desktop?.saveFile) return;
    const safe = (profile.name || "profile").replace(/[^\w.-]+/g, "-").slice(0, 60);
    const site = filtered ? `-${q.trim().replace(/[^\w.-]+/g, "-").slice(0, 40)}` : "";
    const r = await desktop.saveFile(`${safe}${site}-cookies.${FORMAT_EXT[format]}`, formatCookies(picked, format));
    if (!r.ok) toast.error(r.error);
    else if (r.data.saved) {
      void logCookiesEvent(profile.id, "export", picked.length, format);
      toast.success(tr("Cookies exported"));
    }
  };

  /** the same text Export saves, put on the clipboard to paste somewhere */
  const copyText = async () => {
    if (!picked.length) return;
    try {
      await navigator.clipboard.writeText(formatCookies(picked, format));
    } catch {
      toast.error(tr("Couldn't copy the cookies"));
      return;
    }
    void logCookiesEvent(profile.id, "export", picked.length, format);
    toast.success(tr("Copied {count} cookies", { count: picked.length }));
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="flex max-h-[88vh] flex-col sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{tr("Cookies —")} {profile.name || tr("Untitled profile")}</DialogTitle>
          <DialogDescription>
            {tr("The cookies stored for this profile on this computer. Cookies are sign-in keys — only share an export with people you trust.")}
            {firefox && running && tr(" Close the profile to save changes (Firefox locks its cookies while it runs).")}
          </DialogDescription>
        </DialogHeader>

        {!desktop?.getCookies ? (
          <p className="text-sm text-muted-foreground">{tr("Cookies can be managed in the DiceLogin desktop app.")}</p>
        ) : error ? (
          <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
        ) : !cookies ? (
          <p className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 size={16} className="animate-spin" /> {tr("Reading cookies…")}
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex h-8 min-w-48 flex-1 items-center gap-2 rounded-md border border-input px-2">
                <Search size={14} className="text-subtle-foreground" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Search site or name")} className="h-full flex-1 bg-transparent text-xs outline-none" />
              </div>
              <span className="text-xs text-muted-foreground">
                {tr("{count} cookies · {count2} sites", { count: cookies.length, count2: bySite(cookies).length })}
              </span>
              <button type="button" onClick={() => setAdding((v) => !v)} className={cn(btn.ghost, "h-8")}>
                <Plus size={14} /> {tr("Add")}
              </button>
            </div>

            {adding && (
              <div className="grid grid-cols-[1.2fr_1fr_1.4fr_0.6fr_auto] gap-2 rounded-md border border-border p-2">
                <input placeholder="example.com" value={draft.domain} onChange={(e) => setDraft({ ...draft, domain: e.target.value })} className={fieldCls} />
                <input placeholder={tr("Name")} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className={fieldCls} />
                <input placeholder={tr("Value")} value={draft.value} onChange={(e) => setDraft({ ...draft, value: e.target.value })} className={fieldCls} />
                <input placeholder="/" value={draft.path} onChange={(e) => setDraft({ ...draft, path: e.target.value })} className={fieldCls} />
                <button type="button" onClick={add} className={cn(btn.primary, "h-8")}>
                  {tr("Add")}
                </button>
              </div>
            )}

            <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto rounded-md border border-border">
              {sites.length === 0 ? (
                <p className="p-6 text-center text-sm text-muted-foreground">
                  {cookies.length ? tr("No matching cookies.") : tr("No cookies yet — open the profile and sign in somewhere.")}
                </p>
              ) : (
                sites.map(([site, list]) => {
                  const expanded = open.has(site);
                  return (
                    <div key={site} className="border-b border-border last:border-0">
                      <div className="flex items-center gap-2 px-3 py-2">
                        <button
                          type="button"
                          onClick={() => setOpen((s) => (s.has(site) ? new Set([...s].filter((x) => x !== site)) : new Set([...s, site])))}
                          className="flex flex-1 items-center gap-1.5 text-left text-sm font-medium text-foreground"
                        >
                          {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                          {site}
                          <span className="text-xs font-normal text-muted-foreground">{list.length}</span>
                        </button>
                        <button
                          type="button"
                          aria-label={tr("Delete all cookies of {site}", { site })}
                          onClick={() => remove(list.map(cookieKey))}
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                      {expanded && (
                        <table className="w-full table-fixed text-xs">
                          <thead className="bg-muted/60 text-muted-foreground">
                            <tr>
                              <th className="w-[22%] px-3 py-1.5 text-left font-medium">{tr("Name")}</th>
                              <th className="px-2 py-1.5 text-left font-medium">{tr("Value")}</th>
                              <th className="w-[16%] px-2 py-1.5 text-left font-medium">{tr("Expires")}</th>
                              <th className="w-[14%] px-2 py-1.5 text-left font-medium">{tr("Flags")}</th>
                              <th className="w-8" />
                            </tr>
                          </thead>
                          <tbody>
                            {list.map((c) => {
                              const key = cookieKey(c);
                              return (
                                <tr key={key} className="border-t border-border align-top">
                                  <td className="truncate px-3 py-1.5 font-mono text-foreground" title={`${c.hostOnly ? "" : "."}${c.domain}${c.path}`}>
                                    {c.name}
                                  </td>
                                  <td className="px-2 py-1">
                                    <input value={c.value} onChange={(e) => update(key, { value: e.target.value })} className={cn(fieldCls, "font-mono")} />
                                  </td>
                                  <td className="px-2 py-1">
                                    <input
                                      type="date"
                                      value={isoDay(c.expires)}
                                      onChange={(e) =>
                                        update(key, { expires: e.target.value ? Math.floor(new Date(`${e.target.value}T00:00:00Z`).getTime() / 1000) : undefined })
                                      }
                                      className={fieldCls}
                                      title={c.expires ? "" : tr("Session cookie")}
                                    />
                                  </td>
                                  <td className="px-2 py-1.5 text-muted-foreground">
                                    {[c.secure && "Secure", c.httpOnly && "HttpOnly", c.sameSite].filter(Boolean).join(" · ") || "—"}
                                  </td>
                                  <td className="py-1.5">
                                    <button type="button" aria-label={tr("Delete {name}", { name: c.name })} onClick={() => remove([key])} className="text-muted-foreground hover:text-destructive">
                                      <Trash2 size={13} />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}

        <DialogFooter className="flex-wrap items-center gap-2 sm:justify-between">
          {/* the team owner may keep a member from taking cookies out */}
          <div className={cn("flex items-center gap-2", !can.export && "invisible")}>
            <Select
              aria-label={tr("Export format")}
              value={format}
              onChange={(v) => setFormat(v as CookieFormat)}
              className="h-9 w-64"
              options={(Object.keys(FORMAT_LABEL) as CookieFormat[]).map((f) => ({ value: f, label: FORMAT_LABEL[f] }))}
            />
            <button
              type="button"
              onClick={exportFile}
              disabled={!picked.length}
              className={btn.secondary}
              title={filtered ? tr("Only the cookies the search shows") : tr("All the cookies — search a site to export only its cookies")}
            >
              <Download size={14} /> {tr("Export")}{filtered ? ` ${picked.length}` : ""}
            </button>
            <button
              type="button"
              onClick={copyText}
              disabled={!picked.length}
              className={btn.secondary}
              title={filtered ? tr("Only the cookies the search shows") : tr("All the cookies — search a site to copy only its cookies")}
            >
              <Copy size={14} /> {tr("Copy")}{filtered ? ` ${picked.length}` : ""}
            </button>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className={btn.secondary}>
              {tr("Close")}
            </button>
            <button type="button" onClick={save} disabled={!dirty || busy || (firefox && running)} className={btn.primary}>
              {busy && <Loader2 size={14} className="animate-spin" />} {tr("Save changes")}
            </button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
