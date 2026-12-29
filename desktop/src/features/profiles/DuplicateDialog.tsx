"use client";

import { useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import { cloneProfile } from "@/services/template.service";
import { tr } from "@/i18n/t";

const fieldCls = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

/** Profile → Duplicate: same settings, new profile(s) */
export default function DuplicateDialog({
  profile,
  onClose,
  onDone,
}: {
  profile: { id: string; name: string } | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [count, setCount] = useState(1);
  const [withCookies, setWithCookies] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setBusy(true);
    try {
      const created = await cloneProfile(profile.id, { count, withCookies });
      toast.success(created.length === 1 ? tr("Created “{name}”", { name: created[0].name }) : tr("Created {count} copies", { count: created.length }));
      onDone();
      onClose();
    } catch (err) {
      toast.error((err as AxiosError<{ message?: string }>).response?.data?.message || tr("Could not duplicate the profile."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!profile} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{tr("Duplicate “{name}”", { name: profile?.name || tr("Untitled profile") })}</DialogTitle>
            <DialogDescription>
              {tr("Copies the settings: browser, user-agent, proxy, accounts, start pages, time zone and the rest. Browsing data (history, saved sites) is not copied.")}
            </DialogDescription>
          </DialogHeader>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">{tr("How many copies")}</span>
            <input
              type="number"
              min={1}
              max={50}
              value={count}
              onChange={(e) => setCount(Math.min(50, Math.max(1, Number(e.target.value) || 1)))}
              className={`${fieldCls} w-28`}
            />
          </label>
          <label className="flex items-start gap-2.5 text-sm text-foreground">
            <input type="checkbox" checked={withCookies} onChange={(e) => setWithCookies(e.target.checked)} className="mt-0.5 accent-primary" />
            <span>
              {tr("Also copy the imported cookies")}
              <span className="block text-xs text-muted-foreground">
                {tr("Two profiles signed in to the same account can look linked. Leave this off unless you need it.")}
              </span>
            </span>
          </label>
          <DialogFooter>
            <button type="button" onClick={onClose} className={btn.secondary}>
              {tr("Cancel")}
            </button>
            <button type="submit" disabled={busy} className={btn.primary}>
              {busy && <Loader2 size={14} className="animate-spin" />} {tr("Duplicate")}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
