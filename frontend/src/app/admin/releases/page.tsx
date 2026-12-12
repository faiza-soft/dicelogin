"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Loader2, Package, Pencil, Trash2 } from "lucide-react";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import NoAccess from "@/components/common/RoleGate";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading, Panel, formatDay } from "@/components/common/Panel";
import { useAuth } from "@/provider/authProvider";
import { api, errorMessage } from "@/lib/api";
import { canOpen } from "@/lib/roles";
import { useApiData } from "@/lib/useApiData";
import Pagination from "@/components/common/Pagination";
import { useClientPage } from "@/lib/useClientPage";
import InstallerFiles, { downloadUrl } from "@/features/admin/InstallerFiles";
import { SYSTEMS, type DownloadKey, type Downloads } from "@/lib/platforms";

type Release = { id: string; version: string; notes: string; downloadUrl: string; downloads?: Downloads; publishedAt: string; createdBy: string };

/** The installer files the build makes, by system */
const FILE_RE: Record<DownloadKey, RegExp> = {
  windows: /^DiceLogin-Setup-(\d+\.\d+\.\d+)\.exe$/,
  macArm64: /^DiceLogin-(\d+\.\d+\.\d+)-arm64\.dmg$/,
  macX64: /^DiceLogin-(\d+\.\d+\.\d+)-x64\.dmg$/,
  linuxAppImage: /^DiceLogin-(\d+\.\d+\.\d+)-x86_64\.AppImage$/,
  linuxDeb: /^DiceLogin-(\d+\.\d+\.\d+)-amd64\.deb$/,
};
const FILES = SYSTEMS.flatMap((s) => s.files.map((f) => ({ ...f, system: s.name })));
const field = "w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

