"use client";

import { useRef, useState } from "react";
import toast from "react-hot-toast";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ErrorNote, Loading } from "@/components/common/Panel";
import { api, errorMessage } from "@/lib/api";
import { useApiData } from "@/lib/useApiData";
import { mediaUrl } from "./types";

type Media = { id: string; name: string; type: string; size: number; createdBy: string; createdAt: string };

const MAX = 3 * 1024 * 1024;

const readAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("Could not read the file."));
    r.readAsDataURL(file);
  });

/** Upload a picture or pick an uploaded one; `onPick` gets its public URL and name */
export default function MediaDialog({
  open,
  onOpenChange,
  onPick,
  pickLabel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (url: string, name: string) => void;
  pickLabel: string;
}) {
  const { data, error, loading, reload } = useApiData<{ media: Media[] }>(open ? "/admin/content/media" : null);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const upload = async (file: File) => {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return toast.error("Use a PNG, JPEG or WebP picture.");
    if (file.size > MAX) return toast.error("The picture is too big (3 MB at most).");
    setBusy(true);
    try {
      const name = file.name.replace(/\.[^.]+$/, "").slice(0, 120);
      const res = await api<{ media: Media }>("/admin/content/media", { method: "POST", noWorkspace: true, body: { name, data: await readAsDataUrl(file) } });
      toast.success("Picture uploaded.");
      onPick(mediaUrl(res.media.id), name);
      onOpenChange(false);
      void reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  const remove = async (m: Media) => {
    if (!confirm(`Delete "${m.name || "this picture"}"? Pages that show it will have a broken picture.`)) return;
    try {
      await api(`/admin/content/media/${m.id}`, { method: "DELETE", noWorkspace: true });
      void reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Pictures</DialogTitle>
          <DialogDescription>PNG, JPEG or WebP, up to 3 MB. Wide pictures (about 1424 × 752) suit covers best.</DialogDescription>
        </DialogHeader>

        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])}
        />
        <button type="button" onClick={() => input.current?.click()} disabled={busy} className="btn-primary w-fit">
          {busy ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />} Upload a picture
        </button>

        {error && <ErrorNote message={error} onRetry={reload} />}
        {loading && !data ? (
          <Loading />
        ) : (
          <div className="grid max-h-[50vh] grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3">
            {data?.media.map((m) => (
              <div key={m.id} className="overflow-hidden rounded-md border border-border bg-card">
                {/* eslint-disable-next-line @next/next/no-img-element -- picture on the API */}
                <img src={mediaUrl(m.id)} alt={m.name} loading="lazy" className="aspect-video w-full bg-muted object-cover" />
                <div className="flex items-center gap-2 p-2">
                  <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground" title={m.name}>
                    {m.name || "Untitled"} · {Math.round(m.size / 1024)} KB
                  </span>
                  <button type="button" onClick={() => void remove(m)} aria-label="Delete picture" className="text-muted-foreground hover:text-destructive">
                    <Trash2 size={14} />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onPick(mediaUrl(m.id), m.name);
                    onOpenChange(false);
                  }}
                  className="w-full border-t border-border py-1.5 text-xs font-medium text-primary hover:bg-accent"
                >
                  {pickLabel}
                </button>
              </div>
            ))}
            {data && data.media.length === 0 && <p className="col-span-full py-6 text-center text-sm text-muted-foreground">No pictures yet.</p>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
