"use client";

import Link from "next/link";
import { useState } from "react";
import toast from "react-hot-toast";
import { ExternalLink, Loader2, PlugZap } from "lucide-react";
import Pill from "@/components/common/Badge";
import { ErrorNote, formatDateTime } from "@/components/common/Panel";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import DataTable, { type Column } from "@/features/admin/ui/DataTable";
import { FilterSelect, ListToolbar } from "@/features/admin/ui/ListToolbar";
import { api, errorMessage } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import { usePaged } from "@/lib/usePaged";

type Row = {
  id: string;
  provider: string;
  gateway: string;
  status: "pending" | "paid" | "review" | "wrong_amount" | "expired" | "failed" | "closed";
  providerStatus: string;
  amount: number;
  amountPaid: number | null;
  currency: string;
  paidWith: string;
  txId: string | null;
  note: string;
  url: string;
  expiresAt: string | null;
  paidAt: string | null;
  createdAt: string;
  invoice: { id: string; number: string; status: string; customerEmail: string; userId: string | null };
};

export const GATEWAY_STATUS = {
  pending: { label: "Waiting", tone: "neutral" },
  paid: { label: "Paid", tone: "success" },
  review: { label: "Needs a look", tone: "danger" },
  wrong_amount: { label: "Too little paid", tone: "danger" },
  expired: { label: "Expired", tone: "neutral" },
  failed: { label: "Failed", tone: "neutral" },
  closed: { label: "Closed by staff", tone: "neutral" },
} as const;

const field = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

/** Admin → Billing → Gateway payments: what customers paid (or tried to) on a gateway's page */
export default function GatewayPaymentsTab({ canWrite, onChange }: { canWrite: boolean; onChange: () => void }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const list = usePaged<Row>("/admin/billing/gateway-payments", { q: query, status }, { inUrl: false });
  const [busy, setBusy] = useState("");
  const [closing, setClosing] = useState<Row | null>(null);

  const check = async (r: Row) => {
    setBusy(r.id);
    try {
      const res = await api<{ status: Row["status"] }>(`/admin/billing/gateway-payments/${r.id}/check`, { method: "POST", noWorkspace: true });
      toast.success(`${r.gateway} says: ${GATEWAY_STATUS[res.status]?.label ?? res.status}.`);
      void list.reload();
      onChange();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy("");
    }
  };

  const columns: Column<Row>[] = [
    {
      key: "invoice",
      header: "Invoice",
      mobile: "title",
      cell: (r) => (
        <>
          <span className="block font-medium text-foreground">{r.invoice.number}</span>
          <span className="block break-all text-xs text-muted-foreground">
            {r.invoice.userId ? (
              <Link href={`/admin/users/${r.invoice.userId}`} className="hover:text-primary tap">
                {r.invoice.customerEmail}
              </Link>
            ) : (
              r.invoice.customerEmail
            )}
          </span>
        </>
      ),
    },
    {
      key: "amount",
      header: "Amount",
      className: "tabular-nums",
      cell: (r) => (
        <>
          <span className="block text-foreground">{formatMoney(r.amount, r.currency)}</span>
          {r.amountPaid != null && r.amountPaid !== r.amount && <span className="block text-xs text-muted-foreground">paid {formatMoney(r.amountPaid)}</span>}
          {r.paidWith && <span className="block text-xs text-muted-foreground">{r.paidWith}</span>}
          {r.txId && <span className="block max-w-[14rem] truncate font-mono text-[11px] text-muted-foreground" title={r.txId}>{r.txId}</span>}
        </>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => (
        <>
          <Pill tone={GATEWAY_STATUS[r.status]?.tone ?? "neutral"}>{GATEWAY_STATUS[r.status]?.label ?? r.status}</Pill>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {r.gateway}
            {r.providerStatus ? `: ${r.providerStatus}` : ""}
          </span>
          {r.note && <span className="mt-0.5 block max-w-xs text-xs text-foreground">{r.note}</span>}
        </>
      ),
    },
    {
      key: "when",
      header: "Started",
      className: "whitespace-nowrap text-muted-foreground",
      cell: (r) => (
        <>
          {formatDateTime(r.createdAt)}
          {r.paidAt && <span className="block text-xs">paid {formatDateTime(r.paidAt)}</span>}
        </>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <ListToolbar query={query} onSearch={setQuery} placeholder="Invoice, email or TxID (press Enter)">
        <FilterSelect
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            { value: "", label: "All" },
            { value: "attention", label: "Needs a look" },
            ...Object.entries(GATEWAY_STATUS).map(([value, s]) => ({ value, label: s.label })),
          ]}
        />
      </ListToolbar>
      {list.error && <ErrorNote message={list.error} onRetry={list.reload} />}
      <DataTable
        rows={list.items}
        rowKey={(r) => r.id}
        columns={columns}
        loading={list.loading}
        empty={{ icon: PlugZap, title: "No gateway payments", description: "Payments customers make on a gateway's page (Cryptomus, …) show up here." }}
        actions={(r) => (
          <div className="flex justify-end gap-1.5">
            {r.status === "pending" && (
              <a href={r.url} target="_blank" rel="noreferrer" className="btn-secondary h-8 px-2.5" aria-label="Open the payment page">
                <ExternalLink size={14} />
              </a>
            )}
            {canWrite && ["pending", "wrong_amount", "expired", "failed"].includes(r.status) && (
              <button onClick={() => void check(r)} disabled={busy === r.id} className="btn-secondary h-8 px-3">
                {busy === r.id && <Loader2 size={14} className="animate-spin" />}
                Check again
              </button>
            )}
            {canWrite && (r.status === "review" || r.status === "wrong_amount") && (
              <button onClick={() => setClosing(r)} className="btn-secondary h-8 px-3">
                Close
              </button>
            )}
          </div>
        )}
        pager={list.pager}
        minWidth={860}
      />
      {closing && (
        <CloseDialog
          row={closing}
          onClose={() => setClosing(null)}
          onDone={() => {
            void list.reload();
            onChange();
          }}
        />
      )}
    </div>
  );
}

function CloseDialog({ row, onClose, onDone }: { row: Row; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/admin/billing/gateway-payments/${row.id}/close`, { method: "POST", noWorkspace: true, body: { note: note.trim() } });
      toast.success("Closed.");
      onDone();
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Close this payment</DialogTitle>
            <DialogDescription>
              {row.note || `${row.gateway} payment for ${row.invoice.number}.`} Refund it on {row.gateway}, or make a new invoice and mark it paid,
              then write here what you did.
            </DialogDescription>
          </DialogHeader>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">What was done</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Refunded on Cryptomus" className={field} />
          </label>
          <DialogFooter>
            <button type="button" onClick={onClose} disabled={busy} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={busy || note.trim().length < 3} className="btn-primary">
              {busy && <Loader2 size={14} className="animate-spin" />}
              Close it
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
