"use client";

import Link from "next/link";
import { useState } from "react";
import toast from "react-hot-toast";
import { ArrowDown, ArrowUp, Copy, Layers, Loader2, MoreHorizontal, Pencil, Plus, Power, Tag, X } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import NoAccess from "@/components/common/RoleGate";
import Pill from "@/components/common/Badge";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { ErrorNote, Loading } from "@/components/common/Panel";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAuth } from "@/provider/authProvider";
import { api, errorMessage } from "@/lib/api";
import { canOpen } from "@/lib/roles";
import { formatMoney } from "@/lib/money";
import { useApiData } from "@/lib/useApiData";
import { cn } from "@/lib/utils";
import DataTable, { type Column } from "@/features/admin/ui/DataTable";
import { LockPlanDialog } from "@/features/admin/billing/SalesDialogs";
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
  syncStorageMb: number;
  snapshotsKept: number;
  apiRpm: number;
  addonProfileStep: number;
  addonProfilePrice: number;
  addonMemberPrice: number;
  maxProfiles: number;
  maxMembers: number;
  features: string[];
  highlight: boolean;
  isPublic: boolean;
  active: boolean;
  sortOrder: number;
  /** accounts on it now (paid and not over) */
  subscriberCount: number;
  /** a Custom plan: whose it is */
  ownerId: string | null;
  owner: { id: string; email: string } | null;
  yearlyDiscountPercent?: number;
};

const field = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

/** On sale (pricing page) · Hidden (kept for the people on it) · Custom (one account's) · Off (can't be bought) */
const statusOf = (p: Plan) =>
  !p.active
    ? ({ label: "Off", tone: "neutral" } as const)
    : p.ownerId
      ? ({ label: "Custom", tone: "warning" } as const)
      : p.isPublic
        ? ({ label: "On sale", tone: "success" } as const)
        : ({ label: "Hidden", tone: "info" } as const);

const num = (n: number) => n.toLocaleString("en-US");
const upTo = (included: number, max: number) => (max && max > included ? `${num(included)} → ${num(max)}` : num(included));

const columns: Column<Plan>[] = [
  {
    key: "name",
    header: "Plan",
    mobile: "title",
    cell: (p) => (
      <>
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-foreground">{p.name}</span>
          {p.highlight && <Pill tone="primary">Popular</Pill>}
        </span>
        <span className="block font-mono text-xs text-muted-foreground">{p.id}</span>
        {p.ownerId && (
          <span className="block break-all text-xs text-muted-foreground">
            for{" "}
            {p.owner ? (
              <Link href={`/admin/users/${p.owner.id}`} className="text-primary hover:underline tap">
                {p.owner.email}
              </Link>
            ) : (
              "a deleted account"
            )}
          </span>
        )}
      </>
    ),
  },
  { key: "status", header: "Status", cell: (p) => <Pill tone={statusOf(p).tone}>{statusOf(p).label}</Pill> },
  {
    key: "price",
    header: "Price",
    cell: (p) =>
      p.priceMonthly + p.priceYearly === 0 ? (
        <span className="text-muted-foreground">Free</span>
      ) : (
        <>
          <span className="block tabular-nums text-foreground">{formatMoney(p.priceMonthly)} / month</span>
          <span className="block text-xs tabular-nums text-muted-foreground">{formatMoney(p.priceYearly)} / year</span>
        </>
      ),
  },
  {
    key: "size",
    header: "Profiles · members",
    cell: (p) => (
      <>
        <span className="block tabular-nums text-foreground">{upTo(p.profileLimit, p.maxProfiles)} profiles</span>
        <span className="block text-xs tabular-nums text-muted-foreground">{p.memberLimit || p.maxMembers ? `${upTo(p.memberLimit, p.maxMembers)} members` : "just the owner"}</span>
      </>
    ),
  },
  { key: "accounts", header: "Accounts", align: "right", className: "tabular-nums", cell: (p) => num(p.subscriberCount) },
];

type Tab = "price" | "size" | "features" | "display";
const TABS: { id: Tab; label: string }[] = [
  { id: "price", label: "Price" },
  { id: "size", label: "Size and limits" },
  { id: "features", label: "Features" },
  { id: "display", label: "Display" },
];

