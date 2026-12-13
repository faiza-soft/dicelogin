"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Handshake, Loader2 } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import NoAccess from "@/components/common/RoleGate";
import Pill from "@/components/common/Badge";
import { ErrorNote, formatDateTime, formatDay } from "@/components/common/Panel";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import DataTable, { type Column } from "@/features/admin/ui/DataTable";
import { FilterSelect, ListToolbar } from "@/features/admin/ui/ListToolbar";
import { useUrlFilters } from "@/features/admin/ui/useUrlFilters";
import { CustomPlanDialog } from "@/features/admin/billing/SalesDialogs";
import { api, errorMessage } from "@/lib/api";
import { canOpen } from "@/lib/roles";
import { usePaged } from "@/lib/usePaged";
import { useAuth } from "@/provider/authProvider";

type Lead = {
  id: string;
  email: string;
  name: string;
  company: string;
  profiles: number;
  members: number;
  message: string;
  source: string;
  status: "new" | "contacted" | "won" | "lost";
  notes: string;
  userId: string | null;
  assignedTo: { id: string; email: string } | null;
  createdAt: string;
  updatedAt: string;
};

const STATUS = {
  new: { label: "New", tone: "danger" },
  contacted: { label: "Talking", tone: "warning" },
  won: { label: "Won", tone: "success" },
  lost: { label: "Lost", tone: "neutral" },
} as const;

const field = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

const columns: Column<Lead>[] = [
  {
    key: "who",
    header: "Who",
    mobile: "title",
    cell: (l) => (
      <>
        <span className="block break-all font-medium text-foreground">{l.company || l.name || l.email}</span>
        <span className="block break-all text-xs text-muted-foreground">
          {l.company || l.name ? `${l.email} · ` : ""}
          {l.userId ? (
            <Link href={`/admin/users/${l.userId}`} className="text-primary hover:underline tap">
              has an account
            </Link>
          ) : (
            "no account yet"
          )}
        </span>
      </>
    ),
  },
  {
    key: "size",
    header: "Wants",
    cell: (l) => (
      <span className="tabular-nums text-foreground">
        {l.profiles.toLocaleString()} profiles · {l.members.toLocaleString()} members
      </span>
    ),
  },
  { key: "status", header: "Status", cell: (l) => <Pill tone={STATUS[l.status].tone}>{STATUS[l.status].label}</Pill> },
  { key: "owner", header: "Handled by", className: "text-muted-foreground", cell: (l) => l.assignedTo?.email ?? "—" },
  { key: "when", header: "Asked", className: "whitespace-nowrap text-muted-foreground", cell: (l) => formatDay(l.createdAt) },
];

/** Admin → Sales: people who asked for a Custom plan on the pricing page */
export default function AdminSalesPage() {
  const { user } = useAuth();
  const allowed = canOpen(user?.role, "sales");
  const [filters, setFilters] = useUrlFilters({ status: "new", mine: "", q: "", lead: "" });
  const list = usePaged<Lead>(allowed ? "/admin/billing/leads" : "/admin/me", { status: filters.status, mine: filters.mine, q: filters.q });
  const [open, setOpen] = useState<Lead | null>(null);
  // the staff email about a new request links here with ?lead=
  useEffect(() => {
    if (!filters.lead || open) return;
    const found = list.items.find((l) => l.id === filters.lead);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- open the lead the link points at once the list is in
    if (found) setOpen(found);
  }, [filters.lead, list.items, open]);

  if (!allowed) return <NoAccess />;

  return (
    <div className="space-y-6">
      <PageHeader title="Sales" description="People who asked for a Custom plan. Make them a plan with its own size and price, and send the invoice." />
      <ListToolbar query={filters.q} onSearch={(q) => setFilters({ q })} placeholder="Email, name or company (press Enter)">
        <FilterSelect
          label="Status"
          value={filters.status}
          onChange={(status) => setFilters({ status })}
          options={[...Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label })), { value: "", label: "All" }]}
        />
        <FilterSelect
          label="Handled by"
          value={filters.mine}
          onChange={(mine) => setFilters({ mine })}
          options={[
            { value: "", label: "Anyone" },
            { value: "1", label: "Me" },
          ]}
        />
      </ListToolbar>

      {list.error && <ErrorNote message={list.error} onRetry={list.reload} />}

      <DataTable
        rows={list.items}
        rowKey={(l) => l.id}
        columns={columns}
        loading={list.loading}
        empty={{ icon: Handshake, title: "No requests here", description: filters.status === "new" ? "New Custom plan requests from the pricing page show up here." : undefined }}
        actions={(l) => (
          <button onClick={() => setOpen(l)} className="btn-secondary h-8 px-3">
            Open
          </button>
        )}
        pager={list.pager}
        minWidth={820}
      />

      {open && (
        <LeadDialog
          lead={open}
          canSell={user?.role === "SUPER_ADMIN" || user?.role === "FINANCE"}
          canEdit={user?.role !== "SUPPORT"}
          meId={user?.id ?? ""}
          onClose={() => {
            setOpen(null);
            if (filters.lead) setFilters({ lead: "" });
          }}
          onSaved={() => void list.reload()}
        />
      )}
    </div>
  );
}

