"use client";

import Pagination from "@/components/common/Pagination";
import { usePaged } from "@/lib/usePaged";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { CircleCheck, CircleX, ShieldAlert } from "lucide-react";
import { ErrorNote, Loading, Panel, formatDateTime } from "@/components/common/Panel";
import { api, errorMessage } from "@/lib/api";

export type LoginEvent = {
  id: string;
  result: "ok" | "wrong_password" | "2fa_required" | "2fa_failed" | "blocked";
  twoFactor: boolean;
  ip: string | null;
  device: string;
  client: string;
  createdAt: string;
};

const RESULT: Record<LoginEvent["result"], string> = {
  ok: "Signed in",
  wrong_password: "Wrong password",
  "2fa_required": "Code asked",
  "2fa_failed": "Wrong code",
  blocked: "Blocked by DiceLogin",
};

/** A table of sign-in attempts — used in Account → Security and on the admin user page */
export function LoginEventsTable({ items }: { items: LoginEvent[] }) {
  if (!items.length) return <p className="text-sm text-muted-foreground">No sign-ins recorded yet.</p>;
  return (
    <div className="-mx-5 overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-border text-xs font-medium text-muted-foreground">
            <th className="px-5 py-2">When</th>
            <th className="py-2 pr-3">Result</th>
            <th className="py-2 pr-3">Device</th>
            <th className="py-2 pr-5">IP address</th>
          </tr>
        </thead>
        <tbody>
          {items.map((e) => (
            <tr key={e.id} className="border-b border-border last:border-0">
              <td className="whitespace-nowrap px-5 py-2.5 text-muted-foreground">{formatDateTime(e.createdAt)}</td>
              <td className="py-2.5 pr-3">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  {e.result === "ok" ? (
                    <CircleCheck size={14} className="text-success" />
                  ) : e.result === "blocked" ? (
                    <ShieldAlert size={14} className="text-warning" />
                  ) : (
                    <CircleX size={14} className="text-destructive" />
                  )}
                  {RESULT[e.result] ?? e.result}
                  {e.twoFactor && e.result === "ok" && <span className="text-xs text-muted-foreground">· with code</span>}
                </span>
              </td>
              <td className="py-2.5 pr-3">
                {e.device || "—"}
                <span className="ml-1.5 text-xs text-muted-foreground">{e.client === "desktop" ? "App" : "Web"}</span>
              </td>
              <td className="py-2.5 pr-5 font-mono text-xs text-muted-foreground">{e.ip ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function LoginHistoryPanel() {
  const list = usePaged<LoginEvent>("/account/login-history", {}, { inUrl: false });
  return (
    <Panel title="Sign-in history" description="Sign-ins and failed attempts to your account. Something you don't recognise? Change your password.">
      {list.error ? (
        <ErrorNote message={list.error} onRetry={list.reload} />
      ) : list.loading ? (
        <Loading />
      ) : (
        <>
          <LoginEventsTable items={list.items} />
          <Pagination {...list.pager} className="-mx-5 -mb-5 mt-3 rounded-b-lg" />
        </>
      )}
    </Panel>
  );
}

export function SecurityAlertsPanel() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ enabled: boolean }>("/account/security-alerts", { noWorkspace: true })
      .then((r) => setEnabled(r.enabled))
      .catch(() => setEnabled(true));
  }, []);

  const toggle = async (on: boolean) => {
    setBusy(true);
    try {
      const r = await api<{ enabled: boolean }>("/account/security-alerts", { method: "PUT", body: { enabled: on }, noWorkspace: true });
      setEnabled(r.enabled);
      toast.success(r.enabled ? "Security emails are on" : "Security emails are off");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title="Security emails" description="We email you when something important happens to your account.">
      <label className="flex cursor-pointer items-start gap-3 text-sm">
        <input
          type="checkbox"
          className="mt-0.5 size-4 accent-primary"
          checked={!!enabled}
          disabled={enabled === null || busy}
          onChange={(e) => void toggle(e.target.checked)}
        />
        <span>
          <span className="font-medium text-foreground">Email me about security events</span>
          <span className="mt-0.5 block text-muted-foreground">
            A sign-in from a new device, a password change, two-step sign-in turned off, and several failed sign-ins in a row.
          </span>
        </span>
      </label>
    </Panel>
  );
}

/** News and offers by email (an email's unsubscribe link turns this off). Account and billing emails always go. */
export function NewsEmailsPanel() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ enabled: boolean }>("/account/news-emails", { noWorkspace: true })
      .then((r) => setEnabled(r.enabled))
      .catch(() => setEnabled(true));
  }, []);

  const toggle = async (on: boolean) => {
    setBusy(true);
    try {
      const r = await api<{ enabled: boolean }>("/account/news-emails", { method: "PUT", body: { enabled: on }, noWorkspace: true });
      setEnabled(r.enabled);
      toast.success(r.enabled ? "You'll get DiceLogin news" : "No more news emails");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title="News emails" description="Now and then we write about new features and offers.">
      <label className="flex cursor-pointer items-start gap-3 text-sm">
        <input
          type="checkbox"
          className="mt-0.5 size-4 accent-primary"
          checked={!!enabled}
          disabled={enabled === null || busy}
          onChange={(e) => void toggle(e.target.checked)}
        />
        <span>
          <span className="font-medium text-foreground">Email me DiceLogin news</span>
          <span className="mt-0.5 block text-muted-foreground">Emails about your account, security and billing still come either way.</span>
        </span>
      </label>
    </Panel>
  );
}
