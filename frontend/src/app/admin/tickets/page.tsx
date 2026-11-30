"use client";

import Link from "next/link";
import { useState } from "react";
import { LifeBuoy, Loader2, Search } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import NoAccess from "@/components/common/RoleGate";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading, formatDateTime } from "@/components/common/Panel";
import { usePaged } from "@/features/admin/usePaged";
import { CATEGORY_LABEL, STATUS_FOR_STAFF, type TicketSummary } from "@/features/support/types";
import { useAuth } from "@/provider/authProvider";
import { canOpen } from "@/lib/roles";

type Row = TicketSummary & { user: { id: string; email: string }; assignedTo: { id: string; email: string } | null };
const selectCls = "h-9 rounded-md border border-input bg-card px-2.5 text-sm outline-none focus:border-foreground/40";

export default function AdminTicketsPage() {
  const { user } = useAuth();
  const allowed = canOpen(user?.role, "tickets");
  const [status, setStatus] = useState("open");
  const [mine, setMine] = useState("");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const list = usePaged<Row>(allowed ? "/admin/tickets" : "/admin/me", { status, mine, q: query });

  if (!allowed) return <NoAccess text="Only super admins, admins and support can see tickets." />;

  return (
    <div className="space-y-6">
      <PageHeader title="Support tickets" description="Customer questions. High priority first, then the most recent." />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(q.trim());
        }}
        className="flex flex-wrap gap-2"
      >
        <div className="flex h-9 min-w-[240px] flex-1 items-center gap-2 rounded-md border border-input bg-card px-2.5">
          <Search size={14} className="text-subtle-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="#number, subject or email (press Enter)" className="h-full flex-1 bg-transparent text-sm outline-none" />
        </div>
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className={selectCls}>
          <option value="open">Needs reply</option>
          <option value="pending">Waiting for customer</option>
          <option value="closed">Closed</option>
          <option value="">All</option>
        </select>
        <select aria-label="Assigned" value={mine} onChange={(e) => setMine(e.target.value)} className={selectCls}>
          <option value="">Anyone</option>
          <option value="1">Assigned to me</option>
        </select>
      </form>

      {list.error && <ErrorNote message={list.error} onRetry={list.reload} />}
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {list.loading ? (
          <Loading />
        ) : list.items.length === 0 ? (
          <EmptyState icon={LifeBuoy} title="No tickets here" />
        ) : (
          <ul className="divide-y divide-border">
            {list.items.map((t) => (
              <li key={t.id}>
                <Link href={`/admin/tickets/${t.id}`} className="flex flex-wrap items-center gap-3 px-5 py-3.5 hover:bg-accent/50">
                  <span className="w-12 font-mono text-xs text-muted-foreground">#{t.number}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-foreground">{t.subject}</span>
                      {t.priority === "high" && <Pill tone="danger">High</Pill>}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {t.user.email} · {CATEGORY_LABEL[t.category] ?? t.category} · {formatDateTime(t.lastMessageAt)}
                      {t.assignedTo ? ` · ${t.assignedTo.email}` : " · unassigned"}
                    </span>
                  </span>
                  <Pill tone={STATUS_FOR_STAFF[t.status].tone}>{STATUS_FOR_STAFF[t.status].label}</Pill>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      {list.hasMore && (
        <div className="flex justify-center">
          <button onClick={() => void list.loadMore()} disabled={list.more} className="btn-secondary">
            {list.more && <Loader2 size={14} className="animate-spin" />} Load more
          </button>
        </div>
      )}
    </div>
  );
}
