"use client";

import Pagination from "@/components/common/Pagination";
import { useClientPage } from "@/lib/useClientPage";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import {
  AppWindow,
  CircleCheck,
  CircleX,
  Globe,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCw,
  Search,
  Trash2,
  TriangleAlert,
  Upload,
  Wifi,
} from "lucide-react";
import { cn } from "@/lib/utils";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { btn } from "@/components/common/buttons";
import { inputClass } from "@/features/dashboard/components/newProfile/fields";
import ProxyFormDialog from "@/features/proxies/components/ProxyFormDialog";
import ImportProxiesDialog from "@/features/proxies/components/ImportProxiesDialog";
import AssignProxyDialog from "@/features/proxies/components/AssignProxyDialog";
import { reputationNote, savedSpamLists } from "@/lib/proxyReputation";
import {
  checkProxies,
  deleteProxies,
  listProxies,
  proxyAddress,
  type SavedProxy,
} from "@/services/proxy.service";
import { tr, trn } from "@/i18n/t";

const CHECK_BATCH = 50;

const errorMessage = (err: unknown, fallback: string) =>
  (err as AxiosError<{ message?: string }>).response?.data?.message || fallback;

const regionName = (code: string | null) => {
  if (!code) return "";
  try {
    return new Intl.DisplayNames(undefined, { type: "region" }).of(code.toUpperCase()) ?? code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
};

const titleCase = (s: string | null) => (s ? s.replace(/\b\w/g, (c) => c.toUpperCase()) : "");

const KIND_LABEL: Record<string, string> = { residential: "Residential", mobile: "Mobile", datacenter: "Datacenter" };

function Status({ p, checking }: { p: SavedProxy; checking: boolean }) {
  if (checking) {
    return (
      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
        <Loader2 size={14} className="animate-spin" /> {tr("Checking…")}
      </span>
    );
  }
  if (p.checkStatus === "ok") {
    const place = [titleCase(p.checkCity), regionName(p.checkCountry)].filter(Boolean).join(", ");
    const details = [
      p.checkLatencyMs != null ? `${p.checkLatencyMs} ms` : "",
      p.checkKind ? KIND_LABEL[p.checkKind] ?? p.checkKind : "",
      p.checkIsp ?? "",
      p.checkTimezone ?? "",
    ]
      .filter(Boolean)
      .join(" · ");
    const reputation = reputationNote(savedSpamLists(p.checkSpamLists), p.checkKnownProxy);
    return (
      <span className="flex items-start gap-1.5">
        <CircleCheck size={14} className="mt-0.5 shrink-0 text-success" />
        <span className="min-w-0">
          <span className="block font-mono text-xs text-foreground">{p.checkIp}</span>
          {place && <span className="block truncate text-xs text-muted-foreground">{place}</span>}
          {details && <span className="block max-w-[260px] truncate text-[11px] text-subtle-foreground" title={details}>{details}</span>}
          {reputation && (
            <span
              className={cn("block max-w-[260px] truncate text-[11px]", reputation.warn ? "text-warning" : "text-subtle-foreground")}
              title={reputation.warn ? tr("{text} — sites may distrust this IP", { text: reputation.text }) : reputation.text}
            >
              {reputation.text}
            </span>
          )}
        </span>
      </span>
    );
  }
  if (p.checkStatus === "failed") {
    return (
      <span className="flex items-start gap-1.5" title={p.checkError ?? undefined}>
        <CircleX size={14} className="mt-0.5 shrink-0 text-destructive" />
        <span className="min-w-0">
          <span className="block text-xs font-medium text-foreground">{tr("Not working")}</span>
          <span className="block max-w-[220px] truncate text-xs text-muted-foreground">{p.checkError}</span>
        </span>
      </span>
    );
  }
  return <span className="text-xs text-subtle-foreground">{tr("Not checked")}</span>;
}

export default function ProxiesPage() {
  const [items, setItems] = useState<SavedProxy[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [checking, setChecking] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [changing, setChanging] = useState<Set<string>>(new Set());
  const [form, setForm] = useState<{ open: boolean; editId: string | null }>({ open: false, editId: null });
  const [importOpen, setImportOpen] = useState(false);
  const [assignFor, setAssignFor] = useState<SavedProxy | null>(null);
  const [confirm, setConfirm] = useState<{ ids: string[]; label: string; inUse: number } | null>(null);

  const closeForm = useCallback((o: boolean) => setForm((f) => ({ ...f, open: o })), []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setItems(await listProxies());
      setSelected(new Set());
    } catch (err) {
      setLoadError(errorMessage(err, tr("Could not load your proxies.")));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((p) =>
      [p.name, p.host, String(p.port), p.username, p.type, p.checkIp, p.checkCountry, regionName(p.checkCountry)]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [items, query]);
  const { pageItems, pager } = useClientPage(filtered, "proxies");

  const merge = (updated: SavedProxy[]) =>
    setItems((list) =>
      list.map((p) => {
        const u = updated.find((x) => x.id === p.id);
        return u ? { ...p, ...u, profileCount: p.profileCount } : p;
      }),
    );

  /** ৫০টা করে backend-এ check — প্রতিটা batch শেষ হলেই table আপডেট */
  const check = async (ids: string[]) => {
    setChecking((s) => new Set([...s, ...ids]));
    let failed = 0;
    for (let i = 0; i < ids.length; i += CHECK_BATCH) {
      const batch = ids.slice(i, i + CHECK_BATCH);
      try {
        const result = await checkProxies(batch);
        merge(result);
        failed += result.filter((r) => r.checkStatus === "failed").length;
      } catch (err) {
        toast.error(errorMessage(err, tr("Could not check proxies.")));
      } finally {
        setChecking((s) => new Set([...s].filter((id) => !batch.includes(id))));
      }
    }
    if (ids.length > 1) {
      toast(failed ? tr("{value} working · {failed} not working", { value: ids.length - failed, failed }) : tr("All {count} working", { count: ids.length }), {
        icon: failed ? "⚠️" : "✅",
      });
    }
  };

  /** Calls the provider's "change IP" link from this computer, then checks the proxy again */
  const changeIp = async (p: SavedProxy) => {
    const api = window.dicelogin?.proxy;
    if (!api || !p.changeIpUrl) return;
    setChanging((s) => new Set([...s, p.id]));
    try {
      const r = await api.changeIp(p.changeIpUrl);
      if (!r.ok) {
        toast.error(r.error || tr("The provider didn't change the IP."));
        return;
      }
      toast.success(tr("IP change requested — checking the new address…"));
      // most providers need a few seconds to switch
      await new Promise((res) => setTimeout(res, 4000));
      await check([p.id]);
    } finally {
      setChanging((s) => new Set([...s].filter((id) => id !== p.id)));
    }
  };

  const remove = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      const { deleted } = await deleteProxies(confirm.ids);
      toast.success(deleted === 1 ? tr("Proxy deleted") : tr("{deleted} proxies deleted", { deleted }));
      setItems((list) => list.filter((p) => !confirm.ids.includes(p.id)));
      setSelected((s) => new Set([...s].filter((id) => !confirm.ids.includes(id))));
      setConfirm(null);
    } catch (err) {
      toast.error(errorMessage(err, tr("Could not delete.")));
    } finally {
      setBusy(false);
    }
  };

  const askDelete = (ids: string[]) => {
    const rows = items.filter((p) => ids.includes(p.id));
    const label = rows.length === 1 ? `"${rows[0].name || proxyAddress(rows[0])}"` : `${rows.length} proxies`;
    setConfirm({ ids, label, inUse: rows.reduce((n, p) => n + (p.profileCount ?? 0), 0) });
  };

  const allSelected = filtered.length > 0 && filtered.every((p) => selected.has(p.id));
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
        title={tr("Proxies")}
        description={tr("Save proxies once, check them, and use them in any profile.")}
        actions={
          <>
            <button onClick={load} disabled={loading} className={btn.icon} title={tr("Refresh")}>
              <RefreshCw size={16} className={cn(loading && "animate-spin")} />
            </button>
            <button onClick={() => setImportOpen(true)} className={btn.secondary}>
              <Upload size={15} /> {tr("Import")}
            </button>
            <button onClick={() => setForm({ open: true, editId: null })} className={btn.primary}>
              <Plus size={16} /> {tr("Add proxy")}
            </button>
          </>
        }
      />

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {items.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
            <div className="relative w-full max-w-xs">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-subtle-foreground" />
              <input
                aria-label={tr("Search proxies")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tr("Search name, host, IP, country…")}
                className={cn(inputClass, "pl-9")}
              />
            </div>
            <span className="text-xs text-muted-foreground">
              {filtered.length === items.length ? tr("{count} proxies", { count: items.length }) : tr("{count} of {count2}", { count: filtered.length, count2: items.length })}
            </span>
            {selected.size > 0 && (
              <div className="ml-auto flex items-center gap-3 text-sm">
                <span className="font-medium text-foreground">{tr("{n} selected", { n: selected.size })}</span>
                <button
                  onClick={() => check([...selected])}
                  disabled={checking.size > 0}
                  className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline disabled:opacity-50"
                >
                  <Wifi size={14} /> {tr("Check")}
                </button>
                <button
                  onClick={() => askDelete([...selected])}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 font-medium text-destructive hover:underline"
                >
                  <Trash2 size={14} /> {tr("Delete")}
                </button>
              </div>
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
            title={tr("Proxies could not be loaded")}
            description={loadError}
            action={
              <button onClick={load} className={btn.secondary}>
                <RefreshCw size={16} /> {tr("Try again")}
              </button>
            }
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={Globe}
            title={tr("No proxies yet")}
            description={tr("Add a proxy, or import a list from a TXT or CSV file. Then pick it when you create a profile.")}
            action={
              <div className="flex gap-2">
                <button onClick={() => setImportOpen(true)} className={btn.secondary}>
                  <Upload size={15} /> {tr("Import list")}
                </button>
                <button onClick={() => setForm({ open: true, editId: null })} className={btn.primary}>
                  <Plus size={16} /> {tr("Add proxy")}
                </button>
              </div>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState icon={Search} title={tr("No matches")} description={tr("Try a different search.")} />
        ) : (
          <div className="custom-scrollbar overflow-x-auto">
            <table className="w-full min-w-[880px] text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/60 text-left text-xs font-medium text-muted-foreground">
                  <th className="w-10 px-4 py-2.5">
                    <input
                      type="checkbox"
                      aria-label={tr("Select all")}
                      checked={allSelected}
                      onChange={() => setSelected(allSelected ? new Set() : new Set(filtered.map((p) => p.id)))}
                      className="size-4 rounded-sm accent-primary"
                    />
                  </th>
                  <th className="py-2.5 pr-3">{tr("Proxy")}</th>
                  <th className="py-2.5 pr-3">{tr("Protocol")}</th>
                  <th className="py-2.5 pr-3">{tr("Sign-in")}</th>
                  <th className="py-2.5 pr-3">{tr("Status")}</th>
                  <th className="py-2.5 pr-3">{tr("Profiles")}</th>
                  <th className="w-44 py-2.5 pr-4 text-right">{tr("Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((p) => (
                  <tr key={p.id} className="border-b border-border last:border-0 hover:bg-accent/60">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label={tr("Select {value}", { value: p.name || proxyAddress(p) })}
                        checked={selected.has(p.id)}
                        onChange={() => toggle(p.id)}
                        className="size-4 rounded-sm accent-primary"
                      />
                    </td>
                    <td className="py-3 pr-3">
                      {p.name && <p className="font-medium text-foreground">{p.name}</p>}
                      <p className={cn("font-mono text-xs", p.name ? "text-muted-foreground" : "text-foreground")}>
                        {proxyAddress(p)}
                      </p>
                    </td>
                    <td className="py-3 pr-3">
                      <span className="rounded-sm bg-muted px-1.5 py-0.5 font-mono text-[11px] font-medium uppercase text-muted-foreground">
                        {p.type}
                      </span>
                    </td>
                    <td className="py-3 pr-3 text-xs text-muted-foreground">
                      {p.username ? <span className="font-mono">{p.username.length > 24 ? `${p.username.slice(0, 24)}…` : p.username}</span> : "—"}
                    </td>
                    <td className="py-3 pr-3">
                      <Status p={p} checking={checking.has(p.id)} />
                    </td>
                    <td className="py-3 pr-3">
                      <button
                        onClick={() => setAssignFor(p)}
                        className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                        title={tr("Use in profiles")}
                      >
                        <AppWindow size={13} />
                        {p.profileCount ? trn(p.profileCount, "{n} profile", "{n} profiles") : tr("Use in profiles")}
                      </button>
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex justify-end gap-1">
                        <button
                          onClick={() => check([p.id])}
                          disabled={checking.has(p.id)}
                          className={cn(btn.secondary, "h-8 px-3 text-xs")}
                        >
                          <Wifi size={13} /> {tr("Check")}
                        </button>
                        {p.changeIpUrl && (
                          <button
                            onClick={() => changeIp(p)}
                            disabled={changing.has(p.id) || checking.has(p.id)}
                            className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50"
                            title={tr("Change IP (calls your provider's rotation link)")}
                            aria-label={tr("Change IP")}
                          >
                            <RotateCw size={14} className={changing.has(p.id) ? "animate-spin" : undefined} />
                          </button>
                        )}
                        <button
                          onClick={() => setForm({ open: true, editId: p.id })}
                          className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                          title={tr("Edit")}
                          aria-label={tr("Edit proxy")}
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          onClick={() => askDelete([p.id])}
                          className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          title={tr("Delete")}
                          aria-label={tr("Delete proxy")}
                        >
                          <Trash2 size={14} />
                        </button>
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

      <ProxyFormDialog
        open={form.open}
        editId={form.editId}
        onOpenChange={closeForm}
        onSaved={(saved) =>
          setItems((list) =>
            list.some((p) => p.id === saved.id)
              ? list.map((p) => (p.id === saved.id ? { ...p, ...saved, profileCount: p.profileCount } : p))
              : [{ ...saved, profileCount: 0 }, ...list],
          )
        }
      />
      <ImportProxiesDialog open={importOpen} onOpenChange={setImportOpen} onImported={load} />
      <AssignProxyDialog proxy={assignFor} onOpenChange={(o) => !o && setAssignFor(null)} onAssigned={load} />
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={tr("Delete {value}?", { value: confirm?.label ?? "" })}
        description={
          confirm?.inUse
            ? trn(confirm.inUse, "{n} profile uses this. They keep a copy of the proxy details, so they still open the same way.", "{n} profiles use this. They keep a copy of the proxy details, so they still open the same way.")
            : tr("This removes the proxy from your list.")
        }
        confirmLabel={tr("Delete")}
        busy={busy}
        onConfirm={remove}
      />
    </div>
  );
}
