"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Loader2, Plus, Tag } from "lucide-react";
import EmptyState from "@/components/common/EmptyState";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading, Panel, formatDay } from "@/components/common/Panel";
import { api, errorMessage } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import { useApiData } from "@/lib/useApiData";
import Pagination from "@/components/common/Pagination";
import { useClientPage } from "@/lib/useClientPage";

type Coupon = {
  id: string;
  code: string;
  description: string;
  percentOff: number | null;
  amountOff: number | null;
  maxRedemptions: number | null;
  redemptions: number;
  expiresAt: string | null;
  planIds: string[];
  active: boolean;
};

const field = "h-9 rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

export default function CouponsTab({ canWrite }: { canWrite: boolean }) {
  const { data, error, loading, reload } = useApiData<{ coupons: Coupon[] }>("/admin/billing/coupons");
  const { pageItems, pager } = useClientPage(data?.coupons ?? [], "admin-coupons");
  const [code, setCode] = useState("");
  const [kind, setKind] = useState<"percent" | "amount">("percent");
  const [value, setValue] = useState("20");
  const [max, setMax] = useState("");
  const [expires, setExpires] = useState("");
  const [busy, setBusy] = useState(false);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(value);
    if (!n || n <= 0) return;
    setBusy(true);
    try {
      await api("/admin/billing/coupons", {
        method: "POST",
        noWorkspace: true,
        body: {
          code: code.trim(),
          ...(kind === "percent" ? { percentOff: Math.round(n) } : { amountOff: Math.round(n * 100) }),
          maxRedemptions: max ? Number(max) : null,
          expiresAt: expires ? new Date(`${expires}T23:59:59Z`).toISOString() : null,
        },
      });
      toast.success("Coupon created.");
      setCode("");
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (c: Coupon) => {
    try {
      await api(`/admin/billing/coupons/${c.id}`, { method: "PATCH", body: { active: !c.active }, noWorkspace: true });
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  if (loading && !data) return <Loading />;
  if (error) return <ErrorNote message={error} onRetry={reload} />;
  const coupons = data?.coupons ?? [];

  return (
    <div className="space-y-4">
      {canWrite && (
        <Panel title="New coupon">
          <form onSubmit={create} className="flex flex-wrap items-end gap-3">
            <label className="space-y-1.5">
              <span className="block text-xs font-medium text-muted-foreground">Code</span>
              <input value={code} onChange={(e) => setCode(e.target.value)} required minLength={3} maxLength={40} pattern="[A-Za-z0-9_-]+" className={`${field} w-36 font-mono uppercase`} />
            </label>
            <label className="space-y-1.5">
              <span className="block text-xs font-medium text-muted-foreground">Discount</span>
              <span className="flex gap-1">
                <input type="number" min={1} step="any" value={value} onChange={(e) => setValue(e.target.value)} className={`${field} w-24`} />
                <select value={kind} onChange={(e) => setKind(e.target.value as "percent" | "amount")} className={field}>
                  <option value="percent">% off</option>
                  <option value="amount">$ off</option>
                </select>
              </span>
            </label>
            <label className="space-y-1.5">
              <span className="block text-xs font-medium text-muted-foreground">Max uses</span>
              <input type="number" min={1} value={max} onChange={(e) => setMax(e.target.value)} placeholder="No limit" className={`${field} w-28`} />
            </label>
            <label className="space-y-1.5">
              <span className="block text-xs font-medium text-muted-foreground">Expires</span>
              <input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} className={field} />
            </label>
            <button type="submit" disabled={busy || code.trim().length < 3} className="btn-primary disabled:opacity-60">
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Create
            </button>
          </form>
        </Panel>
      )}

      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        {coupons.length === 0 ? (
          <EmptyState icon={Tag} title="No coupons" />
        ) : (
          <table className="w-full min-w-[620px] text-left text-sm">
            <thead className="bg-muted text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Code</th>
                <th className="px-4 py-2.5 font-medium">Discount</th>
                <th className="px-4 py-2.5 font-medium">Used</th>
                <th className="px-4 py-2.5 font-medium">Expires</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {pageItems.map((c) => (
                <tr key={c.id} className="border-t border-border">
                  <td className="px-4 py-3 font-mono text-foreground">{c.code}</td>
                  <td className="px-4 py-3 text-foreground">{c.percentOff ? `${c.percentOff}%` : formatMoney(c.amountOff ?? 0)}</td>
                  <td className="px-4 py-3 tabular-nums text-muted-foreground">
                    {c.redemptions}
                    {c.maxRedemptions ? ` / ${c.maxRedemptions}` : ""}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{c.expiresAt ? formatDay(c.expiresAt) : "Never"}</td>
                  <td className="px-4 py-3">{c.active ? <Pill tone="success">Active</Pill> : <Pill>Off</Pill>}</td>
                  <td className="px-4 py-3 text-right">
                    {canWrite && (
                      <button onClick={() => void toggle(c)} className="btn-ghost h-8 px-2">
                        {c.active ? "Turn off" : "Turn on"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pagination {...pager} />
      </div>
    </div>
  );
}
