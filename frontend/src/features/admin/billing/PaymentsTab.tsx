"use client";

import Link from "next/link";
import { useState } from "react";
import toast from "react-hot-toast";
import { ExternalLink, Image as ImageIcon, Loader2, Search, Wallet } from "lucide-react";
import EmptyState from "@/components/common/EmptyState";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading, formatDay } from "@/components/common/Panel";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PAYMENT_LABEL, PAYMENT_TONE, type Payment } from "@/features/account/billing/types";
import { usePaged } from "@/features/admin/usePaged";
import { api, errorMessage } from "@/lib/api";
import { formatMoney } from "@/lib/money";

type Row = Payment & {
  amountReceived: number | null;
  reviewNote: string;
  reviewedBy: string | null;
  explorerUrl: string | null;
  suggestedPeriodEnd: string | null;
  user: { id: string; email: string };
  invoice: { id: string; number: string; description: string; total: number; currency: string; status: string; interval: string };
};

const field = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";
const selectCls = "h-9 rounded-md border border-input bg-card px-2.5 text-sm outline-none focus:border-foreground/40";
const REASONS = [
  "No transaction with this ID on that network.",
  "The amount received is less than the invoice.",
  "The payment went to a different address.",
  "The screenshot doesn't match the transaction.",
];

const toDateInput = (iso: string) => iso.slice(0, 10);

