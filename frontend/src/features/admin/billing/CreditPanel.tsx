"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Loader2 } from "lucide-react";
import { Loading, Panel, formatDateTime } from "@/components/common/Panel";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, errorMessage } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import { useApiData } from "@/lib/useApiData";

type Entry = { id: string; amount: number; kind: string; note: string; availableAt: string; createdAt: string };
type Credit = { balance: { available: number; waiting: number }; history: Entry[] };

export const CREDIT_KIND: Record<string, string> = {
  referral: "Referral reward",
  spent: "Used on an invoice",
  returned: "Given back (refund)",
  reversed: "Taken back (refund)",
  manual: "Changed by staff",
};

const field = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

/** Admin → a user's page: their account credit, and adding or taking it away by hand */
export default function CreditPanel({ userId, email, canAdjust }: { userId: string; email: string; canAdjust: boolean }) {
  const { data, error, reload } = useApiData<Credit>(`/admin/billing/users/${userId}/credit`);
  const [adjusting, setAdjusting] = useState(false);
  const [now] = useState(() => Date.now());

  return (
    <Panel
      title="Account credit"
      description={data ? `${formatMoney(data.balance.available)} ready to use${data.balance.waiting ? ` · ${formatMoney(data.balance.waiting)} waiting` : ""}` : "Comes off the next invoice by itself"}
      bodyClassName="p-0"
      actions={
        canAdjust ? (
          <button onClick={() => setAdjusting(true)} className="text-xs font-medium text-primary hover:underline tap">
            Change credit
          </button>
        ) : undefined
      }
    >
      {!data ? (
        error ? <p className="p-5 text-sm text-destructive">{error}</p> : <Loading className="py-8" />
      ) : data.history.length === 0 ? (
        <p className="p-5 text-sm text-muted-foreground">No credit yet.</p>
      ) : (
        <ul className="max-h-80 divide-y divide-border overflow-auto custom-scrollbar">
          {data.history.map((h) => (
            <li key={h.id} className="flex items-start justify-between gap-3 px-5 py-2.5 text-sm">
              <span className="min-w-0">
                <span className="block text-foreground">{CREDIT_KIND[h.kind] ?? h.kind}</span>
                <span className="block break-words text-xs text-muted-foreground">
                  {h.note ? `${h.note} · ` : ""}
                  {formatDateTime(h.createdAt)}
                  {h.amount > 0 && new Date(h.availableAt).getTime() > now ? ` · usable ${formatDateTime(h.availableAt)}` : ""}
                </span>
              </span>
              <span className={`shrink-0 font-medium tabular-nums ${h.amount < 0 ? "text-destructive" : "text-success"}`}>
                {h.amount > 0 ? "+" : "−"}
                {formatMoney(Math.abs(h.amount))}
              </span>
            </li>
          ))}
        </ul>
      )}
      {adjusting && data && (
        <AdjustCreditDialog
          userId={userId}
          email={email}
          available={data.balance.available}
          onClose={() => setAdjusting(false)}
          onSaved={() => void reload()}
        />
      )}
    </Panel>
  );
}

function AdjustCreditDialog({
  userId,
  email,
  available,
  onClose,
  onSaved,
}: {
  userId: string;
  email: string;
  available: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [direction, setDirection] = useState<"add" | "take">("add");
  const [dollars, setDollars] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const cents = Math.round(Number(dollars) * 100);
  const valid = Number.isFinite(cents) && cents > 0 && note.trim().length >= 3 && (direction === "add" || cents <= available);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    try {
      await api(`/admin/billing/users/${userId}/credit`, {
        method: "POST",
        noWorkspace: true,
        body: { amount: direction === "add" ? cents : -cents, note: note.trim() },
      });
      toast.success("Credit changed.");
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
            <DialogTitle>Change credit</DialogTitle>
            <DialogDescription>
              {email} has {formatMoney(available)} ready to use. Credit comes off their next invoice; it is never paid out.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2">
            {(["add", "take"] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDirection(d)}
                className={`h-9 rounded-md border text-sm font-medium ${direction === d ? "border-primary bg-primary/10 text-primary" : "border-border text-foreground"}`}
              >
                {d === "add" ? "Add credit" : "Take credit away"}
              </button>
            ))}
          </div>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">Amount in dollars</span>
            <input value={dollars} onChange={(e) => setDollars(e.target.value)} inputMode="decimal" placeholder="5.00" className={field} />
            {direction === "take" && cents > available && <span className="block text-xs text-destructive">More than they have ready to use.</span>}
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">Why (they see this)</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Sorry for the outage" className={field} />
          </label>
          <DialogFooter>
            <button type="button" onClick={onClose} disabled={busy} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={!valid || busy} className="btn-primary">
              {busy && <Loader2 size={14} className="animate-spin" />}
              {direction === "add" ? "Add" : "Take away"} {cents > 0 ? formatMoney(cents) : ""}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
