"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Loader2 } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import NoAccess from "@/components/common/RoleGate";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading } from "@/components/common/Panel";
import { useAuth } from "@/provider/authProvider";
import { api, errorMessage } from "@/lib/api";
import { canOpen } from "@/lib/roles";
import { formatMoney } from "@/lib/money";
import { useApiData } from "@/lib/useApiData";
import { lastFreeDay } from "@/lib/launchOffer";

type Plan = {
  id: string;
  name: string;
  description: string;
  priceMonthly: number;
  priceYearly: number;
  currency: string;
  profileLimit: number;
  memberLimit: number;
  addonProfileStep: number;
  addonProfilePrice: number;
  addonMemberPrice: number;
  maxProfiles: number;
  maxMembers: number;
  features: string[];
  highlight: boolean;
  isPublic: boolean;
  active: boolean;
};

const field = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

function PlanEditor({ plan, editable, onSaved }: { plan: Plan; editable: boolean; onSaved: () => void }) {
  const [form, setForm] = useState({
    name: plan.name,
    description: plan.description,
    monthly: String(plan.priceMonthly / 100),
    yearly: String(plan.priceYearly / 100),
    profileLimit: String(plan.profileLimit),
    memberLimit: String(plan.memberLimit),
    addonProfileStep: String(plan.addonProfileStep),
    addonProfilePrice: String(plan.addonProfilePrice / 100),
    addonMemberPrice: String(plan.addonMemberPrice / 100),
    maxProfiles: String(plan.maxProfiles),
    maxMembers: String(plan.maxMembers),
    features: plan.features.join("\n"),
    highlight: plan.highlight,
    isPublic: plan.isPublic,
    active: plan.active,
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));
  const free = plan.id === "free";

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/admin/billing/plans/${plan.id}`, {
        method: "PATCH",
        noWorkspace: true,
        body: {
          name: form.name.trim(),
          description: form.description.trim(),
          ...(free ? {} : { priceMonthly: Math.round(Number(form.monthly) * 100), priceYearly: Math.round(Number(form.yearly) * 100) }),
          profileLimit: Number(form.profileLimit),
          memberLimit: Number(form.memberLimit),
          ...(free
            ? {}
            : {
                addonProfileStep: Math.max(1, Number(form.addonProfileStep) || 1),
                addonProfilePrice: Math.round(Number(form.addonProfilePrice) * 100),
                addonMemberPrice: Math.round(Number(form.addonMemberPrice) * 100),
                maxProfiles: Math.max(0, Number(form.maxProfiles) || 0),
                maxMembers: Math.max(0, Number(form.maxMembers) || 0),
              }),
          features: form.features.split("\n").map((f) => f.trim()).filter(Boolean),
          highlight: form.highlight,
          isPublic: form.isPublic,
          ...(free ? {} : { active: form.active }),
        },
      });
      toast.success(`${form.name} saved. The website updates within 5 minutes.`);
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="rounded-lg border border-border bg-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[15px] font-semibold text-foreground">{plan.name}</h3>
        <span className="font-mono text-xs text-muted-foreground">{plan.id}</span>
        {!plan.active && <Pill>Off</Pill>}
        {!plan.isPublic && <Pill tone="info">Hidden</Pill>}
        {plan.highlight && <Pill tone="primary">Highlighted</Pill>}
        <span className="ml-auto text-sm text-muted-foreground">
          {formatMoney(plan.priceMonthly)} / month · {formatMoney(plan.priceYearly)} / year
        </span>
      </div>
      <fieldset disabled={!editable} className="mt-4 grid gap-3 md:grid-cols-4">
        <label className="space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Name</span>
          <input value={form.name} onChange={(e) => set("name", e.target.value)} className={field} />
        </label>
        <label className="space-y-1 md:col-span-3">
          <span className="text-xs font-medium text-muted-foreground">Description</span>
          <input value={form.description} onChange={(e) => set("description", e.target.value)} className={field} />
        </label>
        <label className="space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Monthly price ($)</span>
          <input type="number" min={0} step="0.01" disabled={free} value={form.monthly} onChange={(e) => set("monthly", e.target.value)} className={field} />
        </label>
        <label className="space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Yearly price ($)</span>
          <input type="number" min={0} step="0.01" disabled={free} value={form.yearly} onChange={(e) => set("yearly", e.target.value)} className={field} />
        </label>
        <label className="space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Profiles</span>
          <input type="number" min={0} value={form.profileLimit} onChange={(e) => set("profileLimit", e.target.value)} className={field} />
        </label>
        <label className="space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Team members (besides owner)</span>
          <input type="number" min={0} value={form.memberLimit} onChange={(e) => set("memberLimit", e.target.value)} className={field} />
        </label>
        <label className="space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Add-on: profiles per pack</span>
          <input type="number" min={1} disabled={free} value={form.addonProfileStep} onChange={(e) => set("addonProfileStep", e.target.value)} className={field} />
        </label>
        <label className="space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Add-on: price per pack ($ / month, 0 = none)</span>
          <input type="number" min={0} step="0.01" disabled={free} value={form.addonProfilePrice} onChange={(e) => set("addonProfilePrice", e.target.value)} className={field} />
        </label>
        <label className="space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Add-on: price per member ($ / month, 0 = none)</span>
          <input type="number" min={0} step="0.01" disabled={free} value={form.addonMemberPrice} onChange={(e) => set("addonMemberPrice", e.target.value)} className={field} />
        </label>
        <p className="self-end pb-2 text-xs text-muted-foreground">A year of add-ons is twelve months less the yearly discount.</p>
        <label className="space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Most profiles with add-ons (0 = no limit; past it: Custom)</span>
          <input type="number" min={0} disabled={free} value={form.maxProfiles} onChange={(e) => set("maxProfiles", e.target.value)} className={field} />
        </label>
        <label className="space-y-1">
          <span className="text-xs font-medium text-muted-foreground">Most team members with add-ons (0 = no limit)</span>
          <input type="number" min={0} disabled={free} value={form.maxMembers} onChange={(e) => set("maxMembers", e.target.value)} className={field} />
        </label>
        <label className="space-y-1 md:col-span-2">
          <span className="text-xs font-medium text-muted-foreground">Feature lines (one per line, shown on the pricing page)</span>
          <textarea
            rows={4}
            value={form.features}
            onChange={(e) => set("features", e.target.value)}
            className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus:border-foreground/40"
          />
        </label>
        <div className="space-y-2 md:col-span-2">
          {(
            [
              ["highlight", "Highlight on the pricing page"],
              ["isPublic", "Show on the pricing page"],
              ["active", "Can be bought"],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={form[k]}
                disabled={free && k === "active"}
                onChange={(e) => set(k, e.target.checked)}
                className="accent-primary"
              />
              {label}
            </label>
          ))}
          {editable && (
            <button type="submit" disabled={busy} className="btn-primary mt-2">
              {busy && <Loader2 size={14} className="animate-spin" />} Save {plan.name}
            </button>
          )}
        </div>
      </fieldset>
    </form>
  );
}

/** "until" is the first paid moment (00:00 UTC); the date input shows the last free day */
const dayBefore = (iso: string) => new Date(new Date(iso).getTime() - 86_400_000).toISOString().slice(0, 10);
const dayAfter = (day: string) => new Date(new Date(`${day}T00:00:00.000Z`).getTime() + 86_400_000).toISOString();

function LaunchOfferEditor({ editable }: { editable: boolean }) {
  const { data, error, reload } = useApiData<{ until: string | null; active: boolean }>("/admin/billing/launch-promo");
  const [day, setDay] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (error) return <ErrorNote message={error} onRetry={reload} />;
  if (!data) return null;
  const value = day ?? (data.until ? dayBefore(data.until) : "");

  const save = async (until: string | null) => {
    if (until === null && !confirm("End the launch offer now? Accounts without a paid plan can no longer open profiles.")) return;
    setBusy(true);
    try {
      await api("/admin/billing/launch-promo", { method: "PUT", body: { until } });
      toast.success(until ? "Launch offer saved." : "Launch offer ended.");
      setDay(null);
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-lg border border-primary/40 bg-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[15px] font-semibold text-foreground">Launch offer</h3>
        {data.active ? <Pill tone="primary">On</Pill> : <Pill>Off</Pill>}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        {data.active && data.until
          ? `Everyone gets unlimited profiles and every feature until ${lastFreeDay(data.until)} (UTC). Buying a plan is paused until then.`
          : "Off — accounts need a paid plan to open profiles."}
      </p>
      {editable && (
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Last free day</span>
            <input type="date" value={value} onChange={(e) => setDay(e.target.value)} className={field} />
          </label>
          <button type="button" disabled={busy || !value} onClick={() => void save(dayAfter(value))} className="btn-primary">
            {busy && <Loader2 size={14} className="animate-spin" />} Save
          </button>
          {data.active && (
            <button type="button" disabled={busy} onClick={() => void save(null)} className="btn-secondary">
              End offer now
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** The yearly discount: one setting for every plan and its add-ons */
function YearlyDiscountEditor({ editable, onSaved }: { editable: boolean; onSaved: () => void }) {
  const { data, error, reload } = useApiData<{ percent: number }>("/admin/billing/yearly-discount");
  const [percent, setPercent] = useState<string | null>(null);
  const [reprice, setReprice] = useState(true);
  const [busy, setBusy] = useState(false);
  if (error) return <ErrorNote message={error} onRetry={reload} />;
  if (!data) return null;
  const value = percent ?? String(data.percent);
  const n = Number(value);
  const valid = value !== "" && Number.isInteger(n) && n >= 0 && n <= 90;

  const save = async () => {
    setBusy(true);
    try {
      const res = await api<{ repriced: { name: string; from: number; to: number }[] }>("/admin/billing/yearly-discount", {
        method: "PUT",
        body: { percent: n, repriceYears: reprice },
      });
      toast.success(
        res.repriced.length
          ? `Yearly discount saved. New yearly prices: ${res.repriced.map((r) => `${r.name} ${formatMoney(r.to)}`).join(", ")}.`
          : "Yearly discount saved.",
      );
      setPercent(null);
      reload();
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-lg border border-border bg-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[15px] font-semibold text-foreground">Yearly discount</h3>
        <Pill>{data.percent}% off</Pill>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Paying yearly takes {data.percent}% off twelve months — for the plans on sale and every add-on. The website and the account page show it.
      </p>
      {editable && (
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="space-y-1">
            <span className="text-xs font-medium text-muted-foreground">Discount (%)</span>
            <input inputMode="numeric" value={value} onChange={(e) => setPercent(e.target.value.replace(/[^\d]/g, "").slice(0, 2))} className="h-9 w-24 rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40" />
          </label>
          <label className="flex h-9 items-center gap-2 text-sm text-foreground">
            <input type="checkbox" checked={reprice} onChange={(e) => setReprice(e.target.checked)} className="size-4 accent-[var(--primary)]" />
            Set the yearly prices of the plans on sale to match
          </label>
          <button type="button" disabled={busy || !valid || (n === data.percent && !reprice)} onClick={() => void save()} className="btn-primary">
            {busy && <Loader2 size={14} className="animate-spin" />} Save
          </button>
        </div>
      )}
    </div>
  );
}

export default function AdminPlansPage() {
  const { user } = useAuth();
  const allowed = canOpen(user?.role, "plans");
  const editable = user?.role === "SUPER_ADMIN";
  const { data, error, loading, reload } = useApiData<{ plans: Plan[] }>(allowed ? "/admin/billing/plans" : null);

  if (!allowed) return <NoAccess />;
  if (loading && !data) return <Loading />;
  if (error) return <ErrorNote message={error} onRetry={reload} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Plans and limits"
        description={
          editable
            ? "Prices apply to new invoices. Limits apply right away to everyone on the plan."
            : "Only a super admin can change plans."
        }
      />
      <LaunchOfferEditor editable={editable} />
      <YearlyDiscountEditor editable={editable} onSaved={() => void reload()} />
      <div className="space-y-4">
        {(data?.plans ?? []).map((p) => (
          <PlanEditor key={`${p.id}-${p.priceMonthly}-${p.profileLimit}-${p.addonProfileStep}-${p.addonProfilePrice}-${p.addonMemberPrice}-${p.maxProfiles}-${p.maxMembers}`} plan={p} editable={editable} onSaved={() => void reload()} />
        ))}
      </div>
    </div>
  );
}
