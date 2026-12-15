"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import toast from "react-hot-toast";
import { Copy, Download, Loader2, ShieldCheck } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Panel } from "@/components/common/Panel";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/provider/authProvider";
import { isStaff } from "@/lib/roles";
import { useApiData } from "@/lib/useApiData";

type Status = { enabled: boolean; enabledAt: string | null; backupCodesLeft: number };
type Setup = { secret: string; otpauthUrl: string; qr: string };

const input =
  "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

function BackupCodes({ codes, onClose }: { codes: string[]; onClose: () => void }) {
  const text = codes.join("\n");
  const download = () => {
    const url = URL.createObjectURL(new Blob([`DiceLogin backup codes\n\n${text}\n`], { type: "text/plain" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "dicelogin-backup-codes.txt" });
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Save your backup codes</DialogTitle>
          <DialogDescription>
            Each code signs you in once if you lose your phone. They won&apos;t be shown again.
          </DialogDescription>
        </DialogHeader>
        <ul className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-muted p-4 font-mono text-sm">
          {codes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <DialogFooter>
          <button
            type="button"
            onClick={() => void navigator.clipboard.writeText(text).then(() => toast.success("Copied"))}
            className="btn-secondary"
          >
            <Copy size={14} /> Copy
          </button>
          <button type="button" onClick={download} className="btn-secondary">
            <Download size={14} /> Download
          </button>
          <button type="button" onClick={onClose} className="btn-primary">
            I saved them
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function TwoFactorPanel() {
  const { user, reload: reloadUser } = useAuth();
  const staffRule = useApiData<{ twoFactorRequired: boolean }>(isStaff(user?.role) ? "/admin/me" : null);
  const [status, setStatus] = useState<Status | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [mode, setMode] = useState<"idle" | "disable" | "regenerate">("idle");

  const load = () =>
    api<Status>("/account/2fa", { noWorkspace: true })
      .then(setStatus)
      .catch((err) => toast.error(errorMessage(err)));

  useEffect(() => {
    void load();
  }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const start = () =>
    run(async () => {
      const r = await api<{ secret: string; otpauthUrl: string }>("/account/2fa/setup", { method: "POST", noWorkspace: true });
      setSetup({ ...r, qr: await QRCode.toDataURL(r.otpauthUrl, { margin: 1, width: 200 }) });
      setCode("");
    });

  const enable = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const r = await api<{ backupCodes: string[] }>("/account/2fa/enable", { method: "POST", body: { code }, noWorkspace: true });
      setSetup(null);
      setCodes(r.backupCodes);
      setCode("");
      toast.success("Two-step sign-in is on.");
      await Promise.all([load(), reloadUser()]);
    });
  };

  const disable = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await api("/account/2fa/disable", { method: "POST", body: { password, code }, noWorkspace: true });
      setMode("idle");
      setPassword("");
      setCode("");
      toast.success("Two-step sign-in is off.");
      await Promise.all([load(), reloadUser()]);
    });
  };

  const regenerate = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const r = await api<{ backupCodes: string[] }>("/account/2fa/backup-codes", { method: "POST", body: { code }, noWorkspace: true });
      setMode("idle");
      setCode("");
      setCodes(r.backupCodes);
      await load();
    });
  };

  // staff keep it on only when Admin → Settings requires it
  const staff = isStaff(user?.role) && !!staffRule.data?.twoFactorRequired;

  return (
    <Panel
      title="Two-step sign-in"
      description="After your password, also enter a code from an authenticator app (Google Authenticator, 1Password, Authy…)."
    >
      {!status ? (
        <Loader2 size={18} className="animate-spin text-muted-foreground" />
      ) : status.enabled ? (
        <div className="space-y-4">
          <p className="flex items-center gap-2 text-sm font-medium text-success">
            <ShieldCheck size={16} /> On · {status.backupCodesLeft} backup code{status.backupCodesLeft === 1 ? "" : "s"} left
          </p>
          {mode === "idle" && (
            <div className="flex flex-wrap gap-2">
              <button onClick={() => setMode("regenerate")} className="btn-secondary">
                New backup codes
              </button>
              {!staff && (
                <button onClick={() => setMode("disable")} className="btn-ghost hover:text-destructive">
                  Turn off
                </button>
              )}
            </div>
          )}
          {staff && <p className="text-xs text-muted-foreground">DiceLogin staff accounts must keep two-step sign-in on (Admin → Settings).</p>}
          {mode === "regenerate" && (
            <form method="post" onSubmit={regenerate} className="max-w-sm space-y-3">
              <input className={input} placeholder="Code from your app" value={code} onChange={(e) => setCode(e.target.value)} autoFocus />
              <div className="flex gap-2">
                <button type="submit" disabled={busy || !code.trim()} className="btn-primary disabled:opacity-60">
                  Create new codes
                </button>
                <button type="button" onClick={() => setMode("idle")} className="btn-ghost">
                  Cancel
                </button>
              </div>
            </form>
          )}
          {mode === "disable" && (
            <form method="post" onSubmit={disable} className="max-w-sm space-y-3">
              <input
                className={input}
                type="password"
                placeholder="Your password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
              />
              <input className={input} placeholder="Code from your app or a backup code" value={code} onChange={(e) => setCode(e.target.value)} />
              <div className="flex gap-2">
                <button type="submit" disabled={busy || !code.trim() || !password} className="btn-secondary text-destructive disabled:opacity-60">
                  Turn off two-step sign-in
                </button>
                <button type="button" onClick={() => setMode("idle")} className="btn-ghost">
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      ) : setup ? (
        <form method="post" onSubmit={enable} className="grid gap-6 sm:grid-cols-[200px_1fr]">
          {/* eslint-disable-next-line @next/next/no-img-element -- generated data URL */}
          <img src={setup.qr} alt="QR code for your authenticator app" width={200} height={200} className="rounded-lg border border-border bg-white" />
          <div className="space-y-3">
            <ol className="list-decimal space-y-1.5 pl-5 text-sm text-foreground">
              <li>Open your authenticator app and scan the QR code.</li>
              <li>
                Can&apos;t scan? Enter this key: <code className="break-all rounded-sm bg-muted px-1.5 py-0.5 font-mono text-xs">{setup.secret}</code>
              </li>
              <li>Type the 6-digit code the app shows.</li>
            </ol>
            <input
              className={`${input} max-w-[180px] font-mono tracking-widest`}
              inputMode="numeric"
              maxLength={6}
              placeholder="123456"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              autoFocus
            />
            <div className="flex gap-2">
              <button type="submit" disabled={busy || code.length !== 6} className="btn-primary disabled:opacity-60">
                {busy && <Loader2 size={14} className="animate-spin" />} Turn on
              </button>
              <button type="button" onClick={() => setSetup(null)} className="btn-ghost">
                Cancel
              </button>
            </div>
          </div>
        </form>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">Off. Anyone with your password can sign in.</p>
          <button onClick={start} disabled={busy} className="btn-primary">
            {busy && <Loader2 size={14} className="animate-spin" />} Set up two-step sign-in
          </button>
        </div>
      )}
      {codes && <BackupCodes codes={codes} onClose={() => setCodes(null)} />}
    </Panel>
  );
}