export default function PaymentsTab({ canWrite, onChange }: { canWrite: boolean; onChange: () => void }) {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("pending");
  const list = usePaged<Row>("/admin/billing/payments", { q: query, status });
  const [shot, setShot] = useState<{ row: Row; url: string | null } | null>(null);
  const [approve, setApprove] = useState<Row | null>(null);
  const [reject, setReject] = useState<Row | null>(null);
  const [amount, setAmount] = useState("");
  const [until, setUntil] = useState("");
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const openShot = async (row: Row) => {
    setShot({ row, url: null });
    try {
      const res = await api<{ dataUrl: string }>(`/admin/billing/payments/${row.id}/screenshot`, { noWorkspace: true });
      setShot({ row, url: res.dataUrl });
    } catch (err) {
      toast.error(errorMessage(err));
      setShot(null);
    }
  };

  const openApprove = (row: Row) => {
    setApprove(row);
    setAmount((row.invoice.total / 100).toFixed(2));
    setUntil(row.suggestedPeriodEnd ? toDateInput(row.suggestedPeriodEnd) : "");
    setNote("");
  };

  const done = (msg: string) => {
    toast.success(msg);
    setApprove(null);
    setReject(null);
    setReason("");
    list.reload();
    onChange();
  };

  const runApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approve) return;
    const cents = Math.round(Number(amount) * 100);
    if (!Number.isFinite(cents) || cents < 0) return;
    // the default end date is worked out again on the server when it's unchanged
    const changed = approve.suggestedPeriodEnd && until && until !== toDateInput(approve.suggestedPeriodEnd);
    setBusy(true);
    try {
      await api(`/admin/billing/payments/${approve.id}/approve`, {
        method: "POST",
        noWorkspace: true,
        body: { amountReceived: cents, note: note.trim(), ...(changed ? { periodEnd: new Date(`${until}T23:59:59Z`).toISOString() } : {}) },
      });
      done("Approved — the plan is active and the customer gets an email.");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const runReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reject) return;
    setBusy(true);
    try {
      await api(`/admin/billing/payments/${reject.id}/reject`, { method: "POST", noWorkspace: true, body: { reason: reason.trim() } });
      done("Rejected — the customer gets an email and can send it again.");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const differs = approve && Math.round(Number(amount) * 100) !== approve.invoice.total;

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
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="TxID, invoice number or email (press Enter)" className="h-full flex-1 bg-transparent text-sm outline-none" />
        </div>
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className={selectCls}>
          <option value="pending">To check</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="">All</option>
        </select>
      </form>

      {list.error && <ErrorNote message={list.error} onRetry={list.reload} />}

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {list.loading ? (
          <Loading />
        ) : list.items.length === 0 ? (
          <EmptyState icon={Wallet} title="No payments here" description={status === "pending" ? "Nothing is waiting to be checked." : undefined} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead className="bg-muted text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Sent</th>
                  <th className="px-4 py-2.5 font-medium">Customer / invoice</th>
                  <th className="px-4 py-2.5 font-medium">Paid with</th>
                  <th className="px-4 py-2.5 font-medium">Transaction</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {list.items.map((p) => (
                  <tr key={p.id} className="border-t border-border align-top">
                    <td className="px-4 py-3 text-muted-foreground">{formatDay(p.createdAt)}</td>
                    <td className="px-4 py-3">
                      <Link href={`/admin/users/${p.user.id}`} className="block text-foreground hover:text-primary">
                        {p.user.email}
                      </Link>
                      <span className="block font-mono text-xs text-muted-foreground">{p.invoice.number}</span>
                      <span className="block text-xs text-muted-foreground">
                        {p.invoice.description} · <span className="font-medium text-foreground">{formatMoney(p.invoice.total, p.invoice.currency)}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="block font-medium text-foreground">{p.coin}</span>
                      <span className="block text-xs text-muted-foreground">{p.networkLabel}</span>
                    </td>
                    <td className="max-w-[260px] px-4 py-3">
                      {p.explorerUrl ? (
                        <a href={p.explorerUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-start gap-1 break-all font-mono text-xs text-foreground hover:text-primary">
                          {p.txId} <ExternalLink size={12} className="mt-px shrink-0" />
                        </a>
                      ) : (
                        <span className="break-all font-mono text-xs text-foreground">{p.txId}</span>
                      )}
                      <span className="mt-1 block break-all font-mono text-[11px] text-muted-foreground">to {p.address}</span>
                      <button onClick={() => void openShot(p)} className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                        <ImageIcon size={12} /> Screenshot
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <Pill tone={PAYMENT_TONE[p.status]}>{PAYMENT_LABEL[p.status]}</Pill>
                      {p.status === "approved" && p.amountReceived !== null && (
                        <span className="block text-xs text-muted-foreground">received {formatMoney(p.amountReceived, p.invoice.currency)}</span>
                      )}
                      {p.status === "rejected" && p.rejectReason && <span className="block text-xs text-muted-foreground">{p.rejectReason}</span>}
                      {p.reviewedBy && <span className="block text-xs text-muted-foreground">by {p.reviewedBy}</span>}
                      {p.reviewNote && <span className="block text-xs text-muted-foreground">note: {p.reviewNote}</span>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canWrite && p.status === "pending" && p.invoice.status === "open" && (
                        <span className="flex justify-end gap-1">
                          <button onClick={() => openApprove(p)} className="btn-primary h-8 px-3">
                            Approve
                          </button>
                          <button onClick={() => setReject(p)} className="btn-ghost h-8 px-2">
                            Reject
                          </button>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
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

      {shot && (
        <Dialog open onOpenChange={(o) => !o && setShot(null)}>
          <DialogContent className="sm:max-w-3xl">
            <DialogHeader>
              <DialogTitle>Screenshot · {shot.row.invoice.number}</DialogTitle>
              <DialogDescription>
                {shot.row.user.email} · {shot.row.coin} on {shot.row.networkLabel}
              </DialogDescription>
            </DialogHeader>
            <div className="max-h-[70vh] overflow-auto rounded-md border border-border bg-muted/40">
              {shot.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={shot.url} alt="Payment screenshot sent by the customer" className="mx-auto max-w-full" />
              ) : (
                <Loading />
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}

      {approve && (
        <Dialog open onOpenChange={(o) => !o && !busy && setApprove(null)}>
          <DialogContent className="sm:max-w-md">
            <form onSubmit={runApprove} className="space-y-4">
              <DialogHeader>
                <DialogTitle>Approve payment · {approve.invoice.number}</DialogTitle>
                <DialogDescription>
                  {approve.user.email} · {approve.invoice.description} · {formatMoney(approve.invoice.total, approve.invoice.currency)}. Only after you&apos;ve seen the
                  transaction on the explorer.
                </DialogDescription>
              </DialogHeader>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-foreground">Amount received ({approve.invoice.currency})</span>
                <input type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required className={field} />
                {differs && <span className="block text-xs text-warning">Different from the invoice total — it&apos;s recorded as received.</span>}
              </label>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-foreground">Plan active until</span>
                <input type="date" value={until} onChange={(e) => setUntil(e.target.value)} required className={field} />
                <span className="block text-xs text-muted-foreground">Default: one {approve.invoice.interval === "year" ? "year" : "month"}, added to a plan that is still running.</span>
              </label>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-foreground">Note (staff only, optional)</span>
                <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className={field} />
              </label>
              <DialogFooter>
                <button type="button" onClick={() => setApprove(null)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={busy || !amount || !until} className="btn-primary disabled:opacity-60">
                  {busy && <Loader2 size={14} className="animate-spin" />} Approve and start the plan
                </button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {reject && (
        <Dialog open onOpenChange={(o) => !o && !busy && setReject(null)}>
          <DialogContent className="sm:max-w-md">
            <form onSubmit={runReject} className="space-y-4">
              <DialogHeader>
                <DialogTitle>Reject payment · {reject.invoice.number}</DialogTitle>
                <DialogDescription>The customer sees the reason and can send the payment again.</DialogDescription>
              </DialogHeader>
              <div className="flex flex-wrap gap-1.5">
                {REASONS.map((r) => (
                  <button key={r} type="button" onClick={() => setReason(r)} className="rounded-md border border-input px-2 py-1 text-xs text-foreground hover:border-foreground/30">
                    {r}
                  </button>
                ))}
              </div>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-foreground">Reason</span>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  required
                  minLength={3}
                  maxLength={300}
                  rows={3}
                  className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus:border-foreground/40"
                />
              </label>
              <DialogFooter>
                <button type="button" onClick={() => setReject(null)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={busy || reason.trim().length < 3} className="btn-primary disabled:opacity-60">
                  {busy && <Loader2 size={14} className="animate-spin" />} Reject
                </button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
