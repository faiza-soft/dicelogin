"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, errorMessage } from "@/lib/api";
import { formatMoney, type ApiPlan } from "@/lib/money";

// Staff dialogs for selling by hand: an invoice, a kept price, a Custom plan, a kept price for a whole plan.

const field = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";
const area = "w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus:border-foreground/40";

/** "12.50" → 1250; empty or not a number → null */
const toCents = (v: string) => {
  const n = Number(v);
  return v.trim() === "" || !Number.isFinite(n) ? null : Math.round(n * 100);
};
const toDollars = (cents: number | null | undefined) => (cents === null || cents === undefined ? "" : (cents / 100).toFixed(2).replace(/\.00$/, ""));
/** a date input's value as the end of that day (UTC) */
const endOfDay = (d: string) => (d ? new Date(`${d}T23:59:59Z`).toISOString() : null);
const inDays = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const int = (v: string) => Math.max(0, Math.floor(Number(v) || 0));

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-foreground">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

/** Saving: the button spins, errors become a toast */
function useSave(onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(done);
      onDone();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

function Footer({ busy, label, onClose, disabled, extra }: { busy: boolean; label: string; onClose: () => void; disabled?: boolean; extra?: React.ReactNode }) {
  return (
    <DialogFooter className="gap-2">
      {extra}
      <button type="button" onClick={onClose} className="btn-secondary">
        Cancel
      </button>
      <button type="submit" disabled={busy || disabled} className="btn-primary disabled:opacity-60">
        {busy && <Loader2 size={14} className="animate-spin" />} {label}
      </button>
    </DialogFooter>
  );
}

type AdminPlan = ApiPlan & { active: boolean; isPublic: boolean; ownerId: string | null };
/** on sale first, then this account's Custom plans, then old plans kept for the people on them */
const planRank = (p: AdminPlan) => (p.ownerId ? 1 : p.isPublic ? 0 : 2);

// ─── An invoice made by hand ────────────────────────────────

export function StaffInvoiceDialog({ userId, email, onClose, onSaved }: { userId: string; email: string; onClose: () => void; onSaved: () => void }) {
  const [plans, setPlans] = useState<AdminPlan[]>([]);
  const [planId, setPlanId] = useState("");
  const [interval, setInterval] = useState<"month" | "year">("month");
  const [extraProfiles, setExtraProfiles] = useState("0");
  const [extraMembers, setExtraMembers] = useState("0");
  const [ownPrice, setOwnPrice] = useState("");
  const [description, setDescription] = useState("");
  const [note, setNote] = useState("");
  const [dueAt, setDueAt] = useState(inDays(7));
  const { busy, run } = useSave(() => {
    onSaved();
    onClose();
  });

  useEffect(() => {
    api<{ plans: AdminPlan[] }>("/admin/billing/plans", { noWorkspace: true })
      .then((r) => {
        // paid plans that are on: those on sale, old ones and this account's own Custom plans
        const usable = r.plans
          .filter((p) => p.active && p.priceMonthly + p.priceYearly > 0 && (!p.ownerId || p.ownerId === userId))
          .sort((a, b) => planRank(a) - planRank(b));
        setPlans(usable);
        setPlanId((id) => id || usable[0]?.id || "");
      })
      .catch((err) => toast.error(errorMessage(err)));
  }, [userId]);

  const plan = plans.find((p) => p.id === planId);
  const addons = !!plan && (plan.addonProfilePrice > 0 || plan.addonMemberPrice > 0);

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(
              () =>
                api("/admin/billing/invoices", {
                  method: "POST",
                  noWorkspace: true,
                  body: {
                    userId,
                    planId,
                    interval,
                    extraProfiles: addons ? int(extraProfiles) : 0,
                    extraMembers: addons ? int(extraMembers) : 0,
                    amount: toCents(ownPrice),
                    description: description.trim(),
                    note: note.trim(),
                    dueAt: endOfDay(dueAt),
                  },
                }),
              "Invoice made — the customer gets an email.",
            );
          }}
          className="space-y-4"
        >
          <DialogHeader>
            <DialogTitle>Create invoice</DialogTitle>
            <DialogDescription>{email} — an open invoice they had is cancelled. Once paid, the plan starts like one they bought.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Plan">
              <select value={planId} onChange={(e) => setPlanId(e.target.value)} className={field}>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.ownerId ? " (Custom)" : !p.isPublic ? " (old)" : ""}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Period">
              <select value={interval} onChange={(e) => setInterval(e.target.value as "month" | "year")} className={field}>
                <option value="month">1 month{plan ? ` · ${formatMoney(plan.priceMonthly)}` : ""}</option>
                <option value="year">1 year{plan ? ` · ${formatMoney(plan.priceYearly)}` : ""}</option>
              </select>
            </Field>
            {addons && (
              <>
                <Field label="Extra profiles" hint={plan ? `In packs of ${plan.addonProfileStep}` : undefined}>
                  <input type="number" min={0} step={plan?.addonProfileStep || 1} value={extraProfiles} onChange={(e) => setExtraProfiles(e.target.value)} className={field} />
                </Field>
                <Field label="Extra team members">
                  <input type="number" min={0} value={extraMembers} onChange={(e) => setExtraMembers(e.target.value)} className={field} />
                </Field>
              </>
            )}
            <Field label="Price of its own ($, optional)" hint="Empty: the plan's price with its add-ons">
              <input type="number" min={0.01} step="0.01" value={ownPrice} onChange={(e) => setOwnPrice(e.target.value)} placeholder="Plan price" className={field} />
            </Field>
            <Field label="Pay by">
              <input type="date" value={dueAt} min={inDays(1)} onChange={(e) => setDueAt(e.target.value)} className={field} />
            </Field>
          </div>
          <Field label="What it's for (optional)" hint="Shown on the invoice; empty: the plan and its size">
            <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} className={field} />
          </Field>
          <Field label="Note to the customer (optional)">
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className={field} />
          </Field>
          <Footer busy={busy} label="Create and email" onClose={onClose} disabled={!planId} />
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── A kept price for one account ───────────────────────────

