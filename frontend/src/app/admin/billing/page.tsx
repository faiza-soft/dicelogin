"use client";

import { Suspense } from "react";
import PageHeader from "@/components/common/PageHeader";
import NoAccess from "@/components/common/RoleGate";
import { Loading, Stat } from "@/components/common/Panel";
import CouponsTab from "@/features/admin/billing/CouponsTab";
import InvoicesTab from "@/features/admin/billing/InvoicesTab";
import GatewaysTab from "@/features/admin/billing/GatewaysTab";
import GatewayPaymentsTab from "@/features/admin/billing/GatewayPaymentsTab";
import PaymentMethodsTab from "@/features/admin/billing/PaymentMethodsTab";
import PaymentsTab from "@/features/admin/billing/PaymentsTab";
import SubscriptionsTab from "@/features/admin/billing/SubscriptionsTab";
import { useAuth } from "@/provider/authProvider";
import { canOpen } from "@/lib/roles";
import { formatMoney } from "@/lib/money";
import { useApiData } from "@/lib/useApiData";
import { useUrlFilters } from "@/features/admin/ui/useUrlFilters";
import { cn } from "@/lib/utils";

type Summary = {
  mrr: number;
  revenue30: number;
  activeSubscriptions: number;
  openInvoices: number;
  pendingPayments: number;
  gatewayAttention: number;
  byPlan: Record<string, number>;
};
const TABS = [
  { id: "online", label: "Gateway payments" },
  { id: "payments", label: "Sent by hand" },
  { id: "invoices", label: "Invoices" },
  { id: "subscriptions", label: "Subscriptions" },
  { id: "coupons", label: "Coupons" },
  { id: "gateways", label: "Payment gateways" },
  { id: "methods", label: "Payment methods" },
] as const;
type Tab = (typeof TABS)[number]["id"];

function AdminBillingPage() {
  const { user } = useAuth();
  const allowed = canOpen(user?.role, "billing");
  const canWrite = user?.role === "SUPER_ADMIN" || user?.role === "FINANCE";
  const summary = useApiData<Summary>(allowed ? "/admin/billing/summary" : null);
  // the tab (and a search handed over by a link, ?q=) live in the address, so a reload stays on the same tab
  const [filters, setFilters] = useUrlFilters({ tab: "online", q: "" });
  const tab: Tab = TABS.find((t) => t.id === filters.tab)?.id ?? "online";
  const setTab = (next: Tab) => setFilters({ tab: next, q: "" });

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
        <Stat label="Payments to check" value={s ? s.pendingPayments + s.gatewayAttention : "—"} hint={s ? `${s.openInvoices} unpaid invoices` : undefined} />
      </div>

      <div role="tablist" className="custom-scrollbar flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "-mb-px shrink-0 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors",
              tab === t.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
            {(t.id === "payments" ? s?.pendingPayments : t.id === "online" ? s?.gatewayAttention : 0) ? (
              <span className="ml-1.5 rounded-full bg-primary px-1.5 py-px text-[11px] font-semibold text-primary-foreground">
                {t.id === "payments" ? s?.pendingPayments : s?.gatewayAttention}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {tab === "payments" && <PaymentsTab canWrite={canWrite} onChange={() => void summary.reload()} />}
      {tab === "invoices" && <InvoicesTab canWrite={canWrite} onChange={() => void summary.reload()} initialQuery={filters.q.slice(0, 254)} />}
      {tab === "subscriptions" && <SubscriptionsTab canWrite={canWrite} />}
      {tab === "coupons" && <CouponsTab canWrite={canWrite} />}
      {tab === "online" && <GatewayPaymentsTab canWrite={canWrite} onChange={() => void summary.reload()} />}
      {tab === "gateways" && <GatewaysTab canEdit={user?.role === "SUPER_ADMIN"} />}
      {tab === "methods" && <PaymentMethodsTab canWrite={canWrite} canSwitch={user?.role === "SUPER_ADMIN"} />}
    </div>
  );
}

export default function AdminBillingPageWrapper() {
  return (
    <Suspense fallback={<Loading />}>
      <AdminBillingPage />
    </Suspense>
  );
}
