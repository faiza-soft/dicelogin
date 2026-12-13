"use client";

import { useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { Layers, Loader2, Users } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { dollars, fromApi, maxMembersOf, maxProfilesOf, perMonth, sellsMembers, sellsProfiles, type Extras } from "@/lib/addons";
import { formatMoney, type ApiPlan } from "@/lib/money";
import { cn } from "@/lib/utils";
import Stepper from "@/features/site/Stepper";
import QuoteLines from "./QuoteLines";
import type { Interval, Invoice } from "./types";
import { useQuote } from "./useQuote";

/** A number from the address (?profiles=40), or 0 */
const num = (v: string | null | undefined) => (v && /^\d+$/.test(v) ? Number(v) : 0);

/** Pick a paid plan, its size (add-ons) and period (+ coupon) → an unpaid invoice */
export default function ChoosePlan({
  plans,
  currentPlanId,
  current,
  initial,
  onInvoice,
}: {
  plans: ApiPlan[];
  currentPlanId: string;
  /** the add-ons on the running plan (renewing starts from them) */
  current?: Extras;
  initial?: { plan?: string | null; interval?: Interval; profiles?: string | null; members?: string | null };
  onInvoice: (invoice: Invoice) => void;
}) {
  const paid = plans.filter((p) => p.priceMonthly > 0 || p.priceYearly > 0);
  const [interval, setInterval] = useState<Interval>(initial?.interval ?? "year");
  const [planId, setPlanId] = useState<string>(
    paid.find((p) => p.id === initial?.plan)?.id ??
      paid.find((p) => p.id === currentPlanId)?.id ??
      // a Custom plan made for them
      paid.find((p) => p.custom)?.id ??
      paid.find((p) => p.highlight)?.id ??
      paid[0]?.id ??
      "",
  );
  // add-ons per plan: from the pricing page link, else what's running now (for the current plan)
  const [extras, setExtras] = useState<Record<string, Extras>>(() => {
    const start: Record<string, Extras> = {};
    if (current && paid.some((p) => p.id === currentPlanId)) start[currentPlanId] = current;
    if (initial?.plan && (initial.profiles || initial.members)) start[initial.plan] = { profiles: num(initial.profiles), members: num(initial.members) };
    return start;
  });
  const [coupon, setCoupon] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const api_ = paid.find((p) => p.id === planId);
  const plan = api_ ? fromApi(api_) : null;
  const e = extras[planId] ?? { profiles: 0, members: 0 };
  // the next plan up that goes further (Pro → Business); none: a Custom plan
  const bigger = plan
    ? paid.map(fromApi).filter((q) => q.id !== plan.id && q.monthly > plan.monthly && (!q.max?.profiles || q.max.profiles > (plan.max?.profiles ?? 0))).sort((x, y) => x.monthly - y.monthly)[0]
    : undefined;
  const setE = (next: Partial<Extras>) => setExtras((all) => ({ ...all, [planId]: { ...e, ...next } }));

  const body = plan ? { kind: "plan", planId: plan.id, interval, extraProfiles: e.profiles, extraMembers: e.members, ...(appliedCoupon ? { coupon: appliedCoupon } : {}) } : null;
  const { quote, error, loading } = useQuote(body);

  const checkout = async () => {
    if (!plan) return;
    setBusy(true);
    try {
      const r = await api<{ invoice: Invoice }>("/billing/checkout", {
        method: "POST",
        body: { planId: plan.id, interval, extraProfiles: e.profiles, extraMembers: e.members, coupon: appliedCoupon ?? undefined },
        noWorkspace: true,
      });
      onInvoice(r.invoice);
      toast.success("Invoice created. Follow the payment steps to start your plan.");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div role="radiogroup" aria-label="Billing period" className="inline-flex rounded-lg bg-muted p-1">
        {(["month", "year"] as const).map((i) => (
          <button
            key={i}
            role="radio"
            aria-checked={interval === i}
            onClick={() => setInterval(i)}
            className={cn(
              "h-8 rounded-md px-3.5 text-sm font-medium transition-colors pointer-coarse:h-11",
              interval === i ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {i === "month" ? "Monthly" : `Yearly · ${paid[0]?.yearlyDiscountPercent ?? 30}% off`}
          </button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {paid.map((p) => {
          const selected = p.id === planId;
          const pe = extras[p.id] ?? { profiles: 0, members: 0 };
          return (
            <button
              key={p.id}
              onClick={() => setPlanId(p.id)}
              aria-pressed={selected}
              className={cn("rounded-lg border p-4 text-left transition-colors", selected ? "border-primary bg-primary-soft" : "border-border bg-card hover:bg-accent")}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-semibold text-foreground">{p.name}</span>
                {p.id === currentPlanId ? (
                  <span className="text-xs text-muted-foreground">Current</span>
                ) : (
                  p.custom && <span className="text-xs font-medium text-primary">Made for you</span>
                )}
              </span>
              <span className="mt-1 block text-xl font-semibold tabular-nums text-foreground">
                {dollars(perMonth(fromApi(p), pe, interval === "year"))}
                <span className="text-xs font-normal text-muted-foreground"> / month</span>
              </span>
              <span className="mt-1 block text-xs text-muted-foreground">
                {(p.profileLimit + pe.profiles).toLocaleString("en-US")} profiles · {p.memberLimit + pe.members === 0 ? "just you" : `you + ${p.memberLimit + pe.members}`}
              </span>
            </button>
          );
        })}
      </div>

      {plan && (
        <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
          <div className="space-y-4">
            <p className="text-sm font-medium text-foreground">Size of {plan.name}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="mb-2 flex items-center justify-between gap-2 text-sm">
                  <span className="flex items-center gap-1.5 text-foreground">
                    <Layers size={14} className="text-muted-foreground" /> Profiles
                  </span>
                  {sellsProfiles(plan) && <span className="text-xs text-muted-foreground">+{plan.addons.profileStep} for {dollars(plan.addons.profilePack)}/mo</span>}
                </p>
                <Stepper
                  label="Profiles"
                  value={plan.profiles + e.profiles}
                  min={plan.profiles}
                  max={maxProfilesOf(plan)}
                  step={Math.max(1, plan.addons.profileStep)}
                  disabled={!sellsProfiles(plan)}
                  onChange={(n) => setE({ profiles: n - plan.profiles })}
                />
              </div>
              <div>
                <p className="mb-2 flex items-center justify-between gap-2 text-sm">
                  <span className="flex items-center gap-1.5 text-foreground">
                    <Users size={14} className="text-muted-foreground" /> Team members
                  </span>
                  {sellsMembers(plan) && <span className="text-xs text-muted-foreground">{dollars(plan.addons.member)}/mo each</span>}
                </p>
                <Stepper
                  label="Team members"
                  value={plan.members + e.members}
                  min={plan.members}
                  max={maxMembersOf(plan)}
                  step={1}
                  disabled={!sellsMembers(plan)}
                  format={(n) => (n === 0 ? "Just you" : `You + ${n}`)}
                  onChange={(n) => setE({ members: n - plan.members })}
                />
              </div>
            </div>
            {(plan.max?.profiles || plan.max?.members) && (
              <p className="text-xs text-muted-foreground">
                {plan.name} goes up to {[plan.max.profiles ? `${plan.max.profiles.toLocaleString("en-US")} profiles` : "", plan.max.members ? `${plan.max.members} team members` : ""].filter(Boolean).join(" and ")}. Need more?{" "}
                {bigger ? (
                  <button type="button" onClick={() => setPlanId(bigger.id)} className="font-medium text-primary hover:underline">
                    Choose {bigger.name}
                  </button>
                ) : (
                  <Link href={`/contact?plan=custom&profiles=${plan.max?.profiles ?? ""}&members=${plan.max?.members ?? ""}#custom`} className="font-medium text-primary hover:underline">
                    Ask us about a Custom plan
                  </Link>
                )}
                .
              </p>
            )}
            <label className="block space-y-1.5">
              <span className="block text-sm font-medium text-foreground">Coupon (optional)</span>
              <span className="flex gap-2">
                <input
                  value={coupon}
                  onChange={(ev) => {
                    setCoupon(ev.target.value);
                    setAppliedCoupon(null);
                  }}
                  placeholder="CODE"
                  className="h-9 w-40 rounded-md border border-input bg-card px-3 font-mono text-sm uppercase outline-none focus:border-foreground/40"
                />
                <button type="button" onClick={() => setAppliedCoupon(coupon.trim() || null)} disabled={!coupon.trim()} className="btn-secondary disabled:opacity-60">
                  Apply
                </button>
              </span>
            </label>
          </div>

          <div className="rounded-xl border border-border bg-muted/40 p-4">
            <QuoteLines quote={quote} error={error} loading={loading} />
            <button onClick={checkout} disabled={!quote || loading || busy} className="btn-primary mt-4 w-full disabled:opacity-60">
              {busy && <Loader2 size={14} className="animate-spin" />} Get invoice{quote ? ` · ${formatMoney(quote.total, quote.currency)}` : ""}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
