"use client";

import { useEffect, useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { History, Loader2, RotateCcw } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import api from "@/lib/api";
import { useCan } from "@/store/workspaceStore";
import { tr } from "@/i18n/t";

type Revision = { id: string; changedBy: string; createdAt: string; changed: string[]; name: string };

/** Profile → History: every change to the settings, and going back to an earlier version */
export default function HistoryDialog({
  profile,
  running,
  onClose,
  onRestored,
}: {
  profile: { id: string; name: string } | null;
  running: boolean;
  onClose: () => void;
  onRestored: () => void;
}) {
  const can = useCan();
  const [list, setList] = useState<Revision[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reload for another profile
    setList(null);
    api
      .get<{ revisions: Revision[] }>(`/profiles/${profile.id}/revisions`)
      .then(({ data }) => alive && setList(data.revisions))
      .catch(() => alive && setList([]));
    return () => {
      alive = false;
    };
  }, [profile]);

  if (!profile) return null;

  const restore = async (r: Revision) => {
    setBusy(r.id);
    try {
      await api.post(`/profiles/${profile.id}/revisions/${r.id}/restore`);
      toast.success(tr("Earlier settings restored"));
      onRestored();
      onClose();
    } catch (err) {
      toast.error((err as AxiosError<{ message?: string }>).response?.data?.message || tr("Could not restore."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{tr("History —")} {profile.name || tr("Untitled profile")}</DialogTitle>
          <DialogDescription>
            {tr("Every saved change to this profile’s settings (last 50). Restoring puts those settings back; cookies and browsing data stay as they are.")}
          </DialogDescription>
        </DialogHeader>
        {!list ? (
          <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 size={16} className="animate-spin" /> {tr("Loading…")}
          </p>
        ) : list.length === 0 ? (
          <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <History size={16} /> {tr("No changes yet.")}
          </p>
        ) : (
          <ul className="custom-scrollbar max-h-96 divide-y divide-border overflow-y-auto rounded-md border border-border">
            {list.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="text-foreground">
                    {new Date(r.createdAt).toLocaleString()} · <span className="text-muted-foreground">{r.changedBy}</span>
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {tr("Changed after this:")} {r.changed.length ? r.changed.join(", ") : tr("nothing visible")}
                  </p>
                </div>
                {can.edit && (
                  <button
                    type="button"
                    disabled={!!busy || running}
                    title={running ? tr("Close the profile first") : tr("Go back to the settings before this change")}
                    onClick={() => void restore(r)}
                    className={`${btn.ghost} h-8`}
                  >
                    {busy === r.id ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />} {tr("Restore")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        <DialogFooter>
          <button type="button" onClick={onClose} className={btn.secondary}>
            {tr("Close")}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
