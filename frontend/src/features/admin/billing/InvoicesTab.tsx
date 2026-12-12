"use client";

import Link from "next/link";
import { useState } from "react";
import toast from "react-hot-toast";
import { Loader2, Receipt, Search } from "lucide-react";
import EmptyState from "@/components/common/EmptyState";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading, formatDay } from "@/components/common/Panel";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { STATUS_LABEL, STATUS_TONE, type Invoice } from "@/features/account/billing/types";
import { usePaged } from "@/lib/usePaged";
import Pagination from "@/components/common/Pagination";
import { api, errorMessage } from "@/lib/api";
import { formatMoney } from "@/lib/money";

type Row = Invoice & { providerRef: string | null; customerEmail: string; user: { id: string; email: string } | null };
type Act = { kind: "paid" | "refund" | "void"; invoice: Row };

const selectCls = "h-9 rounded-md border border-input bg-card px-2.5 text-sm outline-none focus:border-foreground/40";

export default function InvoicesTab({ canWrite, onChange, initialQuery = "" }: { canWrite: boolean; onChange: () => void; initialQuery?: string }) {
  const [q, setQ] = useState(initialQuery);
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
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(q.trim());
        }}
        className="flex flex-wrap gap-2"
      >
        <div className="flex h-9 min-w-[240px] flex-1 items-center gap-2 rounded-md border border-input bg-card px-2.5">
          <Search size={14} className="text-subtle-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Invoice number or email (press Enter)" className="h-full flex-1 bg-transparent text-sm outline-none" />
        </div>
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className={selectCls}>
          <option value="">All</option>
          <option value="open">Unpaid</option>
          <option value="paid">Paid</option>
          <option value="refunded">Refunded</option>
          <option value="void">Cancelled</option>
        </select>
      </form>

      {list.error && <ErrorNote message={list.error} onRetry={list.reload} />}

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {list.loading ? (
          <Loading />
        ) : list.items.length === 0 ? (
          <EmptyState icon={Receipt} title="No invoices" description={status === "open" ? "Nothing is waiting for payment." : undefined} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-muted text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Invoice</th>
                  <th className="px-4 py-2.5 font-medium">Customer</th>
                  <th className="px-4 py-2.5 font-medium">For</th>
                  <th className="px-4 py-2.5 text-right font-medium">Total</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {list.items.map((i) => (
                  <tr key={i.id} className="border-t border-border">
                    <td className="px-4 py-3">
                      <span className="block font-mono text-xs text-foreground">{i.number}</span>
                      <span className="text-xs text-muted-foreground">{formatDay(i.createdAt)}</span>
                    </td>
                    <td className="px-4 py-3">
                      {i.user ? (
                        <Link href={`/admin/users/${i.user.id}`} className="text-foreground hover:text-primary tap">
                          {i.user.email}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">
                          {i.customerEmail || "—"} <span className="block text-xs">account deleted</span>
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {i.description}
                      {i.couponCode && <span className="block text-xs">coupon {i.couponCode}</span>}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-foreground">{formatMoney(i.total, i.currency)}</td>
                    <td className="px-4 py-3">
                      <Pill tone={STATUS_TONE[i.status]}>{STATUS_LABEL[i.status]}</Pill>
                      {i.providerRef && <span className="block text-xs text-muted-foreground">ref {i.providerRef}</span>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canWrite && i.status === "open" && (
                        <span className="flex justify-end gap-1">
                          <button onClick={() => setAct({ kind: "paid", invoice: i })} className="btn-primary h-8 px-3">
                            Mark paid
                          </button>
                          <button onClick={() => setAct({ kind: "void", invoice: i })} className="btn-ghost h-8 px-2">
                            Void
                          </button>
                        </span>
                      )}
                      {canWrite && i.status === "paid" && (
                        <button onClick={() => setAct({ kind: "refund", invoice: i })} className="btn-ghost h-8 px-2">
                          Refund
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination {...list.pager} />
      </div>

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
