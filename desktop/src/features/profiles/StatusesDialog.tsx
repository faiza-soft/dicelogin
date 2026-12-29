"use client";

import { useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { Check, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import { TextInput } from "@/features/dashboard/components/newProfile/fields";
import { cn } from "@/lib/utils";
import { GROUP_COLORS, GROUP_DOT, groupDot, type GroupColor } from "@/services/group.service";
import { deleteStatus, saveStatus, type ProfileStatus } from "@/services/status.service";
import { tr } from "@/i18n/t";

type Form = { id: string | null; name: string; color: GroupColor };
const EMPTY: Form = { id: null, name: "", color: "teal" };

/** Profiles → status menu → “Edit statuses”: the workspace's own list */
export default function StatusesDialog({ statuses, onClose, onChanged }: { statuses: ProfileStatus[]; onClose: () => void; onChanged: () => void }) {
  const [form, setForm] = useState<Form>(EMPTY);
  const [removing, setRemoving] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await work();
      toast.success(done);
      setForm(EMPTY);
      setRemoving(null);
      onChanged();
    } catch (err) {
      toast.error((err as AxiosError<{ message?: string }>).response?.data?.message || tr("Could not save."));
    } finally {
      setBusy(false);
    }
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    if (name) void run(() => saveStatus(form.id, { name, color: form.color }), form.id ? tr("Status updated") : tr("Status added"));
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{tr("Statuses")}</DialogTitle>
          <DialogDescription>{tr("A profile has one status at a time. Everyone in the team sees the same list.")}</DialogDescription>
        </DialogHeader>

        <ul className="custom-scrollbar max-h-64 divide-y divide-border overflow-y-auto rounded-md border border-border">
          {!statuses.length && <li className="px-3 py-4 text-center text-sm text-muted-foreground">{tr("No statuses. Add one below.")}</li>}
          {statuses.map((s) => (
            <li key={s.id} className="flex items-center gap-2 px-3 py-1.5 text-sm">
              <span className={cn("size-2 shrink-0 rounded-full", groupDot(s.color))} />
              <span className="min-w-0 flex-1 truncate text-foreground">{s.name}</span>
              {removing === s.id ? (
                <>
                  <span className="text-xs text-muted-foreground">{tr("Delete? Profiles stay.")}</span>
                  <button className="text-xs font-medium text-destructive hover:underline" disabled={busy} onClick={() => void run(() => deleteStatus(s.id), tr("Status deleted"))}>
                    {tr("Delete")}
                  </button>
                  <button aria-label={tr("Keep it")} className="p-1 text-muted-foreground hover:text-foreground" onClick={() => setRemoving(null)}>
                    <X size={13} />
                  </button>
                </>
              ) : (
                <>
                  <button
                    aria-label={tr("Edit {name}", { name: s.name })}
                    className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                    onClick={() => setForm({ id: s.id, name: s.name, color: s.color })}
                  >
                    <Pencil size={13} />
                  </button>
                  <button aria-label={tr("Delete {name}", { name: s.name })} className="rounded-md p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" onClick={() => setRemoving(s.id)}>
                    <Trash2 size={13} />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>

        <form onSubmit={save} className="space-y-3">
          <TextInput
            aria-label={form.id ? tr("New name") : tr("Name of the new status")}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder={tr("e.g. Needs a new proxy")}
            maxLength={30}
          />
          <div className="flex items-center justify-between gap-2">
            <div role="radiogroup" aria-label={tr("Status colour")} className="flex flex-wrap gap-1.5">
              {GROUP_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={form.color === c}
                  aria-label={c}
                  onClick={() => setForm({ ...form, color: c })}
                  className={cn(
                    "flex size-5 items-center justify-center rounded-full",
                    GROUP_DOT[c],
                    form.color === c && "ring-2 ring-foreground/50 ring-offset-2 ring-offset-card",
                  )}
                >
                  {form.color === c && <Check size={11} className="text-white" />}
                </button>
              ))}
            </div>
            <div className="flex shrink-0 gap-1">
              {form.id && (
                <button type="button" className={btn.ghost} onClick={() => setForm(EMPTY)}>
                  {tr("Cancel")}
                </button>
              )}
              <button type="submit" className={btn.primary} disabled={busy || !form.name.trim()}>
                {busy ? <Loader2 size={14} className="animate-spin" /> : form.id ? <Check size={14} /> : <Plus size={14} />} {form.id ? tr("Save") : tr("Add")}
              </button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
