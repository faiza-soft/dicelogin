"use client";

import Pagination from "@/components/common/Pagination";
import { useClientPage } from "@/lib/useClientPage";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { ArrowRight, Folder, FolderOpen, Loader2, Pencil, Plus, RefreshCw, Trash2, TriangleAlert } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { btn } from "@/components/common/buttons";
import { cn } from "@/lib/utils";
import GroupFormDialog from "@/features/groups/components/GroupFormDialog";
import { deleteGroup, groupDot, listGroups, type ProfileGroup } from "@/services/group.service";
import { useCan } from "@/store/workspaceStore";
import { tr, trn } from "@/i18n/t";

const errorMessage = (err: unknown, fallback: string) =>
  (err as AxiosError<{ message?: string }>).response?.data?.message || fallback;

const countLabel = (n: number) => trn(n, "{n} profile", "{n} profiles");

export default function GroupsPage() {
  const [groups, setGroups] = useState<ProfileGroup[]>([]);
  const [ungrouped, setUngrouped] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState<{ open: boolean; group: ProfileGroup | null }>({ open: false, group: null });
  const [pendingDelete, setPendingDelete] = useState<ProfileGroup | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { pageItems, pager } = useClientPage(groups, "groups", 50);
  const can = useCan();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const r = await listGroups();
      setGroups(r.groups);
      setUngrouped(r.ungrouped);
    } catch (err) {
      setLoadError(errorMessage(err, tr("Could not load your groups.")));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const closeForm = useCallback((o: boolean) => setForm((f) => ({ ...f, open: o })), []);

  const onSaved = (saved: ProfileGroup) =>
    setGroups((list) =>
      (list.some((g) => g.id === saved.id) ? list.map((g) => (g.id === saved.id ? saved : g)) : [...list, saved]).sort(
        (a, b) => a.name.localeCompare(b.name),
      ),
    );

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteGroup(pendingDelete.id);
      toast.success(tr("Group deleted"));
      setGroups((list) => list.filter((g) => g.id !== pendingDelete.id));
      setUngrouped((n) => n + pendingDelete.profileCount);
      setPendingDelete(null);
    } catch (err) {
      toast.error(errorMessage(err, tr("Could not delete the group.")));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={tr("Groups")}
        description={tr("Keep related profiles together. Pick a group when you create a profile, or move many at once from Profiles.")}
        actions={
          <>
            <button onClick={load} disabled={loading} className={btn.icon} title={tr("Refresh")}>
              <RefreshCw size={16} className={cn(loading && "animate-spin")} />
            </button>
            {can.manage && (
              <button onClick={() => setForm({ open: true, group: null })} className={btn.primary}>
                <Plus size={16} /> {tr("New group")}
              </button>
            )}
          </>
        }
      />

      {loading ? (
        <div className="flex items-center justify-center rounded-lg border border-border bg-card py-16 text-muted-foreground">
          <Loader2 size={18} className="animate-spin" />
        </div>
      ) : loadError ? (
        <div className="rounded-lg border border-border bg-card">
          <EmptyState
            icon={TriangleAlert}
            title={tr("Groups could not be loaded")}
            description={loadError}
            action={
              <button onClick={load} className={btn.secondary}>
                <RefreshCw size={16} /> {tr("Try again")}
              </button>
            }
          />
        </div>
      ) : groups.length === 0 ? (
        <div className="rounded-lg border border-border bg-card">
          <EmptyState
            icon={Folder}
            title={tr("No groups yet")}
            description={tr("Create a group for each client, shop or project, then move profiles into it.")}
            action={
              can.manage && (
                <button onClick={() => setForm({ open: true, group: null })} className={btn.primary}>
                  <Plus size={16} /> {tr("Create a group")}
                </button>
              )
            }
          />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {pageItems.map((g) => (
            <div key={g.id} className="group/card flex flex-col rounded-lg border border-border bg-card p-4">
              <div className="flex items-start gap-3">
                <span className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", groupDot(g.color))} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-foreground" title={g.name}>
                    {g.name}
                  </p>
                  <p className="text-sm text-muted-foreground">{countLabel(g.profileCount)}</p>
                </div>
                <div className={cn("flex gap-0.5 opacity-70 transition-opacity group-hover/card:opacity-100", !can.manage && "hidden")}>
                  <button
                    onClick={() => setForm({ open: true, group: g })}
                    className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                    title={tr("Edit")}
                    aria-label={tr("Edit {name}", { name: g.name })}
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    onClick={() => setPendingDelete(g)}
                    className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    title={tr("Delete")}
                    aria-label={tr("Delete {name}", { name: g.name })}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
              <Link
                href={`/dashboard/profiles?group=${g.id}`}
                className="mt-4 inline-flex items-center gap-1.5 self-start text-sm font-medium text-primary hover:underline"
              >
                <FolderOpen size={14} /> {tr("View profiles")} <ArrowRight size={13} />
              </Link>
            </div>
          ))}

          <div className="flex flex-col rounded-lg border border-dashed border-border bg-card/50 p-4">
            <div className="flex items-start gap-3">
              <span className="mt-1.5 size-2.5 shrink-0 rounded-full border border-subtle-foreground" />
              <div>
                <p className="font-medium text-foreground">{tr("No group")}</p>
                <p className="text-sm text-muted-foreground">{countLabel(ungrouped)}</p>
              </div>
            </div>
            {ungrouped > 0 && (
              <Link
                href="/dashboard/profiles?group=none"
                className="mt-4 inline-flex items-center gap-1.5 self-start text-sm font-medium text-muted-foreground hover:text-foreground hover:underline"
              >
                {tr("View profiles")} <ArrowRight size={13} />
              </Link>
            )}
          </div>
        </div>
      )}
      <Pagination {...pager} className="rounded-lg border" />

      <GroupFormDialog open={form.open} group={form.group} onOpenChange={closeForm} onSaved={onSaved} />
      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(o) => !o && setPendingDelete(null)}
        title={tr("Delete \"{value}\"?", { value: pendingDelete?.name ?? "" })}
        description={
          pendingDelete?.profileCount
            ? trn(pendingDelete.profileCount, "Its profile won't be deleted — it moves to \"No group\".", "Its {n} profiles won't be deleted — they move to \"No group\".")
            : tr("This group has no profiles.")
        }
        confirmLabel={tr("Delete group")}
        busy={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
