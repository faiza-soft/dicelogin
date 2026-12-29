"use client";

import { useEffect, useMemo, useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { CircleAlert, CloudDownload, Download, FileSpreadsheet, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import api from "@/lib/api";
import { FIELD_LABEL, SHEET_TEMPLATE, readProfileSheet, sheetProfilePayload, type SheetProfile } from "@/lib/profileSheet";
import { createGroup, listGroups } from "@/services/group.service";
import { Select, TextInput } from "@/features/dashboard/components/newProfile/fields";
import { tr, trn } from "@/i18n/t";

const errMsg = (err: unknown) => (err as AxiosError<{ message?: string }>).response?.data?.message || (err as Error).message || "failed";
const OS_LABEL: Record<SheetProfile["os"], string> = { windows: "Windows", mac: "macOS", linux: "Linux", android: "Android", ios: "iOS" };

/** Profiles → Import → from another tool: a spreadsheet (AdsPower, Dolphin Anty, GoLogin, Multilogin… or our template) */
export function ImportSheetDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const [file, setFile] = useState<{ name: string; rows: string[][] } | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const sheet = useMemo(() => (file ? readProfileSheet(file.rows) : null), [file]);
  const ready = sheet?.profiles.filter((p) => !p.error) ?? [];
  const skipped = sheet?.profiles.filter((p) => p.error) ?? [];
  // straight from the other tool's API
  const [tool, setTool] = useState<"gologin" | "adspower">("gologin");
  const [token, setToken] = useState("");
  const [withCookies, setWithCookies] = useState(true);
  const [loading, setLoading] = useState<string | null>(null);
  const busy = progress !== null || loading !== null;
  useEffect(() => window.dicelogin?.browser?.onImportProgress?.((text) => setLoading(text)), []);

  const close = () => {
    if (busy) return;
    setFile(null);
    onClose();
  };

  const loadFromTool = async () => {
    const run = window.dicelogin?.browser?.importFromTool;
    if (!run) return;
    setLoading("Connecting…");
    const r = await run({ tool, token: token.trim(), cookies: withCookies });
    setLoading(null);
    if (!r.ok) toast.error(r.error);
    else if (r.data.rows.length < 2) toast.error(tr("No profiles found in {tool}.", { tool: tool === "gologin" ? "GoLogin" : "AdsPower" }));
    else setFile(r.data);
  };

  const pick = async () => {
    const r = await window.dicelogin?.browser?.openSheetFile?.();
    if (!r) return;
    if (!r.ok) toast.error(r.error);
    else if (r.data) setFile(r.data);
  };

  const saveTemplate = async () => {
    const r = await window.dicelogin?.browser?.saveFile?.("dicelogin-profiles.csv", SHEET_TEMPLATE);
    if (r && !r.ok) toast.error(r.error);
  };

  /** group names → ids; missing groups are made (a group that can't be made leaves its profiles without one) */
  const groupIds = async (names: string[]) => {
    const ids = new Map<string, string>();
    if (!names.length) return ids;
    const { groups } = await listGroups().catch(() => ({ groups: [] }));
    for (const g of groups) ids.set(g.name.toLowerCase(), g.id);
    for (const name of names) {
      if (ids.has(name.toLowerCase())) continue;
      try {
        ids.set(name.toLowerCase(), (await createGroup({ name, color: "slate" })).id);
      } catch (err) {
        toast.error(tr("Group “{name}” wasn't made — {errMsg}", { name, errMsg: errMsg(err) }));
      }
    }
    return ids;
  };

  const importAll = async () => {
    if (!ready.length) return;
    setProgress({ done: 0, total: ready.length });
    const groups = await groupIds([...new Set(ready.map((p) => p.group).filter(Boolean))]);
    let ok = 0;
    const failed: string[] = [];
    for (const p of ready) {
      try {
        await api.post("/profiles", sheetProfilePayload(p, p.group ? groups.get(p.group.toLowerCase()) ?? null : null));
        ok++;
      } catch (err) {
        failed.push(`Row ${p.row} (${p.name}): ${errMsg(err)}`);
        if ((err as AxiosError<{ error?: { code?: string } }>).response?.data?.error?.code === "PLAN_LIMIT_PROFILES") break;
      }
      setProgress({ done: ok + failed.length, total: ready.length });
    }
    setProgress(null);
    if (ok) toast.success(trn(ok, "Imported {n} profile", "Imported {n} profiles"));
    if (failed.length) toast.error(tr("{count} not imported — {value}", { count: failed.length, value: failed[0] }), { duration: 10000 });
    onDone();
    if (!failed.length) {
      setFile(null);
      onClose();
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{tr("Import from another browser")}</DialogTitle>
          <DialogDescription>
            {tr("A profile list exported from AdsPower, Dolphin Anty, GoLogin, Multilogin or any other tool, as Excel (.xlsx), CSV or TXT. The first row names the columns: name, proxy, cookies, user-agent, system, group, tags, notes, the account (site, login, password, 2FA) and start pages are read. Anything else gets DiceLogin’s own fingerprint.")}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void pick()} disabled={busy} className={`${btn.secondary} min-w-0 flex-1 justify-start`}>
            <FileSpreadsheet size={14} /> <span className="truncate">{file ? file.name : tr("Choose a file…")}</span>
          </button>
          <button type="button" onClick={() => void saveTemplate()} className={btn.secondary} title={tr("A CSV with every column, to fill in")}>
            <Download size={14} /> {tr("Template")}
          </button>
        </div>

        {window.dicelogin?.browser?.importFromTool && (
          <div className="space-y-2 rounded-md border border-border p-3">
            <p className="text-sm font-medium text-foreground">{tr("Or straight from the app")}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                aria-label={tr("Tool")}
                value={tool}
                onChange={(v) => setTool(v as "gologin" | "adspower")}
                className="w-auto min-w-36"
                options={[
                  { value: "gologin", label: "GoLogin" },
                  { value: "adspower", label: "AdsPower" },
                ]}
              />
              <TextInput
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder={tool === "gologin" ? tr("API token") : tr("API key (if AdsPower asks for one)")}
                aria-label={tool === "gologin" ? tr("GoLogin API token") : tr("AdsPower API key")}
                className="min-w-0 flex-1"
                autoComplete="off"
              />
              <button type="button" onClick={() => void loadFromTool()} disabled={busy || (tool === "gologin" && !token.trim())} className={btn.secondary}>
                {loading ? <Loader2 size={14} className="animate-spin" /> : <CloudDownload size={14} />} {tr("Load")}
              </button>
            </div>
            <label className="flex items-center gap-2 text-xs text-foreground">
              <input type="checkbox" checked={withCookies} onChange={(e) => setWithCookies(e.target.checked)} /> {tr("Cookies too")}
              {tool === "adspower" && <span className="text-muted-foreground">{tr("(AdsPower gives one profile's cookies a second)")}</span>}
            </label>
            <p className="text-xs text-muted-foreground">
              {tool === "gologin"
                ? tr("GoLogin → Settings → API: create a token. Names, notes, tags, folder, system, user-agent, proxy and cookies are read.")
                : tr("AdsPower must be open on this computer (its Local API). Names, notes, group, proxy, account and cookies are read.")}{" "}
              {tr("Nothing is changed in")} {tool === "gologin" ? "GoLogin" : "AdsPower"}{tr(", and the token isn't kept.")}
            </p>
            {loading && <p className="text-xs text-muted-foreground">{loading}</p>}
          </div>
        )}

        {sheet?.error && (
          <p className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
            <CircleAlert size={16} className="mt-0.5 shrink-0" /> {sheet.error}
          </p>
        )}

        {sheet && !sheet.error && (
          <div className="space-y-2 text-sm">
            <p className="text-foreground">
              {trn(ready.length, "{n} profile to import", "{n} profiles to import")}
              {skipped.length > 0 && <span className="text-destructive"> {tr("· {count} with a problem (left out)", { count: skipped.length })}</span>}
              {(sheet.more ?? 0) > 0 && <span className="text-muted-foreground"> {tr("· only the first 1,000 rows are read")}</span>}
            </p>
            <p className="text-xs text-muted-foreground">{tr("Columns read: {value}", { value: sheet.found.map((f) => FIELD_LABEL[f]).join(", ") })}</p>
            <div className="max-h-64 overflow-auto rounded-md border border-border">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-muted text-left text-muted-foreground">
                  <tr>
                    <th className="px-2 py-1.5 font-medium">{tr("Row")}</th>
                    <th className="px-2 py-1.5 font-medium">{tr("Name")}</th>
                    <th className="px-2 py-1.5 font-medium">{tr("System")}</th>
                    <th className="px-2 py-1.5 font-medium">{tr("Proxy")}</th>
                    <th className="px-2 py-1.5 font-medium">{tr("Account")}</th>
                    <th className="px-2 py-1.5 font-medium">{tr("Cookies")}</th>
                  </tr>
                </thead>
                <tbody>
                  {sheet.profiles.slice(0, 100).map((p) => (
                    <tr key={p.row} className="border-t border-border">
                      <td className="px-2 py-1.5 text-muted-foreground">{p.row}</td>
                      <td className="max-w-40 truncate px-2 py-1.5">{p.name}</td>
                      <td className="px-2 py-1.5">
                        {OS_LABEL[p.os]}
                        {p.engine === "firefox" ? tr(" · DiceFox") : ""}
                      </td>
                      <td className="max-w-44 truncate px-2 py-1.5">
                        {p.error ? <span className="text-destructive">{p.error}</span> : p.proxy ? `${p.proxy.type}://${p.proxy.host}:${p.proxy.port}` : "—"}
                      </td>
                      <td className="max-w-32 truncate px-2 py-1.5">{p.account?.site ?? "—"}</td>
                      <td className="px-2 py-1.5">{p.cookie ? tr("Yes") : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {sheet.profiles.length > 100 && <p className="text-xs text-muted-foreground">{tr("Showing the first 100 rows.")}</p>}
            <p className="text-xs text-muted-foreground">{tr("Groups that don’t exist yet are made. Cookies are added the first time a profile opens.")}</p>
          </div>
        )}

        <DialogFooter>
          <button type="button" onClick={close} disabled={busy} className={btn.secondary}>
            {tr("Cancel")}
          </button>
          <button type="button" disabled={!ready.length || busy} onClick={() => void importAll()} className={btn.primary}>
            {busy && <Loader2 size={14} className="animate-spin" />}
            {progress ? tr("Importing {done} / {total}", { done: progress.done, total: progress.total }) : ready.length ? tr("Import {count}", { count: ready.length }) : tr("Import")}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
