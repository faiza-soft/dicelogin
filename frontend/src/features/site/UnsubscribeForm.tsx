"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import toast from "react-hot-toast";
import { CheckCircle2, Loader2 } from "lucide-react";
import { api, errorMessage } from "@/lib/api";

/** The unsubscribe link in a news email lands here. A click (not just opening the page) unsubscribes, so mail scanners can't do it by accident. */
export default function UnsubscribeForm() {
  const params = useSearchParams();
  const u = params.get("u") ?? "";
  const t = params.get("t") ?? "";
  const [done, setDone] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async (optOut: boolean) => {
    setBusy(true);
    try {
      await api("/public/unsubscribe", { method: "POST", body: { u, t, optOut }, noWorkspace: true });
      setDone(optOut);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (!u || !t) {
    return (
      <p className="rounded-lg border border-border bg-card p-5 text-sm text-muted-foreground">
        Open the unsubscribe link from one of our emails, or turn news emails off in{" "}
        <Link href="/account/security" className="font-medium text-primary hover:underline">
          your account
        </Link>
        .
      </p>
    );
  }

  if (done !== null) {
    return (
      <div className="space-y-3 rounded-lg border border-border bg-card p-5 text-sm">
        <p className="flex items-center gap-2 font-medium text-foreground">
          <CheckCircle2 size={16} className="text-success" />
          {done ? "You're unsubscribed. No more news emails." : "You're subscribed again."}
        </p>
        <p className="text-muted-foreground">Emails about your account, security and billing still come either way.</p>
        {done && (
          <button type="button" onClick={() => void send(false)} disabled={busy} className="text-sm font-medium text-primary hover:underline">
            Undo
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-lg border border-border bg-card p-5 text-sm">
      <p className="text-foreground">Stop getting DiceLogin news and offers by email? Emails about your account, security and billing still come.</p>
      <button type="button" onClick={() => void send(true)} disabled={busy} className="btn-primary disabled:opacity-60">
        {busy && <Loader2 size={14} className="animate-spin" />} Unsubscribe
      </button>
    </div>
  );
}
