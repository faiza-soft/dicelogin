"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Loader2, Package, Trash2 } from "lucide-react";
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

type Release = { id: string; version: string; notes: string; downloadUrl: string; publishedAt: string; createdBy: string };
const field = "w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

export default function AdminReleasesPage() {
  const { user } = useAuth();
  const allowed = canOpen(user?.role, "releases");
  const { data, error, loading, reload } = useApiData<{ releases: Release[]; minimumDesktopVersion: string }>(allowed ? "/admin/system/releases" : null);
  const [version, setVersion] = useState("");
  const [url, setUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [minimum, setMinimum] = useState("");
  const [busy, setBusy] = useState(false);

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
      () => api("/admin/system/releases", { method: "POST", noWorkspace: true, body: { version: version.trim(), downloadUrl: url.trim(), notes: notes.trim() } }),
      `Version ${version.trim()} listed.`,
    );
    if (ok) {
      setVersion("");
      setUrl("");
      setNotes("");
    }
  };

  const latest = data.releases[0]?.version;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Desktop releases"
        description="The newest release is offered on the website's download page. Upload the installer files first, then list the version."
      />

      <InstallerFiles
        onUploaded={(names) => {
          // DiceLogin-Setup-0.2.0.exe → fill in the new version and its link
          const exe = names.find((n) => /^DiceLogin-Setup-(\d+\.\d+\.\d+)\.exe$/.test(n));
          if (!exe) return;
          if (!version.trim()) setVersion(/(\d+\.\d+\.\d+)/.exec(exe)![1]);
          if (!url.trim()) setUrl(downloadUrl(exe));
        }}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="List a new version">
          <form onSubmit={add} className="space-y-3">
            <input value={version} onChange={(e) => setVersion(e.target.value)} required pattern="\d+\.\d+\.\d+" placeholder="Version, e.g. 0.2.0" className={`${field} h-9`} />
            <input value={url} onChange={(e) => setUrl(e.target.value)} type="url" placeholder="https://…/DiceLogin-Setup-0.2.0.exe" className={`${field} h-9`} />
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
                  {r.downloadUrl && <p className="mt-1 truncate text-xs text-muted-foreground">{r.downloadUrl}</p>}
                  {r.notes && <p className="mt-1 whitespace-pre-line text-sm text-foreground/85">{r.notes}</p>}
                </div>
                <button
                  aria-label={`Remove ${r.version}`}
                  onClick={() => void call(() => api(`/admin/system/releases/${r.id}`, { method: "DELETE", noWorkspace: true }), "Removed.")}
                  className="btn-ghost h-8 px-2 hover:text-destructive"
                >
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <Pagination {...pager} />
      </div>
    </div>
  );
}
