"use client";

import Link from "next/link";
import { useState } from "react";
import toast from "react-hot-toast";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import NoAccess from "@/components/common/RoleGate";
import { ErrorNote, Loading, Panel, Stat } from "@/components/common/Panel";
import { useAuth } from "@/provider/authProvider";
import { api, errorMessage } from "@/lib/api";
import { canOpen } from "@/lib/roles";
import { useApiData } from "@/lib/useApiData";
import StoredImagesPanel from "@/features/admin/StoredImagesPanel";

type Health = {
  database: { ok: boolean; ms: number | null };
  server: { uptimeSeconds: number; node: string; memoryMb: number; load: number; env: string };
  email: { configured: boolean };
  encryption: { configured: boolean };
  billingInstructions: boolean;
  maintenance: { enabled: boolean; message: string };
  queues: { openTickets: number; newReports: number; openInvoices: number };
};

const uptime = (s: number) => {
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
};

function Check({ ok, label, hint }: { ok: boolean; label: string; hint?: string }) {
  return (
    <li className="flex items-start gap-2.5 text-sm">
      {ok ? <CheckCircle2 size={16} className="mt-0.5 text-success" /> : <XCircle size={16} className="mt-0.5 text-destructive" />}
      <span>
        <span className="text-foreground">{label}</span>
        {!ok && hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </li>
  );
}

export default function AdminSystemPage() {
  const { user } = useAuth();
  const allowed = canOpen(user?.role, "system");
  const isSuper = user?.role === "SUPER_ADMIN";
  const { data, error, loading, reload } = useApiData<Health>(allowed ? "/admin/system/health" : null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!allowed) return <NoAccess />;
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorNote message={error ?? "Could not load system health."} onRetry={reload} />;

  const m = data.maintenance;
  const msg = message ?? m.message;

  const toggle = async () => {
    setBusy(true);
    try {
      await api("/admin/system/maintenance", { method: "PUT", body: { enabled: !m.enabled, message: msg.trim() }, noWorkspace: true });
      toast.success(m.enabled ? "Maintenance mode is off." : "Maintenance mode is on.");
      setMessage(null);
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="System" description="Health of the DiceLogin service." actions={<button onClick={() => void reload()} className="btn-secondary">Refresh</button>} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Database" value={data.database.ok ? `${data.database.ms} ms` : "Down"} hint={data.database.ok ? "round trip" : undefined} />
        <Stat label="Uptime" value={uptime(data.server.uptimeSeconds)} hint={`${data.server.env} · Node ${data.server.node}`} />
        <Stat label="Memory" value={`${data.server.memoryMb} MB`} hint={`load ${data.server.load.toFixed(2)}`} />
        <Stat label="Waiting" value={data.queues.openTickets + data.queues.newReports + data.queues.openInvoices} hint="tickets, reports, invoices" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Setup checks">
          <ul className="space-y-2.5">
            <Check ok={data.database.ok} label="Database reachable" />
            <Check ok={data.encryption.configured} label="Encryption key set" hint="DATA_ENCRYPTION_KEY is missing." />
            <Check ok={data.email.configured} label="Email sending configured" hint="Set EMAIL_USER and EMAIL_PASS — sign-up codes need it." />
            <Check ok={data.billingInstructions} label="Payment instructions set" hint="Add them in Admin → Settings so customers know how to pay." />
          </ul>
          <div className="mt-4 flex flex-wrap gap-3 text-sm">
            <Link href="/admin/tickets" className="text-primary hover:underline tap">
              {data.queues.openTickets} tickets need a reply
            </Link>
            <Link href="/admin/abuse" className="text-primary hover:underline tap">
              {data.queues.newReports} new abuse reports
            </Link>
            <Link href="/admin/billing" className="text-primary hover:underline tap">
              {data.queues.openInvoices} unpaid invoices
            </Link>
          </div>
        </Panel>

        <Panel
          title="Maintenance mode"
          description="Stops profiles, proxies, groups, team and extensions for customers. Sign-in, account, support and admin keep working."
        >
          <p className="text-sm">
            Now: <span className={m.enabled ? "font-semibold text-warning" : "font-semibold text-success"}>{m.enabled ? "On" : "Off"}</span>
          </p>
          <textarea
            value={msg}
            onChange={(e) => setMessage(e.target.value)}
            disabled={!isSuper}
            rows={2}
            maxLength={300}
            placeholder="Message for customers, e.g. Back at 10:00 UTC"
            className="mt-3 w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus:border-foreground/40"
          />
          {isSuper ? (
            <button onClick={toggle} disabled={busy} className={m.enabled ? "btn-primary mt-3" : "btn-secondary mt-3 text-warning"}>
              {busy && <Loader2 size={14} className="animate-spin" />} {m.enabled ? "Turn off maintenance" : "Turn on maintenance"}
            </button>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">Only a super admin can change this.</p>
          )}
        </Panel>
        <StoredImagesPanel isSuper={isSuper} />
      </div>
    </div>
  );
}
