"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, errorMessage } from "@/lib/api";
import type { ApiPlan } from "@/lib/money";

const field = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

/** Staff: put an account on a plan until a date (complimentary / corrections). Free removes the subscription. */
export default function SetPlanDialog({
  userId,
  email,
  onClose,
  onSaved,
}: {
  userId: string;
  email: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [plans, setPlans] = useState<ApiPlan[]>([]);
  const [planId, setPlanId] = useState("team");
  const [interval, setInterval] = useState<"month" | "year">("month");
  const [until, setUntil] = useState(() => new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));
  const [note, setNote] = useState("");
  const [extraProfiles, setExtraProfiles] = useState("0");
  const [extraMembers, setExtraMembers] = useState("0");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ plans: ApiPlan[] }>("/admin/billing/plans", { noWorkspace: true })
      .then((r) => setPlans(r.plans))
      .catch((err) => toast.error(errorMessage(err)));
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/admin/billing/subscriptions/${userId}`, {
        method: "PUT",
        body: {
          planId,
          interval,
          periodEnd: new Date(`${until}T23:59:59Z`).toISOString(),
          note: note.trim(),
          extraProfiles: Math.max(0, Math.floor(Number(extraProfiles) || 0)),
          extraMembers: Math.max(0, Math.floor(Number(extraMembers) || 0)),
        },
        noWorkspace: true,
      });
      toast.success(planId === "free" ? "Moved to Free." : "Plan set.");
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
            <DialogTitle>Set plan</DialogTitle>
            <DialogDescription>{email} — no invoice is created. Use this for free time or to fix a mistake.</DialogDescription>
          </DialogHeader>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">Plan</span>
            <select value={planId} onChange={(e) => setPlanId(e.target.value)} className={field}>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          {planId !== "free" && (
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-foreground">Period</span>
                <select value={interval} onChange={(e) => setInterval(e.target.value as "month" | "year")} className={field}>
                  <option value="month">Monthly</option>
                  <option value="year">Yearly</option>
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-foreground">Until</span>
                <input type="date" value={until} onChange={(e) => setUntil(e.target.value)} required className={field} />
              </label>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-foreground">Extra profiles</span>
                <input type="number" min={0} value={extraProfiles} onChange={(e) => setExtraProfiles(e.target.value)} className={field} />
              </label>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-foreground">Extra team members</span>
                <input type="number" min={0} value={extraMembers} onChange={(e) => setExtraMembers(e.target.value)} className={field} />
              </label>
            </div>
          )}
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">Note (admin log)</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className={field} />
          </label>
          <DialogFooter>
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="btn-primary">
              {busy && <Loader2 size={14} className="animate-spin" />} Save
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
