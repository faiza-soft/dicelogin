"use client";

import { useRef, useState } from "react";
import toast from "react-hot-toast";
import { Copy, Trash2, Upload } from "lucide-react";
import { ErrorNote, Loading, Panel, formatDateTime } from "@/components/common/Panel";
import { API_URL, api, errorMessage } from "@/lib/api";
import { useApiData } from "@/lib/useApiData";

export type InstallerFile = { name: string; size: number; updatedAt: string };

/** Where an uploaded file is downloaded from — also the desktop app's update address (DICELOGIN_UPDATE_URL) */
export const DOWNLOADS_URL = `${API_URL.replace(/\/$/, "")}/downloads/`;
export const downloadUrl = (name: string) => DOWNLOADS_URL + encodeURIComponent(name);

const mb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
// the update manifests go last, so no app sees a new version before its installer is there
const uploadOrder = (a: File, b: File) => Number(/\.ya?ml$/i.test(a.name)) - Number(/\.ya?ml$/i.test(b.name));

/** One file as the request body, with progress; signed-in cookies go along */
const put = (file: File, onProgress: (sent: number) => void) =>
  new Promise<number>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", `${API_URL.replace(/\/$/, "")}/admin/downloads/${encodeURIComponent(file.name)}`);
    xhr.withCredentials = true;
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => {
      if (xhr.status < 300) return resolve(xhr.status);
      let message = `Upload failed (${xhr.status})`;
      try {
        message = (JSON.parse(xhr.responseText) as { message?: string }).message || message;
      } catch {
        /* not JSON */
      }
      reject(Object.assign(new Error(message), { status: xhr.status }));
    };
    xhr.onerror = () => reject(new Error("The upload was interrupted. Check your connection and try again."));
    xhr.send(file);
  });

export default function InstallerFiles({ onUploaded }: { onUploaded: (names: string[]) => void }) {
  const { data, error, loading, reload } = useApiData<{ files: InstallerFile[] }>("/admin/downloads");
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ name: string; sent: number; total: number; left: number } | null>(null);

  const upload = async (list: FileList) => {
    const files = [...list].sort(uploadOrder);
    const done: string[] = [];
    try {
      for (const [i, f] of files.entries()) {
        setProgress({ name: f.name, sent: 0, total: f.size, left: files.length - i - 1 });
        const send = () => put(f, (sent) => setProgress((p) => (p ? { ...p, sent } : p)));
        try {
          await send();
        } catch (err) {
          // signed-in token expired during a long upload: refresh it (any API call does) and try once more
          if ((err as { status?: number }).status !== 401) throw err;
          await api("/admin/downloads");
          await send();
        }
        done.push(f.name);
      }
      toast.success(files.length === 1 ? `${files[0].name} uploaded.` : `${files.length} files uploaded.`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setProgress(null);
      if (input.current) input.current.value = "";
      if (done.length) onUploaded(done);
      void reload();
    }
  };

  const remove = async (name: string) => {
    if (!confirm(`Delete ${name}? Links to it stop working.`)) return;
    try {
      await api(`/admin/downloads/${encodeURIComponent(name)}`, { method: "DELETE", noWorkspace: true });
      toast.success(`${name} deleted.`);
      void reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <Panel
      title="Installer files"
      description="Upload the files from desktop/release — Windows: the .exe, its .blockmap and latest.yml; macOS: the .dmg and .zip files, their .blockmap and latest-mac.yml; Linux: the .AppImage, the .deb and latest-linux.yml. The latest*.yml files are sent last. Apps built with this update address update from here."
      actions={
        <>
          <input ref={input} type="file" multiple className="hidden" onChange={(e) => e.target.files?.length && void upload(e.target.files)} />
          <button onClick={() => input.current?.click()} disabled={!!progress} className="btn-primary">
            <Upload size={14} /> Upload files
          </button>
        </>
      }
    >
      <p className="mb-4 text-xs text-muted-foreground">
        Update address: <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-foreground">{DOWNLOADS_URL}</code>
      </p>

      {progress && (
        <div className="mb-4 space-y-1.5">
          <p className="text-sm text-foreground">
            Uploading {progress.name} — {mb(progress.sent)} of {mb(progress.total)}
            {progress.left > 0 && <span className="text-muted-foreground"> · {progress.left} more after this</span>}
          </p>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-primary transition-[width]" style={{ width: `${progress.total ? (progress.sent / progress.total) * 100 : 0}%` }} />
          </div>
        </div>
      )}

      {error && <ErrorNote message={error} onRetry={reload} />}
      {loading && !data ? (
        <Loading className="py-6" />
      ) : !data?.files.length ? (
        <p className="text-sm text-muted-foreground">No files yet.</p>
      ) : (
        <ul className="divide-y divide-border rounded-md border border-border">
          {data.files.map((f) => (
            <li key={f.name} className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-sm">
              <span className="min-w-0 flex-1 truncate font-mono text-foreground">{f.name}</span>
              <span className="text-xs text-muted-foreground">
                {mb(f.size)} · {formatDateTime(f.updatedAt)}
              </span>
              <button
                aria-label={`Copy the link to ${f.name}`}
                onClick={() => {
                  void navigator.clipboard.writeText(downloadUrl(f.name));
                  toast.success("Link copied.");
                }}
                className="btn-ghost h-8 px-2"
              >
                <Copy size={14} />
              </button>
              <button aria-label={`Delete ${f.name}`} onClick={() => void remove(f.name)} className="btn-ghost h-8 px-2 hover:text-destructive">
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
