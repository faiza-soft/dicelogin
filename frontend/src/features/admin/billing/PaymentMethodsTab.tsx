"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Loader2, Pencil, Plus, Trash2, Wallet } from "lucide-react";
import EmptyState from "@/components/common/EmptyState";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading, Panel } from "@/components/common/Panel";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, errorMessage } from "@/lib/api";
import { useApiData } from "@/lib/useApiData";

type Method = { id: string; coin: string; network: string; networkLabel: string; address: string; note: string; active: boolean; sortOrder: number };

export const NETWORK_OPTIONS = [
  { id: "TRC20", label: "Tron (TRC20)" },
  { id: "BEP20", label: "BNB Smart Chain (BEP20)" },
  { id: "ERC20", label: "Ethereum (ERC20)" },
  { id: "LTC", label: "Litecoin" },
] as const;

const field = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";
const empty = { coin: "", network: "TRC20", address: "", note: "", sortOrder: "0" };

export default function PaymentMethodsTab({ canWrite }: { canWrite: boolean }) {
  const { data, error, loading, reload } = useApiData<{ methods: Method[] }>("/admin/billing/payment-methods");
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<Method | null>(null);
  const [busy, setBusy] = useState(false);

  const call = async (path: string, method: "POST" | "PATCH" | "DELETE", body: unknown, done: string) => {
    setBusy(true);
    try {
      const res = await api<{ removed?: boolean }>(path, { method, body, noWorkspace: true });
      toast.success(method === "DELETE" && res.removed === false ? "Turned off — it was used for payments, so it stays in the history." : done);
      await reload();
      return true;
    } catch (err) {
      toast.error(errorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = {
      coin: form.coin.trim(),
      network: form.network,
      address: form.address.trim(),
      note: form.note.trim(),
      sortOrder: Number(form.sortOrder) || 0,
    };
    const ok = editing
      ? await call(`/admin/billing/payment-methods/${editing.id}`, "PATCH", body, "Saved.")
      : await call("/admin/billing/payment-methods", "POST", body, "Payment method added.");
    if (ok) {
      setForm(empty);
      setEditing(null);
    }
  };

  const methods = data?.methods ?? [];
  const formBody = (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="space-y-1.5">
        <span className="text-sm font-medium text-foreground">Coin</span>
        <input value={form.coin} onChange={(e) => setForm({ ...form, coin: e.target.value.toUpperCase() })} required maxLength={10} placeholder="USDT" className={field} />
      </label>
      <label className="space-y-1.5">
        <span className="text-sm font-medium text-foreground">Network</span>
        <select value={form.network} onChange={(e) => setForm({ ...form, network: e.target.value })} className={field}>
          {NETWORK_OPTIONS.map((n) => (
            <option key={n.id} value={n.id}>
              {n.label}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-1.5 sm:col-span-2">
        <span className="text-sm font-medium text-foreground">Wallet address</span>
        <input
          value={form.address}
          onChange={(e) => setForm({ ...form, address: e.target.value })}
          required
          minLength={20}
          maxLength={120}
          spellCheck={false}
          placeholder="Copy it from Binance → Deposit"
          className={`${field} font-mono text-xs`}
        />
      </label>
      <label className="space-y-1.5">
        <span className="text-sm font-medium text-foreground">Note for customers (optional)</span>
        <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} maxLength={200} className={field} />
      </label>
      <label className="space-y-1.5">
        <span className="text-sm font-medium text-foreground">Order</span>
        <input type="number" min={0} max={1000} value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} className={field} />
      </label>
    </div>
  );

  return (
    <div className="space-y-4">
      {canWrite && (
        <Panel title="Add a payment method" description="Customers see the active ones on their invoice, with a QR code made from the address.">
          <form onSubmit={save} className="space-y-3">
            {formBody}
            <p className="text-xs text-muted-foreground">Double-check the address and network: a wrong one sends customers&apos; money somewhere you can&apos;t get it back.</p>
            <button type="submit" disabled={busy} className="btn-primary disabled:opacity-60">
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Add
            </button>
          </form>
        </Panel>
      )}

      {error && <ErrorNote message={error} onRetry={reload} />}
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {loading && !data ? (
          <Loading />
        ) : methods.length === 0 ? (
          <EmptyState icon={Wallet} title="No payment methods" description="Customers see the payment instructions text until you add one." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-muted text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Coin</th>
                  <th className="px-4 py-2.5 font-medium">Network</th>
                  <th className="px-4 py-2.5 font-medium">Address</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {methods.map((m) => (
                  <tr key={m.id} className="border-t border-border">
                    <td className="px-4 py-3 font-medium text-foreground">{m.coin}</td>
                    <td className="px-4 py-3 text-muted-foreground">{m.networkLabel}</td>
                    <td className="max-w-[320px] px-4 py-3">
                      <span className="block break-all font-mono text-xs text-foreground">{m.address}</span>
                      {m.note && <span className="block text-xs text-muted-foreground">{m.note}</span>}
                    </td>
                    <td className="px-4 py-3">
                      <Pill tone={m.active ? "success" : "neutral"}>{m.active ? "Shown" : "Off"}</Pill>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canWrite && (
                        <span className="flex justify-end gap-1">
                          <button
                            onClick={() => void call(`/admin/billing/payment-methods/${m.id}`, "PATCH", { active: !m.active }, m.active ? "Hidden from customers." : "Shown to customers.")}
                            disabled={busy}
                            className="btn-ghost h-8 px-2"
                          >
                            {m.active ? "Turn off" : "Turn on"}
                          </button>
                          <button
                            onClick={() => {
                              setEditing(m);
                              setForm({ coin: m.coin, network: m.network, address: m.address, note: m.note, sortOrder: String(m.sortOrder) });
                            }}
                            className="btn-ghost h-8 px-2"
                            aria-label={`Edit ${m.coin} ${m.networkLabel}`}
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            onClick={() => void call(`/admin/billing/payment-methods/${m.id}`, "DELETE", undefined, "Removed.")}
                            disabled={busy}
                            className="btn-ghost h-8 px-2 hover:text-destructive"
                            aria-label={`Remove ${m.coin} ${m.networkLabel}`}
                          >
                            <Trash2 size={14} />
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

      {editing && (
        <Dialog
          open
          onOpenChange={(o) => {
            if (!o && !busy) {
              setEditing(null);
              setForm(empty);
            }
          }}
        >
          <DialogContent className="sm:max-w-lg">
            <form onSubmit={save} className="space-y-4">
              <DialogHeader>
                <DialogTitle>
                  Edit {editing.coin} · {editing.networkLabel}
                </DialogTitle>
                <DialogDescription>Payments already sent keep the address they were paid to.</DialogDescription>
              </DialogHeader>
              {formBody}
              <DialogFooter>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(null);
                    setForm(empty);
                  }}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="btn-primary disabled:opacity-60">
                  {busy && <Loader2 size={14} className="animate-spin" />} Save
                </button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