export type LockedSubscription = {
  id: string;
  interval: string;
  priceMonthlyLock: number | null;
  priceYearlyLock: number | null;
  priceLockUntil: string | null;
  priceLockReason: string;
  plan: { name: string; priceMonthly: number; priceYearly: number };
};

export const hasPriceLock = (s: LockedSubscription) =>
  (s.priceMonthlyLock !== null || s.priceYearlyLock !== null) && (!s.priceLockUntil || new Date(s.priceLockUntil).getTime() > Date.now());

export function PriceLockDialog({ sub, email, onClose, onSaved }: { sub: LockedSubscription; email: string; onClose: () => void; onSaved: () => void }) {
  const had = hasPriceLock(sub);
  const [monthly, setMonthly] = useState(toDollars(sub.priceMonthlyLock));
  const [yearly, setYearly] = useState(toDollars(sub.priceYearlyLock));
  const [until, setUntil] = useState(sub.priceLockUntil?.slice(0, 10) ?? "");
  const [reason, setReason] = useState(sub.priceLockReason);
  const { busy, run } = useSave(() => {
    onSaved();
    onClose();
  });
  const path = `/admin/billing/subscriptions/${sub.id}/price-lock`;

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(
              () =>
                api(path, {
                  method: "PUT",
                  noWorkspace: true,
                  body: { monthly: toCents(monthly), yearly: toCents(yearly), until: endOfDay(until), reason: reason.trim() },
                }),
              "Price kept.",
            );
          }}
          className="space-y-4"
        >
          <DialogHeader>
            <DialogTitle>Keep a price</DialogTitle>
            <DialogDescription>
              {email} pays this when they renew {sub.plan.name} (now {formatMoney(sub.plan.priceMonthly)} a month, {formatMoney(sub.plan.priceYearly)} a year). Add-ons cost
              what they cost. Moving to another plan drops it.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <Field label="A month ($)">
              <input type="number" min={0.01} step="0.01" value={monthly} onChange={(e) => setMonthly(e.target.value)} placeholder="Plan price" className={field} />
            </Field>
            <Field label="A year ($)">
              <input type="number" min={0.01} step="0.01" value={yearly} onChange={(e) => setYearly(e.target.value)} placeholder="Plan price" className={field} />
            </Field>
          </div>
          <Field label="Until (optional)" hint="Empty: for as long as they stay on this plan">
            <input type="date" value={until} min={inDays(1)} onChange={(e) => setUntil(e.target.value)} className={field} />
          </Field>
          <Field label="Why (staff only)">
            <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="e.g. Business before the price change" className={field} />
          </Field>
          <Footer
            busy={busy}
            label="Keep this price"
            onClose={onClose}
            disabled={toCents(monthly) === null && toCents(yearly) === null}
            extra={
              had && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void run(() => api(path, { method: "DELETE", noWorkspace: true }), "They pay the plan's price again.")}
                  className="btn-ghost mr-auto text-destructive"
                >
                  Remove
                </button>
              )
            }
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── A Custom plan for one account ──────────────────────────

