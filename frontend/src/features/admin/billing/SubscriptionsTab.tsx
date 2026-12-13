"use client";

import Link from "next/link";
import { useState } from "react";
import { CreditCard } from "lucide-react";
import Pill from "@/components/common/Badge";
import { ErrorNote, formatDay } from "@/components/common/Panel";
import SetPlanDialog from "@/features/admin/SetPlanDialog";
import { usePaged } from "@/lib/usePaged";
import DataTable, { type Column } from "@/features/admin/ui/DataTable";
import { ListToolbar } from "@/features/admin/ui/ListToolbar";
import ExportButton from "@/features/admin/ui/ExportButton";

type Row = {
  id: string;
  userId: string;
  interval: "month" | "year";
  status: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
  provider: string;
  note: string;
  user: { id: string; email: string };
  plan: { id: string; name: string };
};

export default function SubscriptionsTab({ canWrite }: { canWrite: boolean }) {
  const [query, setQuery] = useState("");
  const list = usePaged<Row>("/admin/billing/subscriptions", { q: query });
  const [editing, setEditing] = useState<Row | null>(null);
  const [now] = useState(() => Date.now());
  const columns: Column<Row>[] = [
    {
      key: "customer",
      header: "Customer",
      mobile: "title",
      cell: (s) => (
        <>
          <Link href={`/admin/users/${s.user.id}`} className="break-all text-foreground hover:text-primary tap">
            {s.user.email}
          </Link>
          {s.note && <span className="block text-xs text-muted-foreground">{s.note}</span>}
        </>
      ),
    },
    {
      key: "plan",
      header: "Plan",
      cell: (s) => (
        <>
          {s.plan.name} <span className="text-xs text-muted-foreground">· {s.interval === "year" ? "yearly" : "monthly"}</span>
        </>
      ),
    },
    { key: "until", header: "Until", className: "text-muted-foreground", cell: (s) => formatDay(s.currentPeriodEnd) },
    {
      key: "status",
      header: "Status",
      cell: (s) => {
        const live = s.status === "active" && new Date(s.currentPeriodEnd).getTime() > now;
        return !live ? <Pill>Ended</Pill> : s.cancelAtPeriodEnd ? <Pill tone="warning">Cancels at end</Pill> : <Pill tone="success">Active</Pill>;
      },
    },
  ];

  return (
    <div className="space-y-4">
      <ListToolbar query={query} onSearch={setQuery} placeholder="Customer email (press Enter)">
        <ExportButton kind="subscriptions" filters={{ q: query }} />
      </ListToolbar>
      {list.error && <ErrorNote message={list.error} onRetry={list.reload} />}
      <DataTable
        rows={list.items}
        rowKey={(s) => s.id}
        columns={columns}
        loading={list.loading}
        empty={{ icon: CreditCard, title: "No subscriptions yet", description: "Paid invoices and plans set by staff show up here." }}
        actions={
          canWrite
            ? (s) => (
                <button onClick={() => setEditing(s)} className="btn-ghost h-8 px-2">
                  Change
                </button>
              )
            : undefined
        }
        pager={list.pager}
      />
      {editing && <SetPlanDialog userId={editing.user.id} email={editing.user.email} onClose={() => setEditing(null)} onSaved={list.reload} />}
    </div>
  );
}
