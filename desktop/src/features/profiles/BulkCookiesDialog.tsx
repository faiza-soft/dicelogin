"use client";

// Cookies of many profiles at once:
//  - Export: one JSON file with each profile's cookies (or only one site's), to keep or to bring back later
//  - Import: that file back (each profile gets its own cookies, matched by id), or any cookie list added to all
import { useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { Download, FileUp, Loader2, Upload } from "lucide-react";
import api from "@/lib/api";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import { TextInput } from "@/features/dashboard/components/newProfile/fields";
import { logCookiesEvent } from "@/services/template.service";
import { askPin } from "@/store/pinStore";
import { useCan } from "@/store/workspaceStore";
import { cn } from "@/lib/utils";
import type { Cookie } from "@/lib/cookieFormats";
import { tr, trn } from "@/i18n/t";

export type BulkCookieTarget = { id: string; name: string; browserType: string; hasPin?: boolean };

/** What Export writes (and Import reads back) */
export type BulkCookieFile = { dicelogin: "cookies"; profiles: { id: string; name: string; cookies: Cookie[] }[] };

export const readBulkCookieFile = (text: string): BulkCookieFile | null => {
  try {
    const data = JSON.parse(text) as Partial<BulkCookieFile>;
    if (data?.dicelogin !== "cookies" || !Array.isArray(data.profiles)) return null;
    const profiles = data.profiles.filter((p) => p && typeof p.id === "string" && Array.isArray(p.cookies));
    return { dicelogin: "cookies", profiles };
  } catch {
    return null;
  }
};

/** a cookie belongs to the site ("google.com" takes accounts.google.com too) */
export const onSite = (c: Cookie, site: string) => {
  const s = site.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^\./, "");
  if (!s) return true;
  const d = c.domain.toLowerCase().replace(/^\./, "");
  return d === s || d.endsWith(`.${s}`);
};

const errorOf = (err: unknown, fallback: string) => (err as AxiosError<{ message?: string }>).response?.data?.message || fallback;

