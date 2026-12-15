"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Loader2 } from "lucide-react";
import { Panel, formatDay } from "@/components/common/Panel";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/provider/authProvider";

const input = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

type Summary = { profiles: number; members: number; otherTeams: number; plan: { name: string; until: string } | null; twoFactor: boolean };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Account → Security: delete the account and everything in its workspace */
export default function DeleteAccountPanel() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [opening, setOpening] = useState(false);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  const open = async () => {
    setOpening(true);
    try {
      setSummary(await api<Summary>("/account/delete", { noWorkspace: true }));
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setOpening(false);
    }
  };

  const close = () => {
    if (busy) return;
    setSummary(null);
    setPassword("");
    setCode("");
    setConfirm("");
  };

  const email = user?.email ?? "";
  const typed = confirm.trim().toLowerCase() === email.toLowerCase();
  const ready = !!password && typed && (!summary?.twoFactor || code.trim().length >= 6);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    try {
      await api("/account/delete", { method: "POST", body: { password, code: code.trim() || undefined, confirm }, noWorkspace: true });
      // a fresh page: the session is gone (the server cleared the cookies), nothing of the account stays in memory
      window.location.replace("/login?deleted=1");
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Panel title="Delete account" description="Deletes your account and everything in its workspace. This can't be undone.">
      <button type="button" onClick={open} disabled={opening} className="btn-secondary text-destructive disabled:opacity-60">
        {opening && <Loader2 size={14} className="animate-spin" />} Delete my account…
      </button>

      {summary && (
        <Dialog open onOpenChange={(o) => !o && close()}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Delete your account?</DialogTitle>
              <DialogDescription>This deletes, for good:</DialogDescription>
            </DialogHeader>
            <ul className="list-disc space-y-1 pl-5 text-sm text-foreground">
              <li>{plural(summary.profiles, "profile")}, with their cookies, passwords and cloud backups</li>
              <li>your proxies, groups, templates, extensions, API keys, webhooks and automations</li>
              {summary.members > 0 && (
                <li>
                  your team: {plural(summary.members, "member")} will lose access to your profiles (their own accounts stay)
                </li>
              )}
              {summary.plan && (
                <li>
                  your {summary.plan.name} plan, paid until {formatDay(summary.plan.until)} — the rest of it isn&apos;t refunded
                </li>
              )}
              {summary.otherTeams > 0 && <li>your place in {plural(summary.otherTeams, "other team")} (their profiles stay with them)</li>}
            </ul>
            <p className="text-xs text-muted-foreground">
              Paid invoices are kept, as the law requires. Export any profiles you want to keep before you go.
            </p>
            <form method="post" onSubmit={submit} className="space-y-3">
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-foreground">Password</span>
                <input className={input} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </label>
              {summary.twoFactor && (
                <label className="block space-y-1.5">
                  <span className="text-sm font-medium text-foreground">Code from your authenticator app (or a backup code)</span>
                  <input className={input} inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />
                </label>
              )}
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-foreground">
                  Type <span className="font-mono">{email}</span> to confirm
                </span>
                <input className={input} autoComplete="off" spellCheck={false} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              </label>
              <DialogFooter>
                <button type="button" onClick={close} disabled={busy} className="btn-ghost">
                  Cancel
                </button>
                <button type="submit" disabled={busy || !ready} className="btn-secondary border-destructive/40 text-destructive hover:bg-destructive/10 disabled:opacity-60">
                  {busy && <Loader2 size={14} className="animate-spin" />} Delete my account
                </button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </Panel>
  );
}
