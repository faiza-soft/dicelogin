"use client";

import Pagination from "@/components/common/Pagination";
import { useClientPage } from "@/lib/useClientPage";

import { useCallback, useEffect, useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { Loader2, RefreshCw, RotateCcw, Trash2, TriangleAlert } from "lucide-react";
import api from "@/lib/api";
import { forgetDeleted } from "@/lib/deletedProfiles";
import { cn } from "@/lib/utils";
import { useCan } from "@/store/workspaceStore";
import { engineName } from "@/constants/engines";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import EngineIcon from "@/components/brand/EngineIcon";
import { btn } from "@/components/common/buttons";
import { tr, trn } from "@/i18n/t";

type TrashedProfile = {
  id: string;
  name: string;
  remark: string;
  browserType: string;
  browserVersion: number;
  os: string;
  deletedAt: string;
};

const OS_LABEL: Record<string, string> = { windows: "Windows", mac: "macOS", linux: "Linux", android: "Android", ios: "iOS" };

const errorMessage = (err: unknown, fallback: string) =>
  (err as AxiosError<{ message?: string }>).response?.data?.message || fallback;

export default function TrashPage() {
  const [items, setItems] = useState<TrashedProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<{ ids: string[] | "all"; label: string } | null>(null);
  const { pageItems, pager } = useClientPage(items, "trash");
  const can = useCan();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const { data } = await api.get("/profiles/trash");
      setItems(data.profiles ?? []);
      setSelected(new Set());
    } catch (err) {
      setLoadError(errorMessage(err, tr("Could not load the trash.")));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const restore = async (ids: string[]) => {
    setBusy(true);
    try {
      const { data } = await api.post("/profiles/trash/restore", { ids });
      toast.success(data.restored === 1 ? tr("Profile restored") : tr("{restored} profiles restored", { restored: data.restored }));
      setItems((list) => list.filter((p) => !ids.includes(p.id)));
      setSelected((sel) => new Set([...sel].filter((id) => !ids.includes(id))));
    } catch (err) {
      toast.error(errorMessage(err, tr("Could not restore.")));
    } finally {
      setBusy(false);
    }
  };

  const purge = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      const body = confirm.ids === "all" ? { all: true } : { ids: confirm.ids };
      const { data } = await api.post("/profiles/trash/purge", body);
      toast.success(data.purged === 1 ? tr("Profile deleted forever") : tr("{purged} profiles deleted forever", { purged: data.purged }));
      // only what the server names as deleted (an older server names none)
      void forgetDeleted(data.ids ?? []);
      const gone = confirm.ids === "all" ? items.map((p) => p.id) : confirm.ids;
      setItems((list) => list.filter((p) => !gone.includes(p.id)));
      setSelected(new Set());
      setConfirm(null);
    } catch (err) {
      toast.error(errorMessage(err, tr("Could not delete.")));
    } finally {
      setBusy(false);
    }
  };

  const allSelected = items.length > 0 && items.every((p) => selected.has(p.id));
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <div className="space-y-4">
      <PageHeader
        title={tr("Trash")}
        description={tr("Deleted profiles stay here until you restore them or delete them forever.")}
        actions={
          <>
            <button onClick={load} disabled={loading} className={btn.icon} title={tr("Refresh")}>
              <RefreshCw size={16} className={cn(loading && "animate-spin")} />
            </button>
            {items.length > 0 && can.delete && (
              <button
                onClick={() => setConfirm({ ids: "all", label: tr("all {count} profiles in the trash", { count: items.length }) })}
                className={cn(btn.secondary, "border-destructive/40 text-destructive hover:bg-destructive/10")}
              >
                <Trash2 size={15} /> {tr("Empty trash")}
              </button>
            )}
          </>
        }
      />

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {selected.size > 0 && (
          <div className="flex items-center gap-3 border-b border-border bg-primary-soft px-4 py-2 text-sm">
            <span className="font-medium text-foreground">{tr("{n} selected", { n: selected.size })}</span>
            <button
              onClick={() => restore([...selected])}
              disabled={busy}
              className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
            >
              <RotateCcw size={14} /> {tr("Restore")}
            </button>
            {can.delete && (
              <button
                onClick={() => setConfirm({ ids: [...selected], label: trn(selected.size, "{n} profile", "{n} profiles") })}
                disabled={busy}
                className="inline-flex items-center gap-1.5 font-medium text-destructive hover:underline"
              >
                <Trash2 size={14} /> {tr("Delete forever")}
              </button>
            )}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-16 text-muted-foreground">
            <Loader2 size={18} className="animate-spin" />
          </div>
        ) : loadError ? (
          <EmptyState
            icon={TriangleAlert}
            title={tr("Trash could not be loaded")}
            description={loadError}
            action={
              <button onClick={load} className={btn.secondary}>
                <RefreshCw size={16} /> {tr("Try again")}
              </button>
            }
          />
        ) : items.length === 0 ? (
          <EmptyState icon={Trash2} title={tr("Trash is empty")} description={tr("Profiles you delete will appear here.")} />
        ) : (
          <div className="custom-scrollbar overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/60 text-left text-xs font-medium text-muted-foreground">
                  <th className="w-10 px-4 py-2.5">
                    <input
                      type="checkbox"
                      aria-label={tr("Select all")}
                      checked={allSelected}
                      onChange={() => setSelected(allSelected ? new Set() : new Set(items.map((p) => p.id)))}
                      className="size-4 rounded-sm accent-primary"
                    />
                  </th>
                  <th className="py-2.5 pr-3">{tr("Profile")}</th>
                  <th className="py-2.5 pr-3">{tr("Environment")}</th>
                  <th className="py-2.5 pr-3">{tr("Deleted")}</th>
                  <th className="w-56 py-2.5 pr-4 text-right">{tr("Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((p) => (
                  <tr key={p.id} className="border-b border-border last:border-0 hover:bg-accent/60">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label={tr("Select {name}", { name: p.name || tr("profile") })}
                        checked={selected.has(p.id)}
                        onChange={() => toggle(p.id)}
                        className="size-4 rounded-sm accent-primary"
                      />
                    </td>
                    <td className="py-3 pr-3">
                      <p className="font-medium text-foreground">{p.name || tr("Untitled profile")}</p>
                      <p className="font-mono text-xs text-subtle-foreground">{p.id.slice(0, 10)}</p>
                    </td>
                    <td className="py-3 pr-3">
                      <span className="inline-flex items-center gap-2 whitespace-nowrap text-foreground">
                        <EngineIcon engine={p.browserType} size={16} />
                        {engineName(p.browserType)} {p.browserVersion}
                        <span className="text-muted-foreground">· {OS_LABEL[p.os] ?? p.os}</span>
                      </span>
                    </td>
                    <td className="py-3 pr-3 text-xs tabular-nums text-muted-foreground">
                      {new Date(p.deletedAt).toLocaleString()}
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex justify-end gap-2">
                        <button onClick={() => restore([p.id])} disabled={busy} className={cn(btn.secondary, "h-8 px-3 text-xs")}>
                          <RotateCcw size={13} /> {tr("Restore")}
                        </button>
                        {can.delete && (
                          <button
                            onClick={() => setConfirm({ ids: [p.id], label: `"${p.name || tr("Untitled profile")}"` })}
                            disabled={busy}
                            className="inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium text-destructive hover:bg-destructive/10"
                          >
                            <Trash2 size={13} /> {tr("Delete forever")}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination {...pager} />
      </div>

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={tr("Delete {value} forever?", { value: confirm?.label ?? "" })}
        description={tr("This removes the profile, its proxy, accounts, settings and its browser data on this computer permanently. It cannot be undone.")}
        confirmLabel={tr("Delete forever")}
        busy={busy}
        onConfirm={purge}
      />
    </div>
  );
}
