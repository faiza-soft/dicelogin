"use client";

import { useCallback, useEffect, useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { CloudUpload, History, Loader2, RotateCcw, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import api from "@/lib/api";
import { backupNow, forgetLocalCopy, isSyncAvailable } from "@/lib/cloudSync";
import { useCan } from "@/store/workspaceStore";
import { tr } from "@/i18n/t";

type Snapshot = {
  id: string;
  createdBy: string;
  deviceName: string;
  engine: string;
  sizeBytes: number;
  kind: "auto" | "manual" | "restore";
  note: string;
  createdAt: string;
};
type Usage = { usedBytes: number; limitBytes: number; snapshotsKept: number };

const size = (b: number) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const KIND = { auto: tr("Saved on close"), manual: tr("Backup"), restore: tr("Restored") } as const;
const errMsg = (err: unknown, fallback: string) => (err as AxiosError<{ message?: string }>).response?.data?.message || (err as Error).message || fallback;

/** Profile → Cloud backups: what's in the cloud, back up now, go back to an older copy */
export default function BackupsDialog({
  profile,
  running,
  onClose,
}: {
  profile: { id: string; name: string; browserType: string } | null;
  running: boolean;
  onClose: () => void;
}) {
  const can = useCan();
  const [list, setList] = useState<Snapshot[] | null>(null);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!profile) return;
    try {
      const [s, u] = await Promise.all([
        api.get<{ snapshots: Snapshot[] }>(`/sync/profiles/${profile.id}/snapshots`),
        api.get<Usage>("/sync/usage"),
      ]);
      setList(s.data.snapshots);
      setUsage(u.data);
    } catch (err) {
      toast.error(errMsg(err, tr("Could not load the backups.")));
      setList([]);
    }
  }, [profile]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reload when another profile opens the dialog
    setList(null);
    void load();
  }, [load]);

  if (!profile) return null;

  const act = async (key: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(key);
    try {
      await fn();
      toast.success(done);
      await load();
    } catch (err) {
      toast.error(errMsg(err, tr("That didn't work.")));
    } finally {
      setBusy(null);
    }
  };

  const noPlan = usage && usage.limitBytes === 0;

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{tr("Cloud backups —")} {profile.name || tr("Untitled profile")}</DialogTitle>
          <DialogDescription>
            {tr("Sign-ins and site data are saved to the cloud (encrypted on this computer) every time the profile closes, so it opens signed in on any of your team’s computers.")}
          </DialogDescription>
        </DialogHeader>

        {!isSyncAvailable() ? (
          <p className="text-sm text-muted-foreground">{tr("Cloud backups work in the DiceLogin desktop app.")}</p>
        ) : noPlan ? (
          <p className="rounded-md bg-warning/10 px-3 py-2 text-sm text-foreground">{tr("Your plan doesn’t include cloud sync. Upgrade in your account to use it.")}</p>
        ) : !list ? (
          <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 size={16} className="animate-spin" /> {tr("Loading…")}
          </p>
        ) : list.length === 0 ? (
          <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <History size={16} /> {tr("No backups yet — one is made the next time this profile closes.")}
          </p>
        ) : (
          <ul className="custom-scrollbar max-h-80 divide-y divide-border overflow-y-auto rounded-md border border-border">
            {list.map((s, i) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="text-foreground">
                    {new Date(s.createdAt).toLocaleString()}
                    {i === 0 && <span className="ml-2 rounded-sm bg-success/10 px-1.5 py-0.5 text-[11px] font-medium text-success">{tr("Current")}</span>}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {KIND[s.kind]} · {s.deviceName || tr("unknown computer")}
                    {s.createdBy ? ` · ${s.createdBy}` : ""} · {size(s.sizeBytes)}
                  </p>
                </div>
                {i > 0 && can.edit && (
                  <button
                    type="button"
                    disabled={!!busy || running}
                    title={running ? tr("Close the profile first") : tr("Use this copy next time the profile opens")}
                    onClick={() =>
                      act(
                        `r${s.id}`,
                        async () => {
                          await api.post(`/sync/profiles/${profile.id}/snapshots/${s.id}/restore`);
                          await forgetLocalCopy(profile.id, profile.browserType);
                        },
                        tr("Restored — the profile opens with this copy next time"),
                      )
                    }
                    className={`${btn.ghost} h-8`}
                  >
                    {busy === `r${s.id}` ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />} {tr("Restore")}
                  </button>
                )}
                {can.manage && (
                  <button
                    type="button"
                    aria-label={tr("Delete backup")}
                    disabled={!!busy}
                    onClick={() => act(`d${s.id}`, () => api.delete(`/sync/profiles/${profile.id}/snapshots/${s.id}`), tr("Backup deleted"))}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        <DialogFooter className="items-center sm:justify-between">
          <span className="text-xs text-muted-foreground">
            {usage && usage.limitBytes > 0 && tr("Team cloud storage: {size} of {size2} · last {snapshotsKept} saves kept", { size: size(usage.usedBytes), size2: size(usage.limitBytes), snapshotsKept: usage.snapshotsKept })}
          </span>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className={btn.secondary}>
              {tr("Close")}
            </button>
            {can.edit && isSyncAvailable() && !noPlan && (
              <button
                type="button"
                disabled={!!busy || running}
                title={running ? tr("Close the profile first") : ""}
                onClick={() => act("now", () => backupNow(profile.id, profile.browserType), tr("Backup saved"))}
                className={btn.primary}
              >
                {busy === "now" ? <Loader2 size={14} className="animate-spin" /> : <CloudUpload size={14} />} {tr("Back up now")}
              </button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
