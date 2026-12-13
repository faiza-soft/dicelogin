"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Loader2 } from "lucide-react";
import { Panel, formatDateTime } from "@/components/common/Panel";
import { api, errorMessage } from "@/lib/api";
import { useApiData } from "@/lib/useApiData";

type Stored = {
  cloud: boolean;
  counts: { qrCodes: number; screenshots: number; websitePictures: number };
  job: { running: boolean; moved: number; failed: number; lastError: string; startedAt: string | null; finishedAt: string | null; startedBy: string };
};

/** Pictures uploaded before Cloudinary was set up, still kept in the database, and the button that moves them */
export default function StoredImagesPanel({ isSuper }: { isSuper: boolean }) {
  const { data, reload } = useApiData<Stored>("/admin/system/stored-images");
  const [busy, setBusy] = useState(false);
  const running = !!data?.job.running;

  // while moving, the numbers change: look again every few seconds
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => void reload(), 3000);
    return () => clearInterval(t);
  }, [running, reload]);

  if (!data) return null;
  const { counts, job } = data;
  const total = counts.qrCodes + counts.screenshots + counts.websitePictures;

  const move = async () => {
    setBusy(true);
    try {
      await api("/admin/system/stored-images/move", { method: "POST", noWorkspace: true });
      toast.success("Moving the pictures to Cloudinary.");
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel
      title="Pictures in the database"
      description={
        data.cloud
          ? "New uploads go to Cloudinary. Pictures uploaded before it was set up are still in the database; move them to keep the database small."
          : "Cloudinary isn't set up on this server, so uploaded pictures are kept in the database."
      }
    >
      <ul className="grid gap-2 text-sm sm:grid-cols-3">
        {(
          [
            ["Payment QR codes", counts.qrCodes],
            ["Payment screenshots", counts.screenshots],
            ["Website pictures", counts.websitePictures],
          ] as const
        ).map(([label, n]) => (
          <li key={label} className="rounded-md bg-muted/60 px-3 py-2">
            <span className="block text-xs text-muted-foreground">{label}</span>
            <span className="font-semibold tabular-nums text-foreground">{n.toLocaleString()}</span>
          </li>
        ))}
      </ul>

      {job.startedAt && (
        <p className="mt-3 text-sm text-muted-foreground">
          {job.running ? "Moving now" : `Last move ${job.finishedAt ? formatDateTime(job.finishedAt) : ""}`} by {job.startedBy}: {job.moved.toLocaleString()} moved
          {job.failed ? `, ${job.failed.toLocaleString()} failed (${job.lastError || "unknown error"}) — they stay in the database; try again later` : ""}.
        </p>
      )}

      {data.cloud &&
        total > 0 &&
        (isSuper ? (
          <button onClick={() => void move()} disabled={busy || running} className="btn-secondary mt-3 disabled:opacity-60">
            {(busy || running) && <Loader2 size={14} className="animate-spin" />} {running ? "Moving…" : `Move ${total.toLocaleString()} to Cloudinary`}
          </button>
        ) : (
          <p className="mt-2 text-xs text-muted-foreground">Only a super admin can move them.</p>
        ))}
      {data.cloud && total === 0 && <p className="mt-3 text-sm text-success">Everything is on Cloudinary.</p>}
    </Panel>
  );
}
