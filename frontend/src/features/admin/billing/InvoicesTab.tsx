"use client";

import Link from "next/link";
import { useState } from "react";
import toast from "react-hot-toast";
import { Loader2, Receipt } from "lucide-react";
import Pill from "@/components/common/Badge";
import { ErrorNote, formatDay } from "@/components/common/Panel";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { STATUS_LABEL, STATUS_TONE, type Invoice } from "@/features/account/billing/types";
import { usePaged } from "@/lib/usePaged";
import { api, errorMessage } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import DataTable, { type Column } from "@/features/admin/ui/DataTable";
import { FilterSelect, ListToolbar } from "@/features/admin/ui/ListToolbar";
import ExportButton from "@/features/admin/ui/ExportButton";

type Row = Invoice & { providerRef: string | null; customerEmail: string; user: { id: string; email: string } | null };
type Act = { kind: "paid" | "refund" | "void"; invoice: Row };

const columns: Column<Row>[] = [
  {
    key: "invoice",
    header: "Invoice",
    mobile: "title",
    cell: (i) => (
      <>
        <span className="block font-mono text-xs text-foreground">{i.number}</span>
        <span className="text-xs text-muted-foreground">{formatDay(i.createdAt)}</span>
      </>
    ),
  },
  {
    key: "customer",
    header: "Customer",
    cell: (i) =>
      i.user ? (
        <Link href={`/admin/users/${i.user.id}`} className="break-all text-foreground hover:text-primary tap">
          {i.user.email}
        </Link>
      ) : (
        <span className="text-muted-foreground">
          {i.customerEmail || "—"} <span className="block text-xs">account deleted</span>
        </span>
      ),
  },
  {
    key: "for",
    header: "For",
    className: "text-muted-foreground",
    cell: (i) => (
      <>
        {i.description}
        {i.couponCode && <span className="block text-xs">coupon {i.couponCode}</span>}
      </>
    ),
  },
  { key: "total", header: "Total", align: "right", cell: (i) => formatMoney(i.total, i.currency) },
  {
    key: "status",
    header: "Status",
    cell: (i) => (
      <>
        <Pill tone={STATUS_TONE[i.status]}>{STATUS_LABEL[i.status]}</Pill>
        {i.providerRef && <span className="block text-xs text-muted-foreground">ref {i.providerRef}</span>}
      </>
    ),
  },
];

export default function InvoicesTab({ canWrite, onChange, initialQuery = "" }: { canWrite: boolean; onChange: () => void; initialQuery?: string }) {
  const [query, setQuery] = useState(initialQuery);
  // opened for one customer (from their account page): every invoice of theirs, not only the open ones
  const [status, setStatus] = useState(initialQuery ? "" : "open");
  const list = usePaged<Row>("/admin/billing/invoices", { q: query, status });
  const [act, setAct] = useState<Act | null>(null);
  const [reference, setReference] = useState("");
  const [endSub, setEndSub] = useState(false);
  const [busy, setBusy] = useState(false);

  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!act) return;
    setBusy(true);
    try {
      const path = `/admin/billing/invoices/${act.invoice.id}/${act.kind}`;
      const body = act.kind === "paid" ? { reference: reference.trim() } : act.kind === "refund" ? { endSubscription: endSub } : undefined;
      await api(path, { method: "POST", body, noWorkspace: true });
      toast.success(act.kind === "paid" ? "Marked paid — the plan is active." : act.kind === "refund" ? "Refunded." : "Invoice voided.");
      setAct(null);
      setReference("");
      setEndSub(false);
      list.reload();
      onChange();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <ListToolbar query={query} onSearch={setQuery} placeholder="Invoice number or email (press Enter)">
        <FilterSelect
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            { value: "", label: "All" },
            { value: "open", label: "Unpaid" },
            { value: "paid", label: "Paid" },
            { value: "refunded", label: "Refunded" },
            { value: "void", label: "Cancelled" },
          ]}
        />
        <ExportButton kind="invoices" filters={{ q: query, status }} />
      </ListToolbar>

      {list.error && <ErrorNote message={list.error} onRetry={list.reload} />}

      <DataTable
        rows={list.items}
        rowKey={(i) => i.id}
        columns={columns}
        loading={list.loading}
        empty={{ icon: Receipt, title: "No invoices", description: status === "open" ? "Nothing is waiting for payment." : undefined }}
        actions={
          canWrite
            ? (i) =>
                i.status === "open" ? (
                  <span className="flex justify-end gap-1">
                    <button onClick={() => setAct({ kind: "paid", invoice: i })} className="btn-primary h-8 px-3">
                      Mark paid
                    </button>
                    <button onClick={() => setAct({ kind: "void", invoice: i })} className="btn-ghost h-8 px-2">
                      Void
                    </button>
                  </span>
                ) : i.status === "paid" ? (
                  <button onClick={() => setAct({ kind: "refund", invoice: i })} className="btn-ghost h-8 px-2">
                    Refund
                  </button>
                ) : null
            : undefined
        }
        pager={list.pager}
        minWidth={820}
      />

      {act && (
        <Dialog open onOpenChange={(o) => !o && !busy && setAct(null)}>
          <DialogContent className="sm:max-w-md">
            <form onSubmit={run} className="space-y-4">
              <DialogHeader>
                <DialogTitle>
                  {act.kind === "paid" ? "Mark as paid" : act.kind === "refund" ? "Refund invoice" : "Void invoice"} {act.invoice.number}
                </DialogTitle>
                <DialogDescription>
                  {act.invoice.user?.email ?? act.invoice.customerEmail} · {formatMoney(act.invoice.total, act.invoice.currency)}
                  {act.kind === "paid" && " — only after the money has arrived. The plan starts right away."}
                  {act.kind === "refund" && " — send the money back first; this only records it."}
                  {act.kind === "void" && " — the customer shouldn't pay it any more."}
                </DialogDescription>
              </DialogHeader>
              {act.kind === "paid" && (
                <label className="block space-y-1.5">
                  <span className="text-sm font-medium text-foreground">Payment reference</span>
                  <input
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    required
                    minLength={2}
                    maxLength={200}
                    placeholder="Bank / bKash transaction ID"
                    autoFocus
                    className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40"
                  />
                </label>
              )}
              {act.kind === "refund" && (
                <label className="flex items-start gap-2.5 text-sm text-foreground">
                  <input type="checkbox" checked={endSub} onChange={(e) => setEndSub(e.target.checked)} className="mt-0.5 accent-primary" />
                  <span>
                    End the plan now
                    <span className="block text-xs text-muted-foreground">The account moves to Free right away.</span>
                  </span>
                </label>
              )}
              <DialogFooter>
                <button type="button" onClick={() => setAct(null)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={busy || (act.kind === "paid" && reference.trim().length < 2)} className="btn-primary disabled:opacity-60">
                  {busy && <Loader2 size={14} className="animate-spin" />} Confirm
                </button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