export default function BulkCookiesDialog({
  profiles,
  running,
  onClose,
}: {
  profiles: BulkCookieTarget[];
  /** ids of profiles open on this computer */
  running: Set<string>;
  onClose: () => void;
}) {
  const can = useCan();
  const desktop = typeof window !== "undefined" ? window.dicelogin?.browser : undefined;
  const [tab, setTab] = useState<"export" | "import">(can.export ? "export" : "import");
  const [site, setSite] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);

  /** a profile with a PIN asks for it first; no PIN: left out */
  const unlocked = async (p: BulkCookieTarget) => (p.hasPin ? askPin(p.id, p.name).then(() => true, () => false) : true);
  const label = (p: BulkCookieTarget) => p.name || tr("Untitled profile");

  const exportAll = async () => {
    if (!desktop?.getCookies || !desktop.saveFile) return;
    const out: BulkCookieFile = { dicelogin: "cookies", profiles: [] };
    const failed: string[] = [];
    for (const [i, p] of profiles.entries()) {
      setBusy(tr("Reading {value} of {count}…", { value: i + 1, count: profiles.length }));
      if (!(await unlocked(p))) {
        failed.push(`${label(p)}: ${tr("the PIN wasn't entered")}`);
        continue;
      }
      const r = await desktop.getCookies(p.id, p.browserType);
      if (!r.ok) {
        failed.push(`${label(p)}: ${r.error}`);
        continue;
      }
      const cookies = r.data.filter((c) => onSite(c, site));
      out.profiles.push({ id: p.id, name: p.name, cookies });
    }
    setBusy(null);
    setProblems(failed);
    if (!out.profiles.length) return;
    const tag = site.trim() ? `-${site.trim().replace(/[^\w.-]+/g, "-").slice(0, 40)}` : "";
    const r = await desktop.saveFile(`cookies-${out.profiles.length}-profiles${tag}.json`, JSON.stringify(out, null, 2));
    if (!r.ok) toast.error(r.error);
    else if (r.data.saved) {
      for (const p of out.profiles) void logCookiesEvent(p.id, "export", p.cookies.length, "bulk");
      const total = out.profiles.reduce((n, p) => n + p.cookies.length, 0);
      toast.success(tr("Exported {total} cookies from {count} profiles", { total, count: out.profiles.length }));
    }
  };

  const pickFile = async () => {
    const r = await window.dicelogin?.browser?.openTextFile?.();
    if (!r) return;
    if (!r.ok) toast.error(r.error);
    else if (r.data) setText(r.data.text);
  };

  const importAll = async () => {
    if (!desktop?.addCookies || !text.trim()) return;
    // a file from Export: each profile its own cookies; anything else: the same list for all of them
    const file = readBulkCookieFile(text);
    let forAll: Cookie[] | null = null;
    if (!file) {
      setBusy(tr("Reading the cookies…"));
      try {
        const { data } = await api.post<{ cookies: Cookie[]; errors: string[] }>("/profiles/cookies/preview", { text });
        if (!data.cookies.length) {
          setBusy(null);
          toast.error(data.errors[0] ?? tr("No cookies found in it."));
          return;
        }
        forAll = data.cookies;
      } catch (err) {
        setBusy(null);
        toast.error(errorOf(err, tr("Could not read the cookies.")));
        return;
      }
    }
    const failed: string[] = [];
    let done = 0;
    let skipped = 0;
    for (const [i, p] of profiles.entries()) {
      const cookies = forAll ?? file!.profiles.find((x) => x.id === p.id)?.cookies;
      if (!cookies) {
        skipped++;
        continue;
      }
      setBusy(tr("Adding to {value} of {count}…", { value: i + 1, count: profiles.length }));
      if (p.browserType === "firefox" && running.has(p.id)) {
        failed.push(`${label(p)}: ${tr("close it first")}`);
        continue;
      }
      if (!(await unlocked(p))) {
        failed.push(`${label(p)}: ${tr("the PIN wasn't entered")}`);
        continue;
      }
      const r = await desktop.addCookies(p.id, p.browserType, JSON.stringify(cookies));
      if (!r.ok) failed.push(`${label(p)}: ${r.error}`);
      else {
        done++;
        void logCookiesEvent(p.id, "edit", r.data);
      }
    }
    setBusy(null);
    if (skipped) failed.push(trn(skipped, "{n} selected profile isn't in the file", "{n} selected profiles aren't in the file"));
    setProblems(failed);
    if (done) toast.success(trn(done, "Cookies added to {n} profile", "Cookies added to {n} profiles"));
  };

  const fromFile = readBulkCookieFile(text);

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{tr("Cookies of {count} profiles", { count: profiles.length })}</DialogTitle>
          <DialogDescription>{tr("Cookies are read from and written to the profiles on this computer.")}</DialogDescription>
        </DialogHeader>

        <div className="flex gap-1 rounded-md bg-muted p-1 text-sm" role="tablist">
          {(can.export ? (["export", "import"] as const) : (["import"] as const)).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => {
                setTab(t);
                setProblems([]);
              }}
              className={cn("flex-1 rounded px-3 py-1.5 font-medium", tab === t ? "bg-card text-foreground shadow-sm" : "text-muted-foreground")}
            >
              {t === "export" ? tr("Export") : tr("Import")}
            </button>
          ))}
        </div>

        {tab === "export" ? (
          <div className="space-y-2">
            <label htmlFor="bulk-cookie-site" className="text-sm font-medium text-foreground">
              {tr("Only one site (optional)")}
            </label>
            <TextInput id="bulk-cookie-site" value={site} onChange={(e) => setSite(e.target.value)} placeholder="facebook.com" />
            <p className="text-xs text-muted-foreground">
              {tr("One JSON file with each profile's cookies. Import brings them back to the same profiles.")}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={7}
              spellCheck={false}
              aria-label={tr("Cookies")}
              placeholder={tr("Paste cookies (JSON, Netscape, Base64…) or open a file Export made")}
              className="w-full rounded-md border border-border bg-background p-2 font-mono text-xs text-foreground"
            />
            <div className="flex items-center justify-between gap-2">
              <button type="button" onClick={() => void pickFile()} className={btn.secondary} disabled={!!busy}>
                <FileUp size={14} /> {tr("Open file")}
              </button>
              <p className="text-xs text-muted-foreground">
                {fromFile
                  ? tr("A file from Export: {count} profiles, each gets its own cookies.", { count: fromFile.profiles.length })
                  : tr("Added to every selected profile. Cookies they already have stay.")}
              </p>
            </div>
          </div>
        )}

        {problems.length > 0 && (
          <ul className="max-h-32 space-y-0.5 overflow-auto rounded-md border border-destructive/30 bg-destructive/5 p-2 text-xs text-destructive">
            {problems.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        )}

        <DialogFooter className="items-center gap-2">
          {busy && <span className="mr-auto text-xs text-muted-foreground">{busy}</span>}
          <button type="button" onClick={onClose} className={btn.secondary} disabled={!!busy}>
            {tr("Close")}
          </button>
          {tab === "export" ? (
            <button type="button" onClick={() => void exportAll()} className={btn.primary} disabled={!!busy || !desktop?.getCookies}>
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} {tr("Export")}
            </button>
          ) : (
            <button type="button" onClick={() => void importAll()} className={btn.primary} disabled={!!busy || !text.trim() || !desktop?.addCookies}>
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} {tr("Import")}
            </button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
