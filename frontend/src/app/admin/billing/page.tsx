"use client";

import { useState } from "react";
import PageHeader from "@/components/common/PageHeader";
import NoAccess from "@/components/common/RoleGate";
import { Stat } from "@/components/common/Panel";
import CouponsTab from "@/features/admin/billing/CouponsTab";
import InvoicesTab from "@/features/admin/billing/InvoicesTab";
import SubscriptionsTab from "@/features/admin/billing/SubscriptionsTab";
import { useAuth } from "@/provider/authProvider";
import { canOpen } from "@/lib/roles";
import { formatMoney } from "@/lib/money";
import { useApiData } from "@/lib/useApiData";
import { cn } from "@/lib/utils";

type Summary = { mrr: number; revenue30: number; activeSubscriptions: number; openInvoices: number; byPlan: Record<string, number> };
const TABS = [
  { id: "invoices", label: "Invoices" },
  { id: "subscriptions", label: "Subscriptions" },
  { id: "coupons", label: "Coupons" },
] as const;

export default function AdminBillingPage() {
  const { user } = useAuth();
  const allowed = canOpen(user?.role, "billing");
  const canWrite = user?.role === "SUPER_ADMIN" || user?.role === "FINANCE";
  const summary = useApiData<Summary>(allowed ? "/admin/billing/summary" : null);
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("invoices");

  if (!allowed) return <NoAccess text="Only super admins, admins and finance can see billing." />;
  const s = summary.data;

  return (
    <div className="space-y-6">
      <PageHeader title="Billing" description={canWrite ? "Record payments, refunds and plans." : "Read-only for your role."} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Monthly recurring revenue" value={s ? formatMoney(s.mrr) : "—"} hint="yearly plans counted per month" />
        <Stat label="Revenue, last 30 days" value={s ? formatMoney(s.revenue30) : "—"} hint="paid minus refunded" />
        <Stat
          label="Paying accounts"
          value={s?.activeSubscriptions ?? "—"}
          hint={s ? Object.entries(s.byPlan).map(([k, v]) => `${k} ${v}`).join(" · ") || "none yet" : undefined}
        />
        <Stat label="Waiting for payment" value={s?.openInvoices ?? "—"} hint="unpaid invoices" />
      </div>

      <div role="tablist" className="flex gap-1 border-b border-border">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors",
              tab === t.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "invoices" && <InvoicesTab canWrite={canWrite} onChange={() => void summary.reload()} />}
      {tab === "subscriptions" && <SubscriptionsTab canWrite={canWrite} />}
      {tab === "coupons" && <CouponsTab canWrite={canWrite} />}
    </div>
  );
}