export default function AdminReleasesPage() {
  const { user } = useAuth();
  const allowed = canOpen(user?.role, "releases");
  const { data, error, loading, reload } = useApiData<{ releases: Release[]; minimumDesktopVersion: string }>(allowed ? "/admin/system/releases" : null);
  const [version, setVersion] = useState("");
  const [links, setLinks] = useState<Downloads>({});
  const [notes, setNotes] = useState("");
  const [minimum, setMinimum] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Release | null>(null);
  const [removing, setRemoving] = useState<Release | null>(null);

  const { pageItems, pager } = useClientPage(data?.releases ?? [], "admin-releases");

  if (!allowed) return <NoAccess />;
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorNote message={error ?? "Could not load releases."} onRetry={reload} />;

  const call = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(done);
      await reload();
      return true;
    } catch (err) {
      toast.error(errorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await call(
      () => api("/admin/system/releases", { method: "POST", noWorkspace: true, body: { version: version.trim(), notes: notes.trim(), downloads: Object.fromEntries(Object.entries(links).map(([k, v]) => [k, (v ?? "").trim()])) } }),
      `Version ${version.trim()} listed.`,
    );
    if (ok) {
      setVersion("");
      setLinks({});
      setNotes("");
    }
  };

  const latest = data.releases[0]?.version;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Desktop releases"
        description="Pushing a tag like v0.2.0 builds, uploads and lists a release for Windows, macOS and Linux on its own (docs/RELEASING.md). To do it by hand: upload the installer files, then list the version."
      />

      <InstallerFiles
        onUploaded={(names) => {
          // DiceLogin-Setup-0.2.0.exe, DiceLogin-0.2.0-arm64.dmg … → fill in the version and each system's link
          const found: Downloads = {};
          let v = "";
          for (const n of names)
            for (const [k, re] of Object.entries(FILE_RE)) {
              const m = re.exec(n);
              if (m) {
                found[k as DownloadKey] = downloadUrl(n);
                v ||= m[1];
              }
            }
          if (!v) return;
          if (!version.trim()) setVersion(v);
          setLinks((l) => ({ ...found, ...Object.fromEntries(Object.entries(l).filter(([, x]) => x?.trim())) }));
        }}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="List a new version">
          <form onSubmit={add} className="space-y-3">
            <input value={version} onChange={(e) => setVersion(e.target.value)} required pattern="\d+\.\d+\.\d+" placeholder="Version, e.g. 0.2.0" className={`${field} h-9`} />
            {FILES.map((f) => (
              <label key={f.key} className="block">
                <span className="mb-1 block text-xs text-muted-foreground">
                  {f.system} — {f.label}
                </span>
                <input
                  value={links[f.key] ?? ""}
                  onChange={(e) => setLinks((l) => ({ ...l, [f.key]: e.target.value }))}
                  type="url"
                  placeholder="https://… (optional)"
                  className={`${field} h-9`}
                />
              </label>
            ))}
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={5000} placeholder="What's new (optional)" className={`${field} py-2`} />
            <button type="submit" disabled={busy || !version.trim()} className="btn-primary disabled:opacity-60">
              {busy && <Loader2 size={14} className="animate-spin" />} Add release
            </button>
          </form>
        </Panel>

        <Panel title="Minimum version" description="Older desktop apps must update before they can be used. Raise it only for important fixes.">
          <p className="text-sm text-foreground">
            Now: <span className="font-mono font-semibold">{data.minimumDesktopVersion}</span>
            {latest && <span className="text-muted-foreground"> · latest {latest}</span>}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void call(
                () => api("/admin/system/minimum-version", { method: "PUT", body: { version: minimum.trim() }, noWorkspace: true }),
                `Minimum version is now ${minimum.trim()}.`,
              ).then((ok) => ok && setMinimum(""));
            }}
            className="mt-3 flex gap-2"
          >
            <input value={minimum} onChange={(e) => setMinimum(e.target.value)} required pattern="\d+\.\d+\.\d+" placeholder="e.g. 0.2.0" className={`${field} h-9 w-40`} />
            <button type="submit" disabled={busy || !minimum.trim()} className="btn-secondary disabled:opacity-60">
              Set minimum
            </button>
          </form>
        </Panel>
      </div>

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {data.releases.length === 0 ? (
          <EmptyState icon={Package} title="No releases listed" description="The website shows the version from its own settings until you add one." />
        ) : (
          <ul className="divide-y divide-border">
            {pageItems.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start gap-3 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-foreground">{r.version}</span>
                    {r.version === latest && <Pill tone="success">Latest</Pill>}
                    <span className="text-xs text-muted-foreground">
                      {formatDay(r.publishedAt)} · {r.createdBy}
                    </span>
                  </div>
                  {FILES.map(({ key, system, label }) => {
                    const link = r.downloads?.[key] || (key === "windows" ? r.downloadUrl : "");
                    return link ? (
                      <p key={key} className="mt-1 truncate text-xs text-muted-foreground">
                        <span className="font-medium text-foreground/80">
                          {system} · {label}:
                        </span>{" "}
                        {link}
                      </p>
                    ) : null;
                  })}
                  {r.notes && <p className="mt-1 whitespace-pre-line text-sm text-foreground/85">{r.notes}</p>}
                </div>
                <button onClick={() => setEditing(r)} className="btn-ghost h-8 px-2">
                  <Pencil size={14} /> Edit
                </button>
                <button aria-label={`Remove ${r.version}`} onClick={() => setRemoving(r)} className="btn-ghost h-8 px-2 hover:text-destructive">
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <Pagination {...pager} />
      </div>

      {editing && (
        <EditReleaseDialog
          release={editing}
          onClose={() => setEditing(null)}
          onSave={(body) =>
            call(() => api(`/admin/system/releases/${editing.id}`, { method: "PUT", body, noWorkspace: true }), `${editing.version} saved.`).then((ok) => {
              if (ok) setEditing(null);
              return ok;
            })
          }
        />
      )}

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.version ?? ""} from the list?`}
        description={
          removing?.version === latest
            ? "This is the newest listed version — after removing it, the one before it becomes the latest."
            : "It's no longer offered for download. Installed apps keep working."
        }
        confirmLabel="Remove release"
        busy={busy}
        onConfirm={() => {
          const r = removing;
          if (r) void call(() => api(`/admin/system/releases/${r.id}`, { method: "DELETE", noWorkspace: true }), "Removed.").then((ok) => ok && setRemoving(null));
        }}
      />
    </div>
  );
}

/** Fix a listed version's notes or installer links; the version number itself stays */
function EditReleaseDialog({
  release,
  onClose,
  onSave,
}: {
  release: Release;
  onClose: () => void;
  onSave: (body: { notes: string; downloads: Downloads }) => Promise<boolean>;
}) {
  const [notes, setNotes] = useState(release.notes);
  const [links, setLinks] = useState<Downloads>(() => ({
    ...(release.downloadUrl ? { windows: release.downloadUrl } : {}),
    ...(release.downloads ?? {}),
  }));
  const [busy, setBusy] = useState(false);

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            const downloads = Object.fromEntries(Object.entries(links).filter(([, v]) => v?.trim()).map(([k, v]) => [k, v!.trim()])) as Downloads;
            await onSave({ notes: notes.trim(), downloads });
            setBusy(false);
          }}
          className="space-y-3"
        >
          <DialogHeader>
            <DialogTitle>Edit {release.version}</DialogTitle>
            <DialogDescription>Installer links must start with https://. Leave a system empty if there&apos;s no installer for it.</DialogDescription>
          </DialogHeader>
          {FILES.map((f) => (
            <label key={f.key} className="block">
              <span className="mb-1 block text-xs text-muted-foreground">
                {f.system} — {f.label}
              </span>
              <input
                value={links[f.key] ?? ""}
                onChange={(e) => setLinks((l) => ({ ...l, [f.key]: e.target.value }))}
                type="url"
                pattern="https://.+"
                placeholder="https://… (optional)"
                className={`${field} h-9`}
              />
            </label>
          ))}
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} maxLength={5000} placeholder="What's new" aria-label="Notes" className={`${field} py-2`} />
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