function Field({ label, hint, className, children }: { label: string; hint?: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={cn("block space-y-1.5", className)}>
      <span className="text-sm font-medium text-foreground">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

const dollars = (cents: number) => (cents / 100).toFixed(2).replace(/\.00$/, "");
const cents = (v: string) => Math.round((Number(v) || 0) * 100);
const whole = (v: string) => Math.max(0, Math.floor(Number(v) || 0));

/** Edit one plan, in four tabs. Read-only for staff who can't change plans. */
function PlanDialog({ plan, editable, onClose, onSaved }: { plan: Plan; editable: boolean; onClose: () => void; onSaved: (priceChanged: boolean) => void }) {
  const free = plan.id === "free";
  const custom = !!plan.ownerId;
  const discount = plan.yearlyDiscountPercent ?? 30;
  const [tab, setTab] = useState<Tab>("price");
  const [f, setF] = useState({
    monthly: dollars(plan.priceMonthly),
    yearly: dollars(plan.priceYearly),
    addonProfileStep: String(plan.addonProfileStep),
    addonProfilePrice: dollars(plan.addonProfilePrice),
    addonMemberPrice: dollars(plan.addonMemberPrice),
    profileLimit: String(plan.profileLimit),
    memberLimit: String(plan.memberLimit),
    maxProfiles: String(plan.maxProfiles),
    maxMembers: String(plan.maxMembers),
    storageGb: String(Math.round((plan.syncStorageMb / 1024) * 10) / 10),
    snapshotsKept: String(plan.snapshotsKept),
    apiRpm: String(plan.apiRpm),
    name: plan.name,
    description: plan.description,
    highlight: plan.highlight,
    isPublic: plan.isPublic,
    active: plan.active,
    sortOrder: String(plan.sortOrder),
  });
  const [features, setFeatures] = useState(plan.features);
  const [newFeature, setNewFeature] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string | boolean) => setF((x) => ({ ...x, [k]: v }));

  // checks the server makes too, shown before saving
  const problems = [
    whole(f.maxProfiles) && whole(f.maxProfiles) < whole(f.profileLimit) ? `The most profiles can't be less than the ${num(whole(f.profileLimit))} included.` : "",
    whole(f.maxMembers) && whole(f.maxMembers) < whole(f.memberLimit) ? `The most team members can't be less than the ${num(whole(f.memberLimit))} included.` : "",
    !f.name.trim() ? "The plan needs a name." : "",
  ].filter(Boolean);
  const priceChanged =
    cents(f.monthly) !== plan.priceMonthly ||
    cents(f.yearly) !== plan.priceYearly ||
    cents(f.addonProfilePrice) !== plan.addonProfilePrice ||
    cents(f.addonMemberPrice) !== plan.addonMemberPrice ||
    whole(f.addonProfileStep) !== plan.addonProfileStep;

  const moveFeature = (i: number, by: -1 | 1) =>
    setFeatures((list) => {
      const next = [...list];
      const [item] = next.splice(i, 1);
      next.splice(i + by, 0, item);
      return next;
    });
  const addFeature = () => {
    const t = newFeature.trim();
    if (!t || features.length >= 12) return;
    setFeatures((list) => [...list, t.slice(0, 80)]);
    setNewFeature("");
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problems.length) {
      toast.error(problems[0]);
      return;
    }
    setBusy(true);
    try {
      await api(`/admin/billing/plans/${plan.id}`, {
        method: "PATCH",
        noWorkspace: true,
        body: {
          name: f.name.trim(),
          description: f.description.trim(),
          ...(free
            ? {}
            : {
                priceMonthly: cents(f.monthly),
                priceYearly: cents(f.yearly),
                addonProfileStep: Math.max(1, whole(f.addonProfileStep)),
                addonProfilePrice: cents(f.addonProfilePrice),
                addonMemberPrice: cents(f.addonMemberPrice),
                maxProfiles: whole(f.maxProfiles),
                maxMembers: whole(f.maxMembers),
                active: f.active,
              }),
          profileLimit: whole(f.profileLimit),
          memberLimit: whole(f.memberLimit),
          syncStorageMb: Math.round((Number(f.storageGb) || 0) * 1024),
          snapshotsKept: whole(f.snapshotsKept),
          apiRpm: whole(f.apiRpm),
          features,
          highlight: f.highlight,
          ...(custom ? {} : { isPublic: f.isPublic }),
          sortOrder: whole(f.sortOrder),
        },
      });
      toast.success(`${f.name.trim()} saved.${f.isPublic && !custom ? " The website updates within 5 minutes." : ""}`);
      onSaved(priceChanged && plan.subscriberCount > 0);
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <form onSubmit={save} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2">
              {plan.name} <Pill tone={statusOf(plan).tone}>{statusOf(plan).label}</Pill>
            </DialogTitle>
            <DialogDescription>
              <span className="font-mono">{plan.id}</span> · {num(plan.subscriberCount)} account{plan.subscriberCount === 1 ? "" : "s"} on it.{" "}
              {editable ? "Prices apply to new invoices; limits apply right away to everyone on it." : "Only a super admin can change plans."}
            </DialogDescription>
          </DialogHeader>

          <div role="tablist" aria-label="Plan settings" className="custom-scrollbar flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-medium transition-colors",
                  tab === t.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          <fieldset disabled={!editable} className="min-h-[300px] space-y-4">
            {tab === "price" &&
              (free ? (
                <p className="text-sm text-muted-foreground">The Free plan is always free.</p>
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="A month ($)">
                      <input type="number" min={0} step="0.01" value={f.monthly} onChange={(e) => set("monthly", e.target.value)} className={field} />
                    </Field>
                    <Field label="A year ($)">
                      <span className="flex gap-2">
                        <input type="number" min={0} step="0.01" value={f.yearly} onChange={(e) => set("yearly", e.target.value)} className={field} />
                        <button
                          type="button"
                          onClick={() => set("yearly", dollars(Math.round((cents(f.monthly) * 12 * (100 - discount)) / 100)))}
                          title={`Twelve months less ${discount}%`}
                          className="btn-secondary h-9 shrink-0 px-3"
                        >
                          −{discount}%
                        </button>
                      </span>
                    </Field>
                  </div>
                  <div className="rounded-md border border-border p-3">
                    <p className="text-sm font-medium text-foreground">Add-ons</p>
                    <p className="text-xs text-muted-foreground">0 = not sold on this plan. A year of add-ons is twelve months less {discount}%.</p>
                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                      <Field label="Profiles per pack">
                        <input type="number" min={1} value={f.addonProfileStep} onChange={(e) => set("addonProfileStep", e.target.value)} className={field} />
                      </Field>
                      <Field label="A pack ($ / month)">
                        <input type="number" min={0} step="0.01" value={f.addonProfilePrice} onChange={(e) => set("addonProfilePrice", e.target.value)} className={field} />
                      </Field>
                      <Field label="A member ($ / month)">
                        <input type="number" min={0} step="0.01" value={f.addonMemberPrice} onChange={(e) => set("addonMemberPrice", e.target.value)} className={field} />
                      </Field>
                    </div>
                  </div>
                  {priceChanged && plan.subscriberCount > 0 && (
                    <p className="rounded-md bg-warning/10 px-3 py-2 text-sm text-foreground">
                      {num(plan.subscriberCount)} account{plan.subscriberCount === 1 ? "" : "s"} on {plan.name} pay the new price when they renew. After saving you can keep
                      their old price.
                    </p>
                  )}
                </>
              ))}

            {tab === "size" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Profiles included">
                  <input type="number" min={0} value={f.profileLimit} onChange={(e) => set("profileLimit", e.target.value)} className={field} />
                </Field>
                <Field label="Team members included" hint="Besides the owner">
                  <input type="number" min={0} value={f.memberLimit} onChange={(e) => set("memberLimit", e.target.value)} className={field} />
                </Field>
                {!free && (
                  <>
                    <Field label="Most profiles with add-ons" hint="0 = no limit; past it: a Custom plan">
                      <input type="number" min={0} value={f.maxProfiles} onChange={(e) => set("maxProfiles", e.target.value)} className={field} />
                    </Field>
                    <Field label="Most team members with add-ons" hint="0 = no limit">
                      <input type="number" min={0} value={f.maxMembers} onChange={(e) => set("maxMembers", e.target.value)} className={field} />
                    </Field>
                  </>
                )}
                <Field label="Cloud storage (GB)">
                  <input type="number" min={0} step="0.1" value={f.storageGb} onChange={(e) => set("storageGb", e.target.value)} className={field} />
                </Field>
                <Field label="Backups kept per profile">
                  <input type="number" min={0} value={f.snapshotsKept} onChange={(e) => set("snapshotsKept", e.target.value)} className={field} />
                </Field>
                <Field label="API requests a minute" hint="0 = no API on this plan">
                  <input type="number" min={0} value={f.apiRpm} onChange={(e) => set("apiRpm", e.target.value)} className={field} />
                </Field>
                {problems.length > 0 && <p className="text-sm text-destructive sm:col-span-2">{problems.join(" ")}</p>}
              </div>
            )}

            {tab === "features" && (
              <div className="space-y-3">
                <p className="text-xs text-muted-foreground">The lines on the pricing page, in this order (up to 12).</p>
                {features.length === 0 ? (
                  <p className="rounded-md border border-dashed border-border p-4 text-center text-sm text-muted-foreground">No feature lines yet.</p>
                ) : (
                  <ul className="divide-y divide-border rounded-md border border-border">
                    {features.map((line, i) => (
                      <li key={`${i}-${line}`} className="flex items-center gap-1 py-1 pl-3 pr-1 text-sm">
                        <input
                          aria-label={`Feature line ${i + 1}`}
                          value={line}
                          maxLength={80}
                          onChange={(e) => setFeatures((list) => list.map((x, j) => (j === i ? e.target.value : x)))}
                          onBlur={() => setFeatures((list) => list.map((x) => x.trim()).filter(Boolean))}
                          className="h-8 min-w-0 flex-1 bg-transparent outline-none"
                        />
                        <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => moveFeature(i, -1)} className="btn-ghost size-8 p-0 disabled:opacity-30">
                          <ArrowUp size={14} />
                        </button>
                        <button
                          type="button"
                          aria-label="Move down"
                          disabled={i === features.length - 1}
                          onClick={() => moveFeature(i, 1)}
                          className="btn-ghost size-8 p-0 disabled:opacity-30"
                        >
                          <ArrowDown size={14} />
                        </button>
                        <button type="button" aria-label="Remove" onClick={() => setFeatures((list) => list.filter((_, j) => j !== i))} className="btn-ghost size-8 p-0 hover:text-destructive">
                          <X size={14} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {features.length < 12 && (
                  <span className="flex gap-2">
                    <input
                      aria-label="New feature line"
                      value={newFeature}
                      maxLength={80}
                      onChange={(e) => setNewFeature(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addFeature();
                        }
                      }}
                      placeholder="e.g. Cloud sync (100 GB)"
                      className={field}
                    />
                    <button type="button" onClick={addFeature} disabled={!newFeature.trim()} className="btn-secondary h-9 shrink-0 disabled:opacity-60">
                      <Plus size={14} /> Add
                    </button>
                  </span>
                )}
              </div>
            )}

            {tab === "display" && (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Name">
                    <input value={f.name} maxLength={40} onChange={(e) => set("name", e.target.value)} className={field} />
                  </Field>
                  <Field label="Description" className="sm:col-span-2">
                    <input value={f.description} maxLength={200} onChange={(e) => set("description", e.target.value)} className={field} />
                  </Field>
                  <Field label="Order" hint="Lower first">
                    <input type="number" min={0} value={f.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} className={field} />
                  </Field>
                </div>
                <div className="space-y-2.5">
                  {(
                    [
                      ["highlight", "Mark as popular", "The highlighted card on the pricing page", false],
                      ["isPublic", "Show on the pricing page", "Off: hidden, kept for the people on it", custom],
                      ["active", "Can be bought", "Off: nobody can buy or renew it; people on it keep it until their paid time ends", free],
                    ] as const
                  ).map(([k, label, hint, locked]) => (
                    <label key={k} className={cn("flex items-start gap-2.5 text-sm text-foreground", locked && "opacity-50")}>
                      <input type="checkbox" disabled={locked} checked={f[k]} onChange={(e) => set(k, e.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" />
                      <span>
                        {label}
                        <span className="block text-xs text-muted-foreground">{hint}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </fieldset>

          <DialogFooter>
            <button type="button" onClick={onClose} className="btn-secondary">
              {editable ? "Cancel" : "Close"}
            </button>
            {editable && (
              <button type="submit" disabled={busy || problems.length > 0} className="btn-primary disabled:opacity-60">
                {busy && <Loader2 size={14} className="animate-spin" />} Save
              </button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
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
  const [editing, setEditing] = useState<Plan | null>(null);
  const [locking, setLocking] = useState<Plan | null>(null);
  const [turningOff, setTurningOff] = useState<Plan | null>(null);
  const [busy, setBusy] = useState(false);

  if (!allowed) return <NoAccess />;
  if (loading && !data) return <Loading />;
  if (error) return <ErrorNote message={error} onRetry={reload} />;
  const plans = data?.plans ?? [];

  const call = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(done);
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const setActive = (p: Plan, active: boolean) =>
    call(() => api(`/admin/billing/plans/${p.id}`, { method: "PATCH", noWorkspace: true, body: { active } }), active ? `${p.name} can be bought again.` : `${p.name} is off.`);
  const duplicate = (p: Plan) => call(() => api(`/admin/billing/plans/${p.id}/duplicate`, { method: "POST", noWorkspace: true }), `Copy of ${p.name} made — hidden and off until you turn it on.`);

  return (
    <div className="space-y-6">
      <PageHeader title="Plans and limits" description={editable ? "Prices apply to new invoices. Limits apply right away to everyone on the plan." : "Only a super admin can change plans."} />
      <LaunchOfferEditor editable={editable} />
      <YearlyDiscountEditor editable={editable} onSaved={() => void reload()} />

      <DataTable
        rows={plans}
        rowKey={(p) => p.id}
        columns={columns}
        empty={{ icon: Layers, title: "No plans" }}
        rowClassName={(p) => (!p.active ? "opacity-60" : undefined)}
        actions={(p) => (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                aria-label={`Actions for ${p.name}`}
                disabled={busy}
                className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <MoreHorizontal size={16} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem onSelect={() => setEditing(p)}>
                <Pencil size={14} /> {editable ? "Edit" : "View"}
              </DropdownMenuItem>
              {editable && (
                <>
                  {!p.ownerId && (
                    <DropdownMenuItem onSelect={() => void duplicate(p)}>
                      <Copy size={14} /> Duplicate
                    </DropdownMenuItem>
                  )}
                  {p.subscriberCount > 0 && p.priceMonthly + p.priceYearly > 0 && (
                    <DropdownMenuItem onSelect={() => setLocking(p)}>
                      <Tag size={14} /> Keep a price for its accounts
                    </DropdownMenuItem>
                  )}
                  {p.id !== "free" && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onSelect={() => (p.active ? (p.subscriberCount > 0 ? setTurningOff(p) : void setActive(p, false)) : void setActive(p, true))}>
                        <Power size={14} /> {p.active ? "Turn off" : "Turn on"}
                      </DropdownMenuItem>
                    </>
                  )}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        minWidth={760}
      />
      <p className="text-xs text-muted-foreground">
        On sale: on the pricing page. Hidden: kept for the accounts on it. Custom: made for one account in Sales. Off: nobody can buy or renew it.
      </p>

      {editing && (
        <PlanDialog
          plan={editing}
          editable={editable}
          onClose={() => setEditing(null)}
          onSaved={(priceChanged) => {
            void reload();
            if (priceChanged) setLocking(editing);
          }}
        />
      )}
      {locking && <LockPlanDialog plan={locking} onClose={() => setLocking(null)} onSaved={() => void reload()} />}
      <ConfirmDialog
        open={!!turningOff}
        onOpenChange={(o) => !o && setTurningOff(null)}
        title={`Turn ${turningOff?.name ?? ""} off?`}
        description={`${num(turningOff?.subscriberCount ?? 0)} account${turningOff?.subscriberCount === 1 ? "" : "s"} on it keep it until their paid time ends, but can't renew it — they choose another plan then.`}
        confirmLabel="Turn off"
        busy={busy}
        onConfirm={() => {
          if (turningOff) void setActive(turningOff, false).then(() => setTurningOff(null));
        }}
      />
    </div>
  );
}
