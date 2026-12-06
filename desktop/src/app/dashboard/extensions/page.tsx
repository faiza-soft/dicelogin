"use client";

import Pagination from "@/components/common/Pagination";
import { useClientPage } from "@/lib/useClientPage";

import { useCallback, useEffect, useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { ExternalLink, Loader2, Pencil, Plus, Puzzle, RefreshCw, Trash2, TriangleAlert } from "lucide-react";
import api from "@/lib/api";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import EngineIcon from "@/components/brand/EngineIcon";
import { btn } from "@/components/common/buttons";
import { cn } from "@/lib/utils";
import { engineName } from "@/constants/engines";
import { groupDot, listGroups, type ProfileGroup } from "@/services/group.service";
import { useCan } from "@/store/workspaceStore";
import ExtensionDialog, { type TeamExtension } from "@/features/extensions/ExtensionDialog";
import { storePageUrl } from "@/features/extensions/storeUrl";

const errorMessage = (err: unknown, fallback: string) =>
  (err as AxiosError<{ message?: string }>).response?.data?.message || fallback;

export default function ExtensionsPage() {
  const can = useCan();
  const [items, setItems] = useState<TeamExtension[]>([]);
  const [groups, setGroups] = useState<ProfileGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ open: boolean; extension: TeamExtension | null }>({ open: false, extension: null });
  const [removing, setRemoving] = useState<TeamExtension | null>(null);
  const [busy, setBusy] = useState(false);
  const { pageItems, pager } = useClientPage(items, "extensions");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [{ data }, g] = await Promise.all([api.get("/extensions"), listGroups().catch(() => ({ groups: [] }))]);
      setItems(data.extensions ?? []);
      setGroups(g.groups);
    } catch (err) {
      setError(errorMessage(err, "Could not load extensions."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const setEnabled = async (e: TeamExtension, enabled: boolean) => {
    setItems((list) => list.map((x) => (x.id === e.id ? { ...x, enabled } : x)));
    try {
      await api.patch(`/extensions/${e.id}`, { enabled });
    } catch (err) {
      toast.error(errorMessage(err, "Could not change it."));
      void load();
    }
  };

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await api.delete(`/extensions/${removing.id}`);
      toast.success(`${removing.name} removed — profiles drop it the next time they open`);
      setItems((list) => list.filter((x) => x.id !== removing.id));
      setRemoving(null);
    } catch (err) {
      toast.error(errorMessage(err, "Could not remove it."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Extensions"
        description="Extensions installed in your team's profiles. They're added each time a profile opens."
        actions={
          <>
            <button onClick={load} disabled={loading} className={btn.icon} title="Refresh">
              <RefreshCw size={16} className={cn(loading && "animate-spin")} />
            </button>
            {can.manage && (
              <button onClick={() => setDialog({ open: true, extension: null })} className={btn.primary}>
                <Plus size={16} /> Add extension
              </button>
            )}
          </>
        }
      />

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {loading ? (
          <div className="flex justify-center py-16 text-muted-foreground">
            <Loader2 size={18} className="animate-spin" />
          </div>
        ) : error ? (
          <EmptyState
            icon={TriangleAlert}
            title="Extensions could not be loaded"
            description={error}
            action={
              <button onClick={load} className={btn.secondary}>
                <RefreshCw size={16} /> Try again
              </button>
            }
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={Puzzle}
            title="No extensions yet"
            description="Add password managers, ad blockers or your own tools from the Chrome Web Store or Firefox Add-ons — for every profile or only some groups."
            action={
              can.manage && (
                <button onClick={() => setDialog({ open: true, extension: null })} className={btn.primary}>
                  <Plus size={16} /> Add extension
                </button>
              )
            }
          />
        ) : (
          <div className="custom-scrollbar overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/60 text-left text-xs font-medium text-muted-foreground">
                  <th className="px-4 py-2.5">Extension</th>
                  <th className="py-2.5 pr-3">Browser</th>
                  <th className="py-2.5 pr-3">Installed in</th>
                  <th className="py-2.5 pr-3">On</th>
                  <th className="w-28 py-2.5 pr-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((e) => (
                  <tr key={e.id} className={cn("border-b border-border last:border-0 hover:bg-accent/60", !e.enabled && "opacity-60")}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">{e.name}</p>
                      <a
                        href={storePageUrl(e.engine, e.storeId)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                      >
                        {e.version ? `v${e.version} · ` : ""}
                        {e.engine === "firefox" ? "Firefox Add-ons" : "Chrome Web Store"} <ExternalLink size={11} />
                      </a>
                    </td>
                    <td className="py-3 pr-3">
                      <span className="inline-flex items-center gap-1.5 text-foreground">
                        <EngineIcon engine={e.engine} size={15} /> {engineName(e.engine)}
                      </span>
                    </td>
                    <td className="py-3 pr-3">
                      {e.allGroups ? (
                        <span className="text-foreground">Every profile</span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {e.groups.map((g) => (
                            <span key={g.id} className="inline-flex items-center gap-1.5 rounded-sm bg-muted px-1.5 py-0.5 text-xs text-foreground">
                              <span className={cn("size-1.5 rounded-full", groupDot(g.color))} />
                              {g.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="py-3 pr-3">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={e.enabled}
                        aria-label={`${e.name} on`}
                        disabled={!can.manage}
                        onClick={() => setEnabled(e, !e.enabled)}
                        className={cn(
                          "relative inline-flex h-5 w-9 items-center rounded-full transition-colors disabled:cursor-not-allowed",
                          e.enabled ? "bg-primary" : "bg-muted-foreground/30",
                        )}
                      >
                        <span className={cn("inline-block size-4 rounded-full bg-white shadow transition-transform", e.enabled ? "translate-x-4.5" : "translate-x-0.5")} />
                      </button>
                    </td>
                    <td className="py-3 pr-4">
                      {can.manage && (
                        <div className="flex justify-end gap-1">
                          <button
                            onClick={() => setDialog({ open: true, extension: e })}
                            className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                            title="Where it's installed"
                            aria-label={`Edit ${e.name}`}
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            onClick={() => setRemoving(e)}
                            className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                            title="Remove"
                            aria-label={`Remove ${e.name}`}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination {...pager} />
      </div>

      <ExtensionDialog
        open={dialog.open}
        extension={dialog.extension}
        groups={groups}
        onOpenChange={(o) => setDialog((d) => ({ ...d, open: o }))}
        onSaved={load}
      />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.name ?? ""}?`}
        description="Profiles stop getting it the next time they open. Data it saved inside a profile is removed with it."
        confirmLabel="Remove"
        busy={busy}
        onConfirm={remove}
      />
    </div>
  );
}
