"use client";

import Link from "next/link";
import { useState } from "react";
import toast from "react-hot-toast";
import { CheckCircle2, Clock, Flag, LifeBuoy, Loader2, MessageSquare, MoreHorizontal, RotateCcw, UserCheck, UserMinus } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api, errorMessage } from "@/lib/api";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import NoAccess from "@/components/common/RoleGate";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading, formatDateTime } from "@/components/common/Panel";
import { usePaged } from "@/lib/usePaged";
import Pagination from "@/components/common/Pagination";
import { FilterSelect, ListToolbar } from "@/features/admin/ui/ListToolbar";
import { useUrlFilters } from "@/features/admin/ui/useUrlFilters";
import { CATEGORY_LABEL, STATUS_FOR_STAFF, type TicketSummary } from "@/features/support/types";
import { useAuth } from "@/provider/authProvider";
import { canOpen } from "@/lib/roles";

type Row = TicketSummary & { user: { id: string; email: string }; assignedTo: { id: string; email: string } | null };

export default function AdminTicketsPage() {
  const { user } = useAuth();
  const allowed = canOpen(user?.role, "tickets");
  const [filters, setFilters] = useUrlFilters({ status: "open", assigned: "", q: "" });
  const { status, assigned, q: query } = filters;
  const list = usePaged<Row>(allowed ? "/admin/tickets" : "/admin/me", filters);
  const [busy, setBusy] = useState<string | null>(null);

  // quick changes from the list; replies happen on the ticket's page
  const change = async (t: Row, body: { status?: string; priority?: string; assignedToId?: string | null }, done: string) => {
    setBusy(t.id);
    try {
      await api(`/admin/tickets/${t.id}`, { method: "PATCH", body, noWorkspace: true });
      toast.success(done);
      await list.reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  if (!allowed) return <NoAccess text="Only super admins, admins and support can see tickets." />;

  return (
    <div className="space-y-6">
      <PageHeader title="Support tickets" description="Customer questions. High priority first, then the most recent." />
      <ListToolbar query={query} onSearch={(q) => setFilters({ q })} placeholder="#number, subject or email (press Enter)">
        <FilterSelect
          label="Status"
          value={status}
          onChange={(v) => setFilters({ status: v })}
          options={[
            { value: "open", label: "Needs reply" },
            { value: "pending", label: "Waiting for customer" },
            { value: "closed", label: "Closed" },
            { value: "", label: "All" },
          ]}
        />
        <FilterSelect
          label="Assigned"
          value={assigned}
          onChange={(v) => setFilters({ assigned: v })}
          options={[
            { value: "", label: "Anyone" },
            { value: "me", label: "Assigned to me" },
            { value: "none", label: "Not assigned" },
          ]}
        />
      </ListToolbar>

      {list.error && <ErrorNote message={list.error} onRetry={list.reload} />}
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {list.loading ? (
          <Loading />
        ) : list.items.length === 0 ? (
          <EmptyState icon={LifeBuoy} title="No tickets here" />
        ) : (
          <ul className="divide-y divide-border">
            {list.items.map((t) => (
              <li key={t.id} className="flex items-center gap-1 pr-3 hover:bg-accent/50">
                <Link href={`/admin/tickets/${t.id}`} className="flex min-w-0 flex-1 flex-wrap items-center gap-3 px-5 py-3.5">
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
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      aria-label={`Actions for ticket #${t.number}`}
                      disabled={busy === t.id}
                      className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      {busy === t.id ? <Loader2 size={15} className="animate-spin" /> : <MoreHorizontal size={16} />}
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuItem asChild>
                      <Link href={`/admin/tickets/${t.id}`}>
                        <MessageSquare size={14} /> Open and reply
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    {t.assignedTo?.id === user?.id ? (
                      <DropdownMenuItem onSelect={() => void change(t, { assignedToId: null }, "Unassigned.")}>
                        <UserMinus size={14} /> Unassign me
                      </DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem onSelect={() => void change(t, { assignedToId: user?.id ?? null }, "Assigned to you.")}>
                        <UserCheck size={14} /> Assign to me
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      onSelect={() => void change(t, { priority: t.priority === "high" ? "normal" : "high" }, t.priority === "high" ? "Priority set to normal." : "Marked high priority.")}
                    >
                      <Flag size={14} /> {t.priority === "high" ? "Normal priority" : "High priority"}
                    </DropdownMenuItem>
                    {t.status === "closed" ? (
                      <DropdownMenuItem onSelect={() => void change(t, { status: "open" }, `#${t.number} reopened.`)}>
                        <RotateCcw size={14} /> Reopen
                      </DropdownMenuItem>
                    ) : (
                      <>
                        {t.status !== "pending" && (
                          <DropdownMenuItem onSelect={() => void change(t, { status: "pending" }, "Marked as waiting for the customer.")}>
                            <Clock size={14} /> Waiting for customer
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onSelect={() => void change(t, { status: "closed" }, `#${t.number} closed.`)}>
                          <CheckCircle2 size={14} /> Close
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            ))}
          </ul>
        )}
        <Pagination {...list.pager} />
      </div>
    </div>
  );
}
