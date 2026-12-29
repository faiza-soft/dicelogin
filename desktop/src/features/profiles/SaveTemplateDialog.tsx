"use client";

import { useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import { templateFromProfile, templateFromSettings } from "@/services/template.service";
import type { ProfileSettings } from "@/store/createNewProfileStore";
import { tr } from "@/i18n/t";

/** Save a profile's (or the form's) settings as a template */
export default function SaveTemplateDialog({
  source,
  onClose,
}: {
  /** null = closed */
  source: { profileId: string; name: string } | { settings: ProfileSettings; name: string } | null;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!source || !name.trim()) return;
    setBusy(true);
    try {
      if ("profileId" in source) await templateFromProfile(name.trim(), source.profileId);
      else await templateFromSettings(name.trim(), source.settings);
      toast.success(tr("Template “{trim}” saved", { trim: name.trim() }));
      setName("");
      onClose();
    } catch (err) {
      toast.error((err as AxiosError<{ message?: string }>).response?.data?.message || tr("Could not save the template."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!source} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{tr("Save as template")}</DialogTitle>
            <DialogDescription>
              {tr("New profiles can start from it. Cookies, account passwords and typed-in proxies are not saved — only a proxy from your Proxies list is kept.")}
            </DialogDescription>
          </DialogHeader>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            placeholder={source ? tr("e.g. {name}", { name: source.name || tr("US shop") }) : ""}
            className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40"
          />
          <DialogFooter>
            <button type="button" onClick={onClose} className={btn.secondary}>
              {tr("Cancel")}
            </button>
            <button type="submit" disabled={busy || !name.trim()} className={btn.primary}>
              {busy && <Loader2 size={14} className="animate-spin" />} {tr("Save template")}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
