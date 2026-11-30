"use client";

import Link from "next/link";
import { useState } from "react";
import { CreditCard, Loader2, Search } from "lucide-react";
import EmptyState from "@/components/common/EmptyState";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading, formatDay } from "@/components/common/Panel";
import SetPlanDialog from "@/features/admin/SetPlanDialog";
import { usePaged } from "@/features/admin/usePaged";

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
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const list = usePaged<Row>("/admin/billing/subscriptions", { q: query });
  const [editing, setEditing] = useState<Row | null>(null);
  const [now] = useState(() => Date.now());

  return (
    <div className="space-y-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(q.trim());
        }}
        className="flex h-9 max-w-md items-center gap-2 rounded-md border border-input bg-card px-2.5"
      >
        <Search size={14} className="text-subtle-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Customer email (press Enter)" className="h-full flex-1 bg-transparent text-sm outline-none" />
      </form>
      {list.error && <ErrorNote message={list.error} onRetry={list.reload} />}
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {list.loading ? (
          <Loading />
        ) : list.items.length === 0 ? (
          <EmptyState icon={CreditCard} title="No subscriptions yet" description="Paid invoices and plans set by staff show up here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-muted text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Customer</th>
                  <th className="px-4 py-2.5 font-medium">Plan</th>
                  <th className="px-4 py-2.5 font-medium">Until</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {list.items.map((s) => {
                  const live = s.status === "active" && new Date(s.currentPeriodEnd).getTime() > now;
                  return (
                    <tr key={s.id} className="border-t border-border">
                      <td className="px-4 py-3">
                        <Link href={`/admin/users/${s.user.id}`} className="text-foreground hover:text-primary">
                          {s.user.email}
                        </Link>
                        {s.note && <span className="block text-xs text-muted-foreground">{s.note}</span>}
                      </td>
                      <td className="px-4 py-3 text-foreground">
                        {s.plan.name} <span className="text-xs text-muted-foreground">· {s.interval === "year" ? "yearly" : "monthly"}</span>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{formatDay(s.currentPeriodEnd)}</td>
                      <td className="px-4 py-3">
                        {!live ? <Pill>Ended</Pill> : s.cancelAtPeriodEnd ? <Pill tone="warning">Cancels at end</Pill> : <Pill tone="success">Active</Pill>}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canWrite && (
                          <button onClick={() => setEditing(s)} className="btn-ghost h-8 px-2">
                            Change
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {list.hasMore && (
        <div className="flex justify-center">
          <button onClick={() => void list.loadMore()} disabled={list.more} className="btn-secondary">
            {list.more && <Loader2 size={14} className="animate-spin" />} Load more
          </button>
        </div>
      )}
      {editing && <SetPlanDialog userId={editing.user.id} email={editing.user.email} onClose={() => setEditing(null)} onSaved={list.reload} />}
    </div>
  );
}
