"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Check, Loader2 } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { formatMoney, type ApiPlan } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { Interval, Invoice } from "./types";

/** Pick a paid plan + period (+ coupon) → an unpaid invoice */
export default function ChoosePlan({
  plans,
  currentPlanId,
  initialPlan,
  initialInterval,
  onInvoice,
}: {
  plans: ApiPlan[];
  currentPlanId: string;
  initialPlan?: string | null;
  initialInterval?: Interval;
  onInvoice: (invoice: Invoice) => void;
}) {
  const paid = plans.filter((p) => p.priceMonthly > 0 || p.priceYearly > 0);
  const [interval, setInterval] = useState<Interval>(initialInterval ?? "year");
  const [planId, setPlanId] = useState<string>(
    paid.find((p) => p.id === initialPlan)?.id ?? paid.find((p) => p.id !== currentPlanId && p.highlight)?.id ?? paid[0]?.id ?? "",
  );
  const [coupon, setCoupon] = useState("");
  const [quote, setQuote] = useState<{ code: string; discount: number; total: number } | null>(null);
  const [busy, setBusy] = useState<"coupon" | "checkout" | null>(null);

  const plan = paid.find((p) => p.id === planId);
  const price = plan ? (interval === "year" ? plan.priceYearly : plan.priceMonthly) : 0;

  const applyCoupon = async () => {
    if (!coupon.trim() || !plan) return;
    setBusy("coupon");
    try {
      const r = await api<{ code: string; discount: number; total: number }>("/billing/coupon", {
        method: "POST",
        body: { planId: plan.id, interval, coupon: coupon.trim() },
        noWorkspace: true,
      });
      setQuote(r);
      toast.success(`Coupon ${r.code} applied.`);
    } catch (err) {
      setQuote(null);
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const checkout = async () => {
    if (!plan) return;
    setBusy("checkout");
    try {
      const r = await api<{ invoice: Invoice }>("/billing/checkout", {
        method: "POST",
        body: { planId: plan.id, interval, coupon: quote?.code },
        noWorkspace: true,
      });
      onInvoice(r.invoice);
      toast.success("Invoice created. Follow the payment steps to start your plan.");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const change = (fn: () => void) => {
    fn();
    setQuote(null);
  };

  return (
    <div className="space-y-5">
      <div role="radiogroup" aria-label="Billing period" className="inline-flex rounded-lg bg-muted p-1">
        {(["month", "year"] as const).map((i) => (
          <button
            key={i}
            role="radio"
            aria-checked={interval === i}
            onClick={() => change(() => setInterval(i))}
            className={cn(
              "h-8 rounded-md px-3.5 text-sm font-medium transition-colors",
              interval === i ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {i === "month" ? "Monthly" : "Yearly · 2 months free"}
          </button>
        ))}
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {paid.map((p) => {
          const selected = p.id === planId;
          return (
            <button
              key={p.id}
              onClick={() => change(() => setPlanId(p.id))}
              aria-pressed={selected}
              className={cn(
                "rounded-lg border p-4 text-left transition-colors",
                selected ? "border-primary bg-primary-soft" : "border-border bg-card hover:bg-accent",
              )}
            >
              <span className="flex items-center justify-between">
                <span className="font-semibold text-foreground">{p.name}</span>
                {p.id === currentPlanId && <span className="text-xs text-muted-foreground">Current</span>}
              </span>
              <span className="mt-1 block text-xl font-semibold text-foreground">
                {formatMoney(interval === "year" ? p.priceYearly : p.priceMonthly, p.currency)}
                <span className="text-xs font-normal text-muted-foreground"> / {interval}</span>
              </span>
              <span className="mt-2 block space-y-1">
                {p.features.slice(0, 3).map((f) => (
                  <span key={f} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Check size={12} className="text-primary" /> {f}
                  </span>
                ))}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1.5">
          <span className="block text-sm font-medium text-foreground">Coupon (optional)</span>
          <span className="flex gap-2">
            <input
              value={coupon}
              onChange={(e) => {
                setCoupon(e.target.value);
                setQuote(null);
              }}
              placeholder="CODE"
              className="h-9 w-40 rounded-md border border-input bg-card px-3 font-mono text-sm uppercase outline-none focus:border-foreground/40"
            />
            <button type="button" onClick={applyCoupon} disabled={!coupon.trim() || busy !== null} className="btn-secondary disabled:opacity-60">
              {busy === "coupon" && <Loader2 size={14} className="animate-spin" />} Apply
            </button>
          </span>
        </label>
        <div className="ml-auto text-right">
          {quote && quote.discount > 0 && (
            <p className="text-sm text-muted-foreground">
              <span className="line-through">{formatMoney(price, plan?.currency)}</span> − {formatMoney(quote.discount, plan?.currency)}
            </p>
          )}
          <p className="text-2xl font-semibold text-foreground">{formatMoney(quote ? quote.total : price, plan?.currency)}</p>
        </div>
        <button onClick={checkout} disabled={!plan || busy !== null} className="btn-primary disabled:opacity-60">
          {busy === "checkout" && <Loader2 size={14} className="animate-spin" />} Get invoice
        </button>
      </div>
    </div>
  );
}
