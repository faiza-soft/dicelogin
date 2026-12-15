"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Loader2 } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import TwoFactorPanel from "@/features/account/TwoFactorPanel";
import DeleteAccountPanel from "@/features/account/DeleteAccountPanel";
import { LoginHistoryPanel, NewsEmailsPanel, SecurityAlertsPanel } from "@/features/account/LoginHistoryPanel";
import { api, errorMessage } from "@/lib/api";

const input =
  "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

function PasswordPanel() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  const mismatch = confirm.length > 0 && confirm !== next;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next.length < 6 || mismatch) return;
    setBusy(true);
    try {
      const r = await api<{ signedOut: number }>("/account/password", {
        method: "POST",
        body: { currentPassword: current, newPassword: next },
        noWorkspace: true,
      });
      toast.success(r.signedOut ? `Password changed. ${r.signedOut} other device(s) were signed out.` : "Password changed.");
      setCurrent("");
      setNext("");
      setConfirm("");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title="Password" description="Changing it signs out every other device.">
      <form method="post" onSubmit={submit} className="max-w-sm space-y-3">
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-foreground">Current password</span>
          <input className={input} type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-foreground">New password</span>
          <input className={input} type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
          {next.length > 0 && next.length < 6 && <span className="text-xs text-destructive">Use at least 6 characters</span>}
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-foreground">Confirm new password</span>
          <input className={input} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          {mismatch && <span className="text-xs text-destructive">Passwords don&apos;t match</span>}
        </label>
        <button type="submit" disabled={busy || !current || next.length < 6 || confirm !== next} className="btn-primary disabled:opacity-60">
          {busy && <Loader2 size={14} className="animate-spin" />} Change password
        </button>
      </form>
    </Panel>
  );
}

export default function SecurityPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Security" description="Your password, two-step sign-in, the emails we send you, sign-in history, and deleting your account." />
      <PasswordPanel />
      <TwoFactorPanel />
      <SecurityAlertsPanel />
      <NewsEmailsPanel />
      <LoginHistoryPanel />
      <DeleteAccountPanel />
    </div>
  );
}