function LeadDialog({
  lead,
  canSell,
  canEdit,
  meId,
  onClose,
  onSaved,
}: {
  lead: Lead;
  canSell: boolean;
  canEdit: boolean;
  meId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [status, setStatus] = useState(lead.status);
  const [notes, setNotes] = useState(lead.notes);
  const [assignedToId, setAssignedToId] = useState(lead.assignedTo?.id ?? null);
  const [busy, setBusy] = useState(false);
  const [making, setMaking] = useState(false);
  const changed = status !== lead.status || notes !== lead.notes || assignedToId !== (lead.assignedTo?.id ?? null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/admin/billing/leads/${lead.id}`, { method: "PATCH", noWorkspace: true, body: { status, notes: notes.trim(), assignedToId } });
      toast.success("Saved.");
      onSaved();
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (making && lead.userId) {
    return (
      <CustomPlanDialog
        userId={lead.userId}
        email={lead.email}
        lead={lead}
        onClose={() => setMaking(false)}
        onSaved={() => {
          onSaved();
          onClose();
        }}
      />
    );
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={save} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{lead.company || lead.name || lead.email}</DialogTitle>
            <DialogDescription>
              <a href={`mailto:${lead.email}`} className="text-primary hover:underline">
                {lead.email}
              </a>
              {lead.name && lead.company ? ` · ${lead.name}` : ""} · asked {formatDateTime(lead.createdAt)}
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3 rounded-md bg-muted/60 p-3 text-sm">
            <span>
              <span className="block text-xs text-muted-foreground">Profiles</span>
              <span className="font-medium text-foreground">{lead.profiles.toLocaleString()}</span>
            </span>
            <span>
              <span className="block text-xs text-muted-foreground">Team members</span>
              <span className="font-medium text-foreground">{lead.members.toLocaleString()}</span>
            </span>
          </div>
          {lead.message && <p className="whitespace-pre-wrap rounded-md border border-border p-3 text-sm text-foreground">{lead.message}</p>}

          {canEdit && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-sm font-medium text-foreground">Status</span>
                  <select value={status} onChange={(e) => setStatus(e.target.value as Lead["status"])} className={field}>
                    {Object.entries(STATUS).map(([v, s]) => (
                      <option key={v} value={v}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="space-y-1.5">
                  <span className="block text-sm font-medium text-foreground">Handled by</span>
                  {assignedToId === meId ? (
                    <button type="button" onClick={() => setAssignedToId(null)} className="btn-secondary h-9 w-full">
                      You · let go
                    </button>
                  ) : (
                    <button type="button" onClick={() => setAssignedToId(meId)} className="btn-secondary h-9 w-full">
                      {assignedToId ? "Take it over" : "Take it"}
                    </button>
                  )}
                </div>
              </div>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-foreground">Notes (staff only)</span>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  maxLength={5000}
                  className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus:border-foreground/40"
                />
              </label>
            </>
          )}

          {canSell &&
            (lead.userId ? (
              <button type="button" onClick={() => setMaking(true)} className="btn-secondary w-full">
                Make a Custom plan for them
              </button>
            ) : (
              <p className="rounded-md border border-border p-3 text-xs text-muted-foreground">
                There&apos;s no DiceLogin account with this email yet. Ask them to sign up with it, then make the Custom plan from here.
              </p>
            ))}

          <DialogFooter>
            <button type="button" onClick={onClose} className="btn-secondary">
              Close
            </button>
            {canEdit && (
              <button type="submit" disabled={busy || !changed} className="btn-primary disabled:opacity-60">
                {busy && <Loader2 size={14} className="animate-spin" />} Save
              </button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
