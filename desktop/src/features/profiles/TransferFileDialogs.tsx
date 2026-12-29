"use client";

import { useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { Download, FileUp, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import api from "@/lib/api";
import { decryptProfileFile, encryptProfileFile, type ProfileFileContent } from "@/lib/profileFile";
import { tr, trn } from "@/i18n/t";

const fieldCls = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";
const errMsg = (err: unknown, fallback: string) => (err as AxiosError<{ message?: string }>).response?.data?.message || (err as Error).message || fallback;

/** Profiles → Export to file: settings (+ passwords, optional cookies) in a password-protected .dicelogin file */
export function ExportFileDialog({ ids, onClose }: { ids: string[] | null; onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [withCookies, setWithCookies] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ids) return;
    setBusy(true);
    try {
      const { data } = await api.post<{ profiles: Record<string, unknown>[] }>("/profiles/export", { ids, withCookies });
      const text = await encryptProfileFile({ exportedAt: new Date().toISOString(), profiles: data.profiles }, password);
      const name = `dicelogin-${data.profiles.length}-profile${data.profiles.length === 1 ? "" : "s"}-${new Date().toISOString().slice(0, 10)}.dicelogin`;
      const r = await window.dicelogin?.browser?.saveFile?.(name, text);
      if (r && !r.ok) throw new Error(r.error);
      if (r?.data.saved) {
        toast.success(trn(data.profiles.length, "Exported {n} profile", "Exported {n} profiles"));
        setPassword("");
        setConfirm("");
        onClose();
      }
    } catch (err) {
      toast.error(errMsg(err, tr("Could not export.")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!ids} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{trn(ids?.length ?? 0, "Export {n} profile to a file", "Export {n} profiles to a file")}</DialogTitle>
            <DialogDescription>
              {tr("The file holds the settings, proxies and account passwords, locked with a password you choose. Import it into any DiceLogin account. Browsing data (history, site storage) isn’t included.")}
            </DialogDescription>
          </DialogHeader>
          <input type="password" autoFocus placeholder={tr("File password (8+ characters)")} value={password} onChange={(e) => setPassword(e.target.value)} className={fieldCls} />
          <input type="password" placeholder={tr("Type it again")} value={confirm} onChange={(e) => setConfirm(e.target.value)} className={fieldCls} />
          {confirm && confirm !== password && <p className="-mt-2 text-xs text-destructive">{tr("The passwords don’t match.")}</p>}
          <label className="flex items-start gap-2.5 text-sm text-foreground">
            <input type="checkbox" checked={withCookies} onChange={(e) => setWithCookies(e.target.checked)} className="mt-0.5 accent-primary" />
            <span>
              {tr("Include imported cookies")}
              <span className="block text-xs text-muted-foreground">{tr("Anyone with the file and its password can sign in to those accounts.")}</span>
            </span>
          </label>
          <p className="text-xs text-muted-foreground">{tr("We can’t recover a forgotten file password.")}</p>
          <DialogFooter>
            <button type="button" onClick={onClose} className={btn.secondary}>
              {tr("Cancel")}
            </button>
            <button type="submit" disabled={busy || password.length < 8 || password !== confirm} className={btn.primary}>
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} {tr("Export")}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Profiles → Import from file */
export function ImportFileDialog({
  open,
  onClose,
  onDone,
  onOtherTool,
}: {
  open: boolean;
  onClose: () => void;
  onDone: () => void;
  /** switch to importing another tool's spreadsheet */
  onOtherTool?: () => void;
}) {
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [password, setPassword] = useState("");
  const [content, setContent] = useState<ProfileFileContent | null>(null);
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setFile(null);
    setPassword("");
    setContent(null);
  };

  const pick = async () => {
    const r = await window.dicelogin?.browser?.openTextFile?.();
    if (!r) return;
    if (!r.ok) {
      toast.error(r.error);
      return;
    }
    if (r.data) {
      setFile(r.data);
      setContent(null);
    }
  };

  const unlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    try {
      setContent(await decryptProfileFile(file.text, password));
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const importAll = async () => {
    if (!content) return;
    setBusy(true);
    let ok = 0;
    const failed: string[] = [];
    for (const p of content.profiles) {
      try {
        await api.post("/profiles", p);
        ok++;
      } catch (err) {
        failed.push(`${String(p.name || tr("Untitled"))}: ${errMsg(err, "failed")}`);
        if ((err as AxiosError<{ error?: { code?: string } }>).response?.data?.error?.code === "PLAN_LIMIT_PROFILES") break;
      }
    }
    setBusy(false);
    if (ok) toast.success(trn(ok, "Imported {n} profile", "Imported {n} profiles"));
    if (failed.length) toast.error(tr("{count} not imported — {value}", { count: failed.length, value: failed[0] }), { duration: 9000 });
    onDone();
    if (!failed.length) {
      reset();
      onClose();
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o && !busy) {
          reset();
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{tr("Import profiles from a file")}</DialogTitle>
          <DialogDescription>{tr("A .dicelogin file exported from DiceLogin, and the password it was locked with.")}</DialogDescription>
        </DialogHeader>
        {onOtherTool && (
          <button
            type="button"
            onClick={() => {
              reset();
              onOtherTool();
            }}
            className="-mt-2 justify-self-start text-left text-sm font-medium text-primary hover:underline"
          >
            {tr("From AdsPower, Dolphin Anty, GoLogin or another tool (Excel, CSV) →")}
          </button>
        )}
        <button type="button" onClick={() => void pick()} className={`${btn.secondary} w-full justify-start`}>
          <FileUp size={14} /> {file ? file.name : tr("Choose a file…")}
        </button>
        {file && !content && (
          <form onSubmit={unlock} className="flex gap-2">
            <input type="password" autoFocus placeholder={tr("File password")} value={password} onChange={(e) => setPassword(e.target.value)} className={fieldCls} />
            <button type="submit" disabled={busy || !password} className={btn.primary}>
              {busy && <Loader2 size={14} className="animate-spin" />} {tr("Open")}
            </button>
          </form>
        )}
        {content && (
          <div className="rounded-md border border-border p-3 text-sm">
            <p className="font-medium text-foreground">
              {trn(content.profiles.length, "{n} profile", "{n} profiles")} {tr("· exported {date}", { date: new Date(content.exportedAt).toLocaleDateString() })}
            </p>
            <p className="mt-1 truncate text-xs text-muted-foreground">
              {content.profiles
                .slice(0, 8)
                .map((p) => String(p.name || tr("Untitled")))
                .join(", ")}
              {content.profiles.length > 8 ? " …" : ""}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">{tr("They’re added to the team you’re working in now, without a group.")}</p>
          </div>
        )}
        <DialogFooter>
          <button
            type="button"
            onClick={() => {
              reset();
              onClose();
            }}
            className={btn.secondary}
          >
            {tr("Cancel")}
          </button>
          <button type="button" disabled={!content || busy} onClick={() => void importAll()} className={btn.primary}>
            {busy && content && <Loader2 size={14} className="animate-spin" />} {tr("Import")}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