export type LeadPrefill = { id: string; company: string; name: string; profiles: number; members: number };

export function CustomPlanDialog({
  userId,
  email,
  lead,
  onClose,
  onSaved,
}: {
  userId: string;
  email: string;
  lead?: LeadPrefill | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [yearlyDiscount, setYearlyDiscount] = useState(30);
  useEffect(() => {
    api<{ percent: number }>("/admin/billing/yearly-discount", { noWorkspace: true })
      .then((r) => setYearlyDiscount(r.percent))
      .catch(() => undefined);
  }, []);
  const [name, setName] = useState(lead?.company || lead?.name || "Custom");
  const [profiles, setProfiles] = useState(String(lead?.profiles || 5000));
  const [members, setMembers] = useState(String(lead?.members || 30));
  const [storageGb, setStorageGb] = useState("500");
  const [backups, setBackups] = useState("30");
  const [apiRpm, setApiRpm] = useState("600");
  const [monthly, setMonthly] = useState("");
  const [yearly, setYearly] = useState("");
  const [yearlyTouched, setYearlyTouched] = useState(false);
  const [features, setFeatures] = useState("");
  const [sendInvoice, setSendInvoice] = useState(true);
  const [interval, setInterval] = useState<"month" | "year">("year");
  const [dueAt, setDueAt] = useState(inDays(14));
  const [note, setNote] = useState("");
  const { busy, run } = useSave(() => {
    onSaved();
    onClose();
  });

  // the yearly price follows the monthly one (twelve months less the yearly discount) until it's typed in
  const changeMonthly = (v: string) => {
    setMonthly(v);
    const c = toCents(v);
    if (!yearlyTouched) setYearly(c ? toDollars(Math.round((c * 12 * (100 - yearlyDiscount)) / 100)) : "");
  };
  const noPrice = !toCents(monthly) && !toCents(yearly);
  const noInvoicePrice = sendInvoice && !toCents(interval === "year" ? yearly : monthly);

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(
              () =>
                api("/admin/billing/custom-plans", {
                  method: "POST",
                  noWorkspace: true,
                  body: {
                    userId,
                    name: name.trim(),
                    profileLimit: Math.max(1, int(profiles)),
                    memberLimit: int(members),
                    syncStorageMb: Math.round(Number(storageGb || 0) * 1024),
                    snapshotsKept: int(backups),
                    apiRpm: int(apiRpm),
                    priceMonthly: toCents(monthly) ?? 0,
                    priceYearly: toCents(yearly) ?? 0,
                    features: features
                      .split("\n")
                      .map((f) => f.trim())
                      .filter(Boolean)
                      .slice(0, 12),
                    invoice: sendInvoice ? { interval, note: note.trim(), dueAt: endOfDay(dueAt) } : null,
                    leadId: lead?.id ?? null,
                  },
                }),
              sendInvoice ? "Custom plan made and the invoice emailed." : "Custom plan made — they can choose it on their billing page.",
            );
          }}
          className="space-y-4"
        >
          <DialogHeader>
            <DialogTitle>Make a Custom plan</DialogTitle>
            <DialogDescription>For {email} only: never on sale, no add-ons (a bigger size is a new Custom plan). It shows on their billing page.</DialogDescription>
          </DialogHeader>
          <Field label="Plan name">
            <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={40} className={field} />
          </Field>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field label="Profiles">
              <input type="number" min={1} value={profiles} onChange={(e) => setProfiles(e.target.value)} required className={field} />
            </Field>
            <Field label="Team members" hint="Besides the owner">
              <input type="number" min={0} value={members} onChange={(e) => setMembers(e.target.value)} className={field} />
            </Field>
            <Field label="Cloud storage (GB)">
              <input type="number" min={0} value={storageGb} onChange={(e) => setStorageGb(e.target.value)} className={field} />
            </Field>
            <Field label="Backups kept">
              <input type="number" min={0} value={backups} onChange={(e) => setBackups(e.target.value)} className={field} />
            </Field>
            <Field label="API requests a minute" hint="0 = no API">
              <input type="number" min={0} value={apiRpm} onChange={(e) => setApiRpm(e.target.value)} className={field} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="A month ($)">
              <input type="number" min={0} step="0.01" value={monthly} onChange={(e) => changeMonthly(e.target.value)} className={field} />
            </Field>
            <Field label="A year ($)" hint={yearlyTouched ? undefined : `Twelve months less ${yearlyDiscount}%`}>
              <input
                type="number"
                min={0}
                step="0.01"
                value={yearly}
                onChange={(e) => {
                  setYearly(e.target.value);
                  setYearlyTouched(true);
                }}
                className={field}
              />
            </Field>
          </div>
          <Field label="Feature lines (optional, one per line)">
            <textarea value={features} onChange={(e) => setFeatures(e.target.value)} rows={3} className={area} />
          </Field>
          <label className="flex items-start gap-2.5 text-sm text-foreground">
            <input type="checkbox" checked={sendInvoice} onChange={(e) => setSendInvoice(e.target.checked)} className="mt-0.5 accent-primary" />
            <span>
              Send the invoice now
              <span className="block text-xs text-muted-foreground">Otherwise they choose it on their billing page.</span>
            </span>
          </label>
          {sendInvoice && (
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Period">
                <select value={interval} onChange={(e) => setInterval(e.target.value as "month" | "year")} className={field}>
                  <option value="year">1 year</option>
                  <option value="month">1 month</option>
                </select>
              </Field>
              <Field label="Pay by">
                <input type="date" value={dueAt} min={inDays(1)} onChange={(e) => setDueAt(e.target.value)} className={field} />
              </Field>
              <Field label="Note (optional)">
                <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className={field} />
              </Field>
            </div>
          )}
          {noInvoicePrice && !noPrice && <p className="text-xs text-warning">Set the {interval === "year" ? "yearly" : "monthly"} price to invoice it.</p>}
          <Footer busy={busy} label={sendInvoice ? "Make it and email the invoice" : "Make the plan"} onClose={onClose} disabled={noPrice || noInvoicePrice || !name.trim()} />
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── A kept price for everyone on a plan ────────────────────

