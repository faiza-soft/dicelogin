"use client";

import Link from "next/link";
import { useState } from "react";
import toast from "react-hot-toast";
import { Gift, Loader2 } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import NoAccess from "@/components/common/RoleGate";
import Pill from "@/components/common/Badge";
import { ErrorNote, Panel, Stat, formatDay } from "@/components/common/Panel";
import DataTable, { type Column } from "@/features/admin/ui/DataTable";
import { ListToolbar } from "@/features/admin/ui/ListToolbar";
import { useUrlFilters } from "@/features/admin/ui/useUrlFilters";
import { api, errorMessage } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import { canOpen } from "@/lib/roles";
import { useApiData } from "@/lib/useApiData";
import { usePaged } from "@/lib/usePaged";
import { useAuth } from "@/provider/authProvider";

type Invited = {
  id: string;
  email: string;
  joinedAt: string;
  blocked: boolean;
  referrer: { id: string; email: string } | null;
  paid: number;
  earned: number;
  sameAddress: boolean;
};
type Settings = { enabled: boolean; rewardPercent: number; months: number; welcomePercent: number; holdDays: number };
type Summary = { totals: { invited: number; paying: number; creditGiven: number; creditWaiting: number }; settings: Settings };

const field = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

const columns: Column<Invited>[] = [
  {
    key: "who",
    header: "Joined",
    mobile: "title",
    cell: (r) => (
      <>
        <Link href={`/admin/users/${r.id}`} className="block break-all font-medium text-foreground hover:text-primary tap">
          {r.email}
        </Link>
        <span className="block text-xs text-muted-foreground">
          {formatDay(r.joinedAt)}
          {r.blocked ? " · blocked" : ""}
        </span>
      </>
    ),
  },
  {
    key: "by",
    header: "Invited by",
    cell: (r) =>
      r.referrer ? (
        <Link href={`/admin/users/${r.referrer.id}`} className="break-all text-foreground hover:text-primary tap">
          {r.referrer.email}
        </Link>
      ) : (
        <span className="text-muted-foreground">Deleted account</span>
      ),
  },
  { key: "paid", header: "Paid", className: "tabular-nums", cell: (r) => (r.paid ? formatMoney(r.paid) : <span className="text-muted-foreground">Nothing yet</span>) },
  { key: "earned", header: "Reward", className: "tabular-nums", cell: (r) => (r.earned ? formatMoney(r.earned) : "—") },
  {
    key: "flag",
    header: "Check",
    cell: (r) =>
      r.sameAddress ? (
        <span title="Both accounts signed in from the same internet address. It may be one person inviting themselves.">
          <Pill tone="warning">Same address</Pill>
        </span>
      ) : null,
  },
];

/** Admin → Referrals: who joined with someone's link, what it earned, and the referral settings */
export default function AdminReferralsPage() {
  const { user } = useAuth();
  const allowed = canOpen(user?.role, "referrals");
  const [filters, setFilters] = useUrlFilters({ q: "" });
  const list = usePaged<Invited>(allowed ? "/admin/billing/referrals" : null, { q: filters.q });
  const summary = useApiData<Summary>(allowed ? "/admin/billing/referrals?perPage=1" : null);

  if (!allowed) return <NoAccess />;
  const t = summary.data?.totals;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Referrals"
        description="Customers invite friends with their link. The friend gets money off the first payment; the customer gets account credit from what the friend pays."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Joined with a link" value={t ? t.invited.toLocaleString() : "…"} />
        <Stat label="Of them paying" value={t ? t.paying.toLocaleString() : "…"} />
        <Stat label="Credit given" value={t ? formatMoney(t.creditGiven) : "…"} hint="Ready to use, after refunds" />
        <Stat label="Credit waiting" value={t ? formatMoney(t.creditWaiting) : "…"} hint="Still inside the hold" />
      </div>

      {summary.data && <SettingsPanel settings={summary.data.settings} canEdit={user?.role === "SUPER_ADMIN"} onSaved={() => void summary.reload()} />}

      <ListToolbar query={filters.q} onSearch={(q) => setFilters({ q })} placeholder="Email of either account (press Enter)" />
      {list.error && <ErrorNote message={list.error} onRetry={list.reload} />}
      <DataTable
        rows={list.items}
        rowKey={(r) => r.id}
        columns={columns}
        loading={list.loading}
        empty={{ icon: Gift, title: "Nobody joined with a link yet", description: filters.q ? "Nothing matches that search." : undefined }}
        pager={list.pager}
        minWidth={760}
      />
    </div>
  );
}

function SettingsPanel({ settings, canEdit, onSaved }: { settings: Settings; canEdit: boolean; onSaved: () => void }) {
  const [form, setForm] = useState(settings);
  const [busy, setBusy] = useState(false);
  const changed = JSON.stringify(form) !== JSON.stringify(settings);
  const num = (key: keyof Omit<Settings, "enabled">, label: string, hint: string, max: number) => (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-foreground">{label}</span>
      <input
        type="number"
        min={key === "months" ? 1 : 0}
        max={max}
        value={form[key]}
        disabled={!canEdit}
        onChange={(e) => setForm({ ...form, [key]: Math.max(0, Math.min(max, Math.floor(Number(e.target.value) || 0))) })}
        className={field}
      />
      <span className="block text-xs text-muted-foreground">{hint}</span>
    </label>
  );

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/admin/billing/referral-settings", { method: "PUT", noWorkspace: true, body: { ...form, months: Math.max(1, form.months) } });
      toast.success("Referral settings saved.");
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel
      title="Settings"
      description={
        form.enabled
          ? `The friend gets ${form.welcomePercent}% off the first payment. The customer gets ${form.rewardPercent}% of what the friend pays in their first ${form.months} months, usable after ${form.holdDays} days.`
          : "Referrals are off: links give nothing and nobody earns credit. Credit already earned stays."
      }
    >
      <form onSubmit={save} className="space-y-4">
        <label className="flex items-center gap-2 text-sm text-foreground">
          <input type="checkbox" checked={form.enabled} disabled={!canEdit} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} className="size-4" />
          Referrals are on
        </label>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {num("welcomePercent", "Friend's discount (%)", "Off their first payment", 90)}
          {num("rewardPercent", "Reward (%)", "Of each payment, as credit", 90)}
          {num("months", "For how long (months)", "From the friend's sign-up", 120)}
          {num("holdDays", "Hold (days)", "A refund inside it takes the reward back", 365)}
        </div>
        {canEdit ? (
          <div className="flex justify-end gap-2">
            {changed && (
              <button type="button" onClick={() => setForm(settings)} disabled={busy} className="btn-secondary">
                Undo
              </button>
            )}
            <button type="submit" disabled={!changed || busy} className="btn-primary">
              {busy && <Loader2 size={14} className="animate-spin" />}
              Save
            </button>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Only a super admin can change these.</p>
        )}
      </form>
    </Panel>
  );
}