export function LockPlanDialog({
  plan,
  onClose,
  onSaved,
}: {
  plan: { id: string; name: string; priceMonthly: number; priceYearly: number; subscriberCount: number };
  onClose: () => void;
  onSaved: () => void;
}) {
  const [monthly, setMonthly] = useState(toDollars(plan.priceMonthly));
  const [yearly, setYearly] = useState(toDollars(plan.priceYearly));
  const [until, setUntil] = useState("");
  const [reason, setReason] = useState("");
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api<{ count: number }>(`/admin/billing/plans/${plan.id}/lock-current-subscribers`, {
        method: "POST",
        noWorkspace: true,
        body: { monthly: toCents(monthly), yearly: toCents(yearly), until: endOfDay(until), reason: reason.trim(), replace },
      });
      toast.success(`Price kept for ${res.count.toLocaleString()} account${res.count === 1 ? "" : "s"}.`);
      onSaved();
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
        <form onSubmit={save} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Keep a price for everyone on {plan.name}</DialogTitle>
            <DialogDescription>
              The {plan.subscriberCount.toLocaleString()} account{plan.subscriberCount === 1 ? "" : "s"} on it now pay this when they renew — for example the price they had before
              you raised it. People who join later pay the plan&apos;s price.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <Field label="A month ($)">
              <input type="number" min={0.01} step="0.01" value={monthly} onChange={(e) => setMonthly(e.target.value)} className={field} />
            </Field>
            <Field label="A year ($)">
              <input type="number" min={0.01} step="0.01" value={yearly} onChange={(e) => setYearly(e.target.value)} className={field} />
            </Field>
          </div>
          <Field label="Until (optional)" hint="Empty: for as long as they stay on this plan">
            <input type="date" value={until} min={inDays(1)} onChange={(e) => setUntil(e.target.value)} className={field} />
          </Field>
          <Field label="Why (staff only)">
            <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="e.g. Price before the change" className={field} />
          </Field>
          <label className="flex items-start gap-2.5 text-sm text-foreground">
            <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} className="mt-0.5 accent-primary" />
            <span>
              Also replace prices kept already
              <span className="block text-xs text-muted-foreground">Off: accounts with a kept price keep theirs.</span>
            </span>
          </label>
          <Footer busy={busy} label="Keep the price" onClose={onClose} disabled={toCents(monthly) === null && toCents(yearly) === null} />
        </form>
      </DialogContent>
    </Dialog>
  );
}
