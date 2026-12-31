"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AxiosError } from "axios";
import {
  ArrowLeftRight,
  Check,
  Copy,
  AppWindow,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Search,
  Square,
  TriangleAlert,
  MoreHorizontal,
  Pencil,
  Trash2,
  Tags,
  Cookie,
  CopyPlus,
  LayoutTemplate,
  Layers3,
  SlidersHorizontal,
  CloudUpload,
  History,
  FileDown,
  FileUp,
  KeyRound,
  Lock,
  Activity,
  Workflow,
  Send,
  ArrowRightLeft,
  Star,
  Zap,
  LayoutGrid,
  Eraser,
} from "lucide-react";
import PinSettingsDialog from "@/features/pin/PinSettingsDialog";
import ActivityDialog from "@/features/profiles/ActivityDialog";
import RunDialog from "@/features/automation/RunDialog";
import { FaAndroid, FaApple, FaLinux, FaWindows } from "react-icons/fa";
import api from "@/lib/api";
import { cn } from "@/lib/utils";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import { btn } from "@/components/common/buttons";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import toast from "react-hot-toast";
import { useRouter, useSearchParams } from "next/navigation";
import { PROFILES_CHANGED, cleanUpQuick, useRunStore, type RunState } from "@/store/runStore";
import { engineName } from "@/constants/engines";
import EngineIcon from "@/components/brand/EngineIcon";
import OrganizeProfilesDialog from "@/features/groups/components/OrganizeProfilesDialog";
import StatusPicker from "@/features/profiles/StatusPicker";
import StatusesDialog from "@/features/profiles/StatusesDialog";
import QuickProfileButton from "@/features/profiles/QuickProfileButton";
import { listStatuses, setFavorite, type ProfileStatus } from "@/services/status.service";
import type { RunKind } from "@/services/automation.service";
import { bulkUpdateProfiles, groupDot, listGroups, type ProfileGroup } from "@/services/group.service";
import { useCan } from "@/store/workspaceStore";
import { Select } from "@/features/dashboard/components/newProfile/fields";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import DuplicateDialog from "@/features/profiles/DuplicateDialog";
import SaveTemplateDialog from "@/features/profiles/SaveTemplateDialog";
import CookiesDialog from "@/features/profiles/CookiesDialog";
import { clearCacheOf } from "@/features/profiles/clearCache";
import BulkEditDialog from "@/features/profiles/BulkEditDialog";
import CreateManyDialog from "@/features/profiles/CreateManyDialog";
import BackupsDialog from "@/features/profiles/BackupsDialog";
import HistoryDialog from "@/features/profiles/HistoryDialog";
import { ExportFileDialog, ImportFileDialog } from "@/features/profiles/TransferFileDialogs";
import BulkCookiesDialog from "@/features/profiles/BulkCookiesDialog";
import { ImportSheetDialog } from "@/features/profiles/ImportSheetDialog";
import WindowsDialog, { useWindowSync } from "@/features/profiles/WindowsDialog";
import SendToAccountDialog from "@/features/profiles/SendToAccountDialog";
import TransfersDialog from "@/features/profiles/TransfersDialog";
import { useTransfers } from "@/store/transferStore";
import Pagination from "@/components/common/Pagination";
import { useClientPage } from "@/lib/useClientPage";
import { tr, trn } from "@/i18n/t";

// ─── Types (GET /api/profiles) ───────────────────────────────
type Profile = {
  id: string;
  /** #N — set once per account, also shown on the browser's taskbar icon */
  number?: number;
  name: string;
  browserType: string;
  browserVersion: number;
  os: string;
  osVersion: string;
  remark: string | null;
  createdAt: string;
  lastOpenedAt: string | null;
  proxy: { type: string; host: string | null; port: number | null } | null;
  platforms: { id: string; platformKey: string }[];
  groupId: string | null;
  group: { id: string; name: string; color: string } | null;
  tags: string[];
  /** অন্য (বা এই) PC-তে খোলা — backend-এর চালু lock */
  lock: { deviceId: string; deviceName: string; userEmail?: string; startedAt: string } | null;
  /** a PIN is asked before it opens */
  hasPin?: boolean;
  status?: ProfileStatus | null;
  /** starred by me (each team member has their own) */
  favorite?: boolean;
  /** temporary: deleted when its browser closes */
  quick?: boolean;
};



const OS_META: Record<string, { label: string; icon: React.ComponentType<{ size?: number; className?: string }> }> = {
  windows: { label: "Windows", icon: FaWindows },
  mac: { label: "macOS", icon: FaApple },
  linux: { label: "Linux", icon: FaLinux },
  android: { label: "Android", icon: FaAndroid },
  ios: { label: "iOS", icon: FaApple },
};

/** "5 min ago", "3 days ago" — এক সপ্তাহের বেশি হলে তারিখ */
const timeAgo = (iso: string) => {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return tr("Just now");
  if (min < 60) return tr("{n} min ago", { n: min });
  const h = Math.round(min / 60);
  if (h < 24) return tr("{n} h ago", { n: h });
  const d = Math.round(h / 24);
  if (d < 7) return trn(d, "{n} day ago", "{n} days ago");
  return new Date(iso).toLocaleDateString();
};

const errorMessage = (err: unknown, fallback: string) =>
  (err as AxiosError<{ message?: string }>).response?.data?.message || fallback;

// useSearchParams (?group=) static export-এ Suspense-এর ভেতরে থাকতে হয়
export default function ProfilesPageWrapper() {
  return (
    <Suspense>
      <ProfilesPage />
    </Suspense>
  );
}

function ProfilesPage() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const run = useRunStore((s) => s.run);
  const traffic = useRunStore((s) => s.traffic);
  const resources = useRunStore((s) => s.resources);
  const headless = useRunStore((s) => s.headless);
  const [activityOf, setActivityOf] = useState<{ id: string; name: string } | null>(null);
  const [runIds, setRunIds] = useState<{ ids: string[]; kind?: RunKind } | null>(null);
  const [pinOf, setPinOf] = useState<{ id: string; name: string; hasPin: boolean } | null>(null);
  const openProfile = useRunStore((s) => s.open);
  const stopProfile = useRunStore((s) => s.stop);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [osFilter, setOsFilter] = useState("all");
  const searchParams = useSearchParams();
  // "all" | "none" (No group) | group id — Groups page-এর "View profiles" থেকে ?group=
  const [groupFilter, setGroupFilter] = useState(() => searchParams.get("group") || "all");
  const [stateFilter, setStateFilter] = useState("all");
  const [statuses, setStatuses] = useState<ProfileStatus[]>([]);
  const [editingStatuses, setEditingStatuses] = useState(false);
  const [tagFilter, setTagFilter] = useState("all");
  const [groups, setGroups] = useState<ProfileGroup[]>([]);
  const [organizeIds, setOrganizeIds] = useState<string[] | null>(null);
  const [editIds, setEditIds] = useState<string[] | null>(null);
  const [duplicateOf, setDuplicateOf] = useState<{ id: string; name: string } | null>(null);
  const [templateOf, setTemplateOf] = useState<{ profileId: string; name: string } | null>(null);
  const [cookiesOf, setCookiesOf] = useState<{ id: string; name: string; browserType: string; hasPin?: boolean } | null>(null);
  const [bulkCookiesIds, setBulkCookiesIds] = useState<string[] | null>(null);
  const [creatingMany, setCreatingMany] = useState(false);
  const [backupsOf, setBackupsOf] = useState<{ id: string; name: string; browserType: string } | null>(null);
  const [historyOf, setHistoryOf] = useState<{ id: string; name: string } | null>(null);
  const [exportIds, setExportIds] = useState<string[] | null>(null);
  const [importing, setImporting] = useState(false);
  const [importingSheet, setImportingSheet] = useState(false);
  const [showWindows, setShowWindows] = useState(false);
  const windowSync = useWindowSync();
  const [sendOf, setSendOf] = useState<{ id: string; name: string }[] | null>(null);
  const [showTransfers, setShowTransfers] = useState(false);
  const inTransferIds = useTransfers((s) => s.inTransfer);
  const transfersWaiting = useTransfers((s) => s.waiting);
  const inTransfer = useMemo(() => new Set(inTransferIds), [inTransferIds]);
  const [myDeviceId, setMyDeviceId] = useState<string | null>(null);
  const can = useCan();

  useEffect(() => {
    void window.dicelogin?.app?.device?.().then((d) => setMyDeviceId(d?.id ?? null));
  }, []);
  const [statusFilter, setStatusFilter] = useState<"all" | "running" | "starred">("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [{ data }, g, st] = await Promise.all([api.get("/profiles"), listGroups().catch(() => null), listStatuses().catch(() => null)]);
      setProfiles(data.profiles ?? []);
      if (g) setGroups(g.groups);
      if (st) setStatuses(st);
    } catch (err) {
      setLoadError(errorMessage(err, tr("Could not load profiles.")));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // initial fetch; load() নিজেই state set করে
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    // a quick profile was made or deleted
    const changed = () => void load();
    window.addEventListener(PROFILES_CHANGED, changed);
    void cleanUpQuick();
    return () => window.removeEventListener(PROFILES_CHANGED, changed);
  }, [load]);

  // ─── Derived list ──────────────────────────────────────────
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matching = profiles.filter((p) => {
      if (osFilter !== "all" && p.os !== osFilter) return false;
      if (groupFilter === "none" && p.groupId) return false;
      if (groupFilter !== "all" && groupFilter !== "none" && p.groupId !== groupFilter) return false;
      if (tagFilter !== "all" && !p.tags?.some((t) => t.toLowerCase() === tagFilter.toLowerCase())) return false;
      if (stateFilter === "none" ? p.status : stateFilter !== "all" && p.status?.id !== stateFilter) return false;
      if (statusFilter === "running" && run[p.id] !== "running") return false;
      if (statusFilter === "starred" && !p.favorite) return false;
      if (!q) return true;
      // "#12" or "12" finds profile #12 itself
      if (/^#?\d+$/.test(q) && p.number === Number(q.replace("#", ""))) return true;
      if (q.startsWith("#")) return false;
      return [p.name, p.id, p.remark, p.proxy?.host, p.group?.name, p.status?.name, ...(p.tags ?? []), ...p.platforms.map((x) => x.platformKey)]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
    // starred ones first; the rest keep their order
    return matching.sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite));
  }, [profiles, query, osFilter, groupFilter, stateFilter, tagFilter, statusFilter, run]);

  // সব tag (filter ও suggestion) — প্রথম দেখা বানান রাখা
  const allTags = useMemo(() => {
    const map = new Map<string, string>();
    profiles.forEach((p) => p.tags?.forEach((t) => !map.has(t.toLowerCase()) && map.set(t.toLowerCase(), t)));
    return [...map.values()].sort((a, b) => a.localeCompare(b));
  }, [profiles]);

  const selectedTags = useMemo(() => {
    const map = new Map<string, string>();
    profiles
      .filter((p) => selected.has(p.id))
      .forEach((p) => p.tags?.forEach((t) => !map.has(t.toLowerCase()) && map.set(t.toLowerCase(), t)));
    return [...map.values()];
  }, [profiles, selected]);

  const groupMissing = groupFilter !== "all" && groupFilter !== "none" && !loading && !groups.some((g) => g.id === groupFilter);

  const { pageItems: rows, pager, setPage } = useClientPage(filtered, "profiles");
  const firstRow = (pager.page - 1) * pager.perPage;
  const allFilteredSelected = filtered.length > 0 && filtered.every((p) => selected.has(p.id));
  const runningCount = Object.values(run).filter((s) => s === "running").length;
  const allOnPageSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));

  // ─── Actions ───────────────────────────────────────────────
  const openSelected = async () => {
    const ids = [...selected].filter((id) => (run[id] ?? "idle") === "idle");
    for (const id of ids) await openProfile(id);
    setSelected(new Set());
  };

  const [clearingCache, setClearingCache] = useState(false);
  const clearSelectedCache = async () => {
    setClearingCache(true);
    try {
      await clearCacheOf([...selected]);
    } finally {
      setClearingCache(false);
    }
  };

  const toggleRow = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const togglePage = () =>
    setSelected((s) => {
      const n = new Set(s);
      rows.forEach((r) => (allOnPageSelected ? n.delete(r.id) : n.add(r.id)));
      return n;
    });

  const router = useRouter();
  const [pendingDelete, setPendingDelete] = useState<{ ids: string[]; label: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const askDelete = (ids: string[]) => {
    const running = ids.filter((id) => (run[id] ?? "idle") !== "idle");
    if (running.length) {
      toast.error(tr("Stop the running browser first."));
      return;
    }
    if (ids.some((id) => inTransfer.has(id))) {
      toast.error(tr("A profile is waiting to move to another account. Cancel the transfer first (Transfers)."));
      return;
    }
    const one = profiles.find((p) => p.id === ids[0]);
    setPendingDelete({
      ids,
      label: ids.length === 1 ? `"${one?.name || tr("Untitled profile")}"` : trn(ids.length, "{n} profile", "{n} profiles"),
    });
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const { ids } = pendingDelete;
      if (ids.length === 1) await api.delete(`/profiles/${ids[0]}`);
      else await api.post("/profiles/bulk-delete", { ids });
      setProfiles((list) => list.filter((p) => !ids.includes(p.id)));
      setSelected((sel) => new Set([...sel].filter((id) => !ids.includes(id))));
      toast.success(ids.length === 1 ? tr("Profile deleted") : tr("{count} profiles deleted", { count: ids.length }));
      setPendingDelete(null);
    } catch (err) {
      toast.error(errorMessage(err, tr("Could not delete.")));
    } finally {
      setDeleting(false);
    }
  };

  /** Show the change at once; put it back if it couldn't be saved */
  const change = async (p: Profile, patch: Pick<Profile, "status" | "favorite">, save: () => Promise<unknown>) => {
    const apply = (next: Partial<Profile>) => setProfiles((list) => list.map((x) => (x.id === p.id ? { ...x, ...next } : x)));
    apply(patch);
    try {
      await save();
    } catch (err) {
      apply({ status: p.status, favorite: p.favorite });
      toast.error(errorMessage(err, tr("Could not save.")));
    }
  };

  const askTransfer = (ids: string[]) => {
    if (ids.some((id) => (run[id] ?? "idle") !== "idle")) {
      toast.error(tr("Stop the running browser first."));
      return;
    }
    if (ids.some((id) => inTransfer.has(id))) {
      toast.error(tr("A profile is already waiting to move. See Transfers."));
      return;
    }
    if (ids.length > 100) {
      toast.error(tr("Up to 100 profiles at a time."));
      return;
    }
    setSendOf(ids.map((id) => ({ id, name: profiles.find((p) => p.id === id)?.name ?? "" })));
  };

  const copyId = async (id: string) => {
    await navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1200);
  };

  // ─── Render ────────────────────────────────────────────────
  return (
    <div className="space-y-4">
      <PageHeader
        title={tr("Browser profiles")}
        description={
          loading ? tr("Loading…") : trn(profiles.length, "{n} profile · {runningCount} running", "{n} profiles · {runningCount} running", { runningCount })
        }
        actions={
          <>
            {(runningCount > 0 || windowSync) && (
              <button onClick={() => setShowWindows(true)} className={cn(btn.secondary, "relative")} title={tr("Arrange the open windows, synchronizer")}>
                <LayoutGrid size={16} /> {tr("Windows")}
                {windowSync && (
                  <span className="absolute -right-1.5 -top-1.5 rounded-full bg-primary px-1.5 text-[10px] font-semibold leading-4 text-primary-foreground">{tr("Sync")}</span>
                )}
              </button>
            )}
            <button onClick={() => setShowTransfers(true)} className={cn(btn.secondary, "relative")} title={tr("Profiles moving between accounts")}>
              <ArrowRightLeft size={16} /> {tr("Transfers")}
              {transfersWaiting > 0 && (
                <span className="absolute -right-1.5 -top-1.5 rounded-full bg-primary px-1.5 text-[10px] font-semibold leading-4 text-primary-foreground">
                  {transfersWaiting}
                </span>
              )}
            </button>
            {can.edit && (
              <>
                <QuickProfileButton />
                <button onClick={() => setImporting(true)} className={btn.secondary} title={tr("Import a .dicelogin file, or profiles from another tool")}>
                  <FileUp size={16} /> {tr("Import")}
                </button>
                <button onClick={() => setCreatingMany(true)} className={btn.secondary}>
                  <Layers3 size={16} /> {tr("Create many")}
                </button>
                <Link href="/dashboard/new-profiles" className={btn.primary}>
                  <Plus size={16} /> {tr("New profile")}
                </Link>
              </>
            )}
          </>
        }
      />

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <div className="flex h-9 min-w-56 flex-1 items-center gap-2 rounded-md border border-input bg-card px-3 focus-within:border-foreground/40 focus-within:ring-3 focus-within:ring-foreground/[0.06] sm:max-w-80">
            <Search size={16} className="text-subtle-foreground" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder={tr("Search name, ID, proxy, platform…")}
              className="h-full w-full bg-transparent text-sm outline-none placeholder:text-subtle-foreground"
            />
          </div>

          <div role="tablist" className="flex h-9 items-center gap-0.5 rounded-md bg-muted p-0.5">
            {(["all", "running", "starred"] as const).map((s) => (
              <button
                key={s}
                role="tab"
                aria-selected={statusFilter === s}
                onClick={() => {
                  setStatusFilter(s);
                  setPage(1);
                }}
                className={cn(
                  "h-8 rounded-sm px-3 text-sm font-medium transition-colors",
                  statusFilter === s ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {s === "all" ? tr("All") : s === "starred" ? tr("Favourites") : tr("Running{value}", { value: runningCount ? ` · ${runningCount}` : "" })}
              </button>
            ))}
          </div>

          <Select
            aria-label={tr("Filter by operating system")}
            value={osFilter}
            onChange={(v) => {
              setOsFilter(v);
              setPage(1);
            }}
            className="w-auto min-w-36"
            options={[{ value: "all", label: tr("All systems") }, ...Object.entries(OS_META).map(([v, m]) => ({ value: v, label: m.label }))]}
          />

          <Select
            aria-label={tr("Filter by group")}
            value={groupMissing ? "all" : groupFilter}
            onChange={(v) => {
              setGroupFilter(v);
              setPage(1);
            }}
            className="w-auto min-w-36 max-w-56"
            options={[
              { value: "all", label: tr("All groups") },
              { value: "none", label: tr("No group") },
              ...groups.map((g) => ({ value: g.id, label: g.name })),
            ]}
          />

          {statuses.length > 0 && (
            <Select
              aria-label={tr("Filter by status")}
              value={stateFilter === "none" || statuses.some((s) => s.id === stateFilter) ? stateFilter : "all"}
              onChange={(v) => {
                setStateFilter(v);
                setPage(1);
              }}
              className="w-auto min-w-32 max-w-52"
              options={[{ value: "all", label: tr("All statuses") }, { value: "none", label: tr("No status") }, ...statuses.map((s) => ({ value: s.id, label: s.name }))]}
            />
          )}

          {allTags.length > 0 && (
            <Select
              aria-label={tr("Filter by tag")}
              value={tagFilter}
              onChange={(v) => {
                setTagFilter(v);
                setPage(1);
              }}
              className="w-auto min-w-32 max-w-52"
              options={[{ value: "all", label: tr("All tags") }, ...allTags.map((t) => ({ value: t, label: t }))]}
            />
          )}

          <button onClick={load} disabled={loading} className={cn(btn.icon, "ml-auto")} title={tr("Refresh")}>
            <RefreshCw size={16} className={cn(loading && "animate-spin")} />
          </button>
        </div>

        {/* Selection bar */}
        {selected.size > 0 && (
          <div className="flex items-center gap-3 border-b border-border bg-primary-soft px-4 py-2 text-sm">
            <span className="font-medium text-foreground">{tr("{n} selected", { n: selected.size })}</span>
            <button onClick={openSelected} className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline">
              <Play size={14} /> {tr("Open selected")}
            </button>
            <button onClick={() => setRunIds({ ids: [...selected] })} className="inline-flex items-center gap-1.5 font-medium text-foreground hover:underline">
              <Workflow size={14} /> {tr("Run…")}
            </button>
            <button onClick={() => setRunIds({ ids: [...selected], kind: "cookies" })} className="inline-flex items-center gap-1.5 font-medium text-foreground hover:underline">
              <Cookie size={14} /> {tr("Cookie Robot")}
            </button>
            {window.dicelogin?.storage && (
              <button
                onClick={() => void clearSelectedCache()}
                disabled={clearingCache}
                title={tr("Frees space on this computer. Cookies, sign-ins and history stay.")}
                className="inline-flex items-center gap-1.5 font-medium text-foreground hover:underline disabled:opacity-60"
              >
                <Eraser size={14} /> {clearingCache ? tr("Clearing…") : tr("Clear cache")}
              </button>
            )}
            {can.edit && (
              <>
                <button
                  onClick={() => setOrganizeIds([...selected])}
                  className="inline-flex items-center gap-1.5 font-medium text-foreground hover:underline"
                >
                  <Tags size={14} /> {tr("Group, status & tags")}
                </button>
                <button
                  onClick={() => setEditIds([...selected])}
                  className="inline-flex items-center gap-1.5 font-medium text-foreground hover:underline"
                >
                  <SlidersHorizontal size={14} /> {tr("Edit settings")}
                </button>
                <button
                  onClick={() => setBulkCookiesIds([...selected])}
                  className="inline-flex items-center gap-1.5 font-medium text-foreground hover:underline"
                >
                  <Cookie size={14} /> {tr("Cookies")}
                </button>
                {can.export && (
                  <button
                    onClick={() => setExportIds([...selected])}
                    className="inline-flex items-center gap-1.5 font-medium text-foreground hover:underline"
                  >
                    <FileDown size={14} /> {tr("Export")}
                  </button>
                )}
                {can.manage && can.export && (
                  <button
                    onClick={() => askTransfer([...selected])}
                    className="inline-flex items-center gap-1.5 font-medium text-foreground hover:underline"
                  >
                    <Send size={14} /> {tr("Transfer")}
                  </button>
                )}
                {can.delete && (
                  <button
                    onClick={() => askDelete([...selected])}
                    className="inline-flex items-center gap-1.5 font-medium text-destructive hover:underline"
                  >
                    <Trash2 size={14} /> {tr("Delete selected")}
                  </button>
                )}
              </>
            )}
            {allOnPageSelected && !allFilteredSelected && (
              <button
                onClick={() => setSelected(new Set(filtered.map((p) => p.id)))}
                className="font-medium text-primary hover:underline"
              >
                {tr("Select all {count}", { count: filtered.length })}
              </button>
            )}
            <button onClick={() => setSelected(new Set())} className="ml-auto text-muted-foreground hover:text-foreground">
              {tr("Clear")}
            </button>
          </div>
        )}

        {/* Body */}
        {loading ? (
          <SkeletonRows />
        ) : loadError ? (
          <EmptyState
            icon={TriangleAlert}
            title={tr("Profiles could not be loaded")}
            description={loadError}
            action={
              <button onClick={load} className={btn.secondary}>
                <RefreshCw size={16} /> {tr("Try again")}
              </button>
            }
          />
        ) : profiles.length === 0 ? (
          <EmptyState
            icon={AppWindow}
            title={tr("No profiles yet")}
            description={tr("Each profile is a separate browser with its own cookies, storage and proxy.")}
            action={
              can.edit && (
                <Link href="/dashboard/new-profiles" className={btn.primary}>
                  <Plus size={16} /> {tr("Create your first profile")}
                </Link>
              )
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState icon={Search} title={tr("No matching profiles")} description={tr("Try a different search or filter.")} />
        ) : (
          <div className="custom-scrollbar @container overflow-x-auto">
            <table className="w-full min-w-[1140px] @max-6xl:min-w-[980px] @max-5xl:min-w-[860px] @max-4xl:min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/60 text-left text-xs font-medium text-muted-foreground">
                  <th className="w-10 px-4 py-2.5">
                    <input
                      type="checkbox"
                      aria-label={tr("Select all on this page")}
                      checked={allOnPageSelected}
                      onChange={togglePage}
                      className="size-4 rounded-sm accent-primary"
                    />
                  </th>
                  <th className="w-12 py-2.5 pr-3 @max-4xl:hidden">#</th>
                  <th className="py-2.5 pr-3">{tr("Profile")}</th>
                  <th className="py-2.5 pr-3">{tr("Status")}</th>
                  <th className="py-2.5 pr-3 @max-4xl:hidden">{tr("Group")}</th>
                  <th className="py-2.5 pr-3">{tr("Environment")}</th>
                  <th className="py-2.5 pr-3">{tr("Proxy")}</th>
                  <th className="py-2.5 pr-3 @max-6xl:hidden">{tr("Platforms")}</th>
                  <th className="py-2.5 pr-3 @max-6xl:hidden">{tr("Remark")}</th>
                  <th className="py-2.5 pr-3 @max-5xl:hidden">{tr("Last opened")}</th>
                  <th className="w-40 py-2.5 pr-4 text-right">{tr("Browser")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p, i) => {
                  const state = run[p.id] ?? "idle";
                  const os = OS_META[p.os] ?? { label: p.os, icon: FaWindows };
                  const OsIcon = os.icon;
                  return (
                    <tr
                      key={p.id}
                      className={cn(
                        "border-b border-border last:border-0 transition-colors hover:bg-accent/60",
                        selected.has(p.id) && "bg-primary-soft/60",
                      )}
                    >
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label={tr("Select {name}", { name: p.name || tr("profile") })}
                          checked={selected.has(p.id)}
                          onChange={() => toggleRow(p.id)}
                          className="size-4 rounded-sm accent-primary"
                        />
                      </td>
                      <td className="py-3 pr-3 text-muted-foreground tabular-nums @max-4xl:hidden">
                        {p.quick ? "—" : p.number || firstRow + i + 1}
                      </td>
                      <td className="py-3 pr-3">
                        <p className="flex items-center gap-1.5 font-medium text-foreground">
                          {!p.quick && (
                            <button
                              onClick={() => void change(p, { status: p.status, favorite: !p.favorite }, () => setFavorite(p.id, !p.favorite))}
                              aria-pressed={!!p.favorite}
                              aria-label={tr("Favourite: {name}", { name: p.name || tr("Untitled profile") })}
                              title={p.favorite ? tr("Remove from favourites") : tr("Add to favourites (shown first)")}
                              className={cn("-ml-0.5 p-0.5", p.favorite ? "text-warning" : "text-subtle-foreground/60 hover:text-warning")}
                            >
                              <Star size={14} fill={p.favorite ? "currentColor" : "none"} />
                            </button>
                          )}
                          {p.name || tr("Untitled profile")}
                          {p.quick && (
                            <span
                              className="inline-flex items-center gap-1 rounded-sm bg-warning/15 px-1.5 py-0.5 text-[11px] font-medium text-warning"
                              title={tr("Everything in it is deleted when it closes")}
                            >
                              <Zap size={10} /> {tr("Temporary")}
                            </span>
                          )}
                          {p.hasPin && <Lock size={12} className="text-muted-foreground" aria-label={tr("Protected with a PIN")} />}
                        </p>
                        <button
                          onClick={() => copyId(p.id)}
                          title={tr("Copy profile ID")}
                          className="mt-0.5 inline-flex items-center gap-1 font-mono text-xs text-subtle-foreground hover:text-foreground"
                        >
                          {p.id.slice(0, 10)}
                          {copiedId === p.id ? <Check size={12} className="text-success" /> : <Copy size={12} />}
                        </button>
                        {p.tags?.length > 0 && (
                          <div className="mt-1 flex max-w-56 flex-wrap gap-1">
                            {p.tags.slice(0, 3).map((t) => (
                              <button
                                key={t}
                                onClick={() => {
                                  setTagFilter(t);
                                  setPage(1);
                                }}
                                title={tr("Show profiles tagged \"{t}\"", { t })}
                                className="rounded-sm bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                              >
                                {t}
                              </button>
                            ))}
                            {p.tags.length > 3 && (
                              <span className="text-[11px] text-subtle-foreground" title={p.tags.slice(3).join(", ")}>
                                +{p.tags.length - 3}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        <StatusPicker
                          value={p.status ?? null}
                          statuses={statuses}
                          canEdit={can.edit && !p.quick}
                          profileName={p.name || tr("Untitled profile")}
                          onChange={(status) => void change(p, { status, favorite: p.favorite }, () => bulkUpdateProfiles([p.id], { statusId: status?.id ?? null }))}
                          onManage={can.manage ? () => setEditingStatuses(true) : undefined}
                        />
                      </td>
                      <td className="py-3 pr-3 @max-4xl:hidden">
                        {p.group ? (
                          <span className="inline-flex max-w-40 items-center gap-1.5 text-foreground">
                            <span className={cn("size-2 shrink-0 rounded-full", groupDot(p.group.color))} />
                            <span className="truncate" title={p.group.name}>
                              {p.group.name}
                            </span>
                          </span>
                        ) : (
                          <span className="text-subtle-foreground">—</span>
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2 whitespace-nowrap text-foreground">
                          <EngineIcon engine={p.browserType} size={16} />
                          <span>
                            {engineName(p.browserType)} {p.browserVersion}
                          </span>
                          <span className="text-border">|</span>
                          <OsIcon size={13} className="text-muted-foreground" />
                          <span className="text-muted-foreground">{os.label}</span>
                        </div>
                      </td>
                      <td className="py-3 pr-3 text-muted-foreground">
                        {p.proxy?.host ? (
                          <span className="inline-flex items-center gap-1.5 font-mono text-xs text-foreground">
                            <ArrowLeftRight size={12} className="text-subtle-foreground" />
                            {p.proxy.type.toUpperCase()} {p.proxy.host}:{p.proxy.port}
                          </span>
                        ) : (
                          <span className="text-xs">{tr("Direct")}</span>
                        )}
                      </td>
                      <td className="py-3 pr-3 @max-6xl:hidden">
                        {p.platforms.length ? (
                          <div className="flex flex-wrap gap-1">
                            {p.platforms.slice(0, 2).map((pl) => (
                              <span key={pl.id} className="rounded-sm bg-muted px-1.5 py-0.5 text-xs text-foreground">
                                {pl.platformKey}
                              </span>
                            ))}
                            {p.platforms.length > 2 && (
                              <span className="text-xs text-muted-foreground">+{p.platforms.length - 2}</span>
                            )}
                          </div>
                        ) : (
                          <span className="text-subtle-foreground">—</span>
                        )}
                      </td>
                      <td className="max-w-48 truncate py-3 pr-3 text-muted-foreground @max-6xl:hidden" title={p.remark ?? ""}>
                        {p.remark || <span className="text-subtle-foreground">—</span>}
                      </td>
                      <td className="py-3 pr-3 text-xs text-muted-foreground tabular-nums @max-5xl:hidden">
                        <span title={tr("Created {value}", { value: new Date(p.createdAt).toLocaleString() })}>
                          {p.lastOpenedAt ? timeAgo(p.lastOpenedAt) : tr("Never")}
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex items-center justify-end gap-2">
                          {state === "running" && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
                              <span className="size-1.5 rounded-full bg-success" /> {tr("Running")}
                              {headless[p.id] && <span className="font-normal text-muted-foreground">{tr("(headless)")}</span>}
                              {traffic[p.id] != null && (
                                <span className="font-normal text-muted-foreground tabular-nums" title={tr("Data used through the proxy since the profile opened")}>
                                  · {formatBytes(traffic[p.id])}
                                </span>
                              )}
                              {resources[p.id] && (
                                <span
                                  className="font-normal text-muted-foreground tabular-nums"
                                  title={tr("CPU and memory of this profile's browser ({processes} processes)", { processes: resources[p.id].processes })}
                                >
                                  · {resources[p.id].cpu != null ? tr("{cpu}% CPU · ", { cpu: resources[p.id].cpu }) : ""}
                                  {formatBytes(resources[p.id].memory)}
                                </span>
                              )}
                            </span>
                          )}
                          {state === "idle" && p.lock && p.lock.deviceId !== myDeviceId && (
                            <span
                              className="inline-flex max-w-36 items-center gap-1.5 text-xs font-medium text-warning"
                              title={p.lock.userEmail ? tr("Opened by {email} on {deviceName} at {time}", { email: p.lock.userEmail, deviceName: p.lock.deviceName, time: new Date(p.lock.startedAt).toLocaleString() }) : tr("Opened on {deviceName} at {time}", { deviceName: p.lock.deviceName, time: new Date(p.lock.startedAt).toLocaleString() })}
                            >
                              <span className="size-1.5 shrink-0 rounded-full bg-warning" />
                              <span className="truncate">{tr("Open on {deviceName}", { deviceName: p.lock.deviceName })}</span>
                            </span>
                          )}
                          {state === "idle" && inTransfer.has(p.id) && (
                            <button
                              onClick={() => setShowTransfers(true)}
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-warning hover:underline"
                              title={tr("Waiting to move to another account. It can't be opened until the transfer is cancelled or declined.")}
                            >
                              <ArrowRightLeft size={12} /> {tr("Transferring")}
                            </button>
                          )}
                          <RunButton
                            state={state}
                            blocked={state === "idle" && inTransfer.has(p.id)}
                            onOpen={() => openProfile(p.id, { name: p.name })}
                            onStop={() => stopProfile(p.id)}
                          />
                          {can.edit && !p.quick && (
                            <RowMenu
                              disabled={state !== "idle"}
                              onEdit={() => router.push(`/dashboard/new-profiles?edit=${p.id}`)}
                              onDelete={can.delete ? () => askDelete([p.id]) : undefined}
                              onDuplicate={() => setDuplicateOf({ id: p.id, name: p.name })}
                              onTemplate={() => setTemplateOf({ profileId: p.id, name: p.name })}
                              onCookies={() => setCookiesOf({ id: p.id, name: p.name, browserType: p.browserType, hasPin: !!p.hasPin })}
                              onBackups={() => setBackupsOf({ id: p.id, name: p.name, browserType: p.browserType })}
                              onHistory={() => setHistoryOf({ id: p.id, name: p.name })}
                              onExport={can.export ? () => setExportIds([p.id]) : undefined}
                              onTransfer={can.manage && can.export ? () => askTransfer([p.id]) : undefined}
                              hasPin={!!p.hasPin}
                              onActivity={() => setActivityOf({ id: p.id, name: p.name })}
                              onPin={() => setPinOf({ id: p.id, name: p.name, hasPin: !!p.hasPin })}
                            />
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Footer / pagination */}
        {!loading && !loadError && <Pagination {...pager} className="text-xs" />}
      </div>
      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(o) => !o && setPendingDelete(null)}
        title={tr("Delete {value}?", { value: pendingDelete?.label ?? "" })}
        description={tr("The profile moves to Trash. You can restore it from there.")}
        confirmLabel={tr("Delete")}
        busy={deleting}
        onConfirm={confirmDelete}
      />
      <DuplicateDialog profile={duplicateOf} onClose={() => setDuplicateOf(null)} onDone={() => void load()} />
      <SaveTemplateDialog source={templateOf} onClose={() => setTemplateOf(null)} />
      {editingStatuses && <StatusesDialog statuses={statuses} onClose={() => setEditingStatuses(false)} onChanged={() => void load()} />}
      {runIds && <RunDialog profileIds={runIds.ids} initialKind={runIds.kind} onClose={() => setRunIds(null)} />}
      {activityOf && <ActivityDialog profile={activityOf} onClose={() => setActivityOf(null)} />}
      {pinOf && (
        <PinSettingsDialog
          profile={pinOf}
          onClose={() => setPinOf(null)}
          onChanged={(hasPin) => setProfiles((list) => list.map((x) => (x.id === pinOf.id ? { ...x, hasPin } : x)))}
        />
      )}
      {bulkCookiesIds && (
        <BulkCookiesDialog
          profiles={profiles.filter((p) => bulkCookiesIds.includes(p.id) && !p.quick).map((p) => ({ id: p.id, name: p.name, browserType: p.browserType, hasPin: !!p.hasPin }))}
          running={new Set(bulkCookiesIds.filter((id) => run[id] === "running"))}
          onClose={() => setBulkCookiesIds(null)}
        />
      )}
      {cookiesOf && <CookiesDialog profile={cookiesOf} running={run[cookiesOf.id] === "running"} onClose={() => setCookiesOf(null)} />}
      <BulkEditDialog
        ids={editIds}
        onClose={() => setEditIds(null)}
        onDone={() => {
          setSelected(new Set());
          void load();
        }}
      />
      {historyOf && (
        <HistoryDialog profile={historyOf} running={run[historyOf.id] === "running"} onClose={() => setHistoryOf(null)} onRestored={() => void load()} />
      )}
      <ExportFileDialog ids={exportIds} onClose={() => setExportIds(null)} />
      <SendToAccountDialog profiles={sendOf} onClose={() => setSendOf(null)} onSent={() => setSelected(new Set())} />
      <TransfersDialog open={showTransfers} onClose={() => setShowTransfers(false)} onChanged={() => void load()} />
      <ImportFileDialog
        open={importing}
        onClose={() => setImporting(false)}
        onDone={() => void load()}
        onOtherTool={() => {
          setImporting(false);
          setImportingSheet(true);
        }}
      />
      <ImportSheetDialog open={importingSheet} onClose={() => setImportingSheet(false)} onDone={() => void load()} />
      <WindowsDialog
        open={showWindows}
        profiles={profiles.filter((p) => run[p.id] === "running")}
        sync={windowSync}
        onClose={() => setShowWindows(false)}
      />
      {backupsOf && <BackupsDialog profile={backupsOf} running={run[backupsOf.id] === "running"} onClose={() => setBackupsOf(null)} />}
      <CreateManyDialog open={creatingMany} groups={groups} onClose={() => setCreatingMany(false)} onDone={() => void load()} />
      <OrganizeProfilesDialog
        ids={organizeIds}
        groups={groups}
        statuses={statuses}
        tagSuggestions={allTags}
        selectedTags={selectedTags}
        onOpenChange={(o) => !o && setOrganizeIds(null)}
        onDone={() => {
          setSelected(new Set());
          void load();
        }}
      />
    </div>
  );
}

/** Row ⋯ menu. Edit / Delete need the browser closed; the rest work while it runs. */
function RowMenu({
  disabled,
  onEdit,
  onDelete,
  onDuplicate,
  onTemplate,
  onCookies,
  onBackups,
  onHistory,
  onExport,
  onTransfer,
  hasPin,
  onPin,
  onActivity,
}: {
  onTransfer?: () => void;
  onActivity: () => void;
  hasPin: boolean;
  onPin: () => void;
  disabled: boolean;
  onEdit: () => void;
  onDelete?: () => void;
  onDuplicate: () => void;
  onTemplate: () => void;
  onCookies: () => void;
  onBackups: () => void;
  onHistory: () => void;
  onExport?: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={tr("More actions")}
          title={tr("More actions")}
          className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground data-[state=open]:bg-accent"
        >
          <MoreHorizontal size={16} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onSelect={onEdit} disabled={disabled}>
          <Pencil size={14} /> {tr("Edit")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onDuplicate}>
          <CopyPlus size={14} /> {tr("Duplicate")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onTemplate}>
          <LayoutTemplate size={14} /> {tr("Save as template")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onCookies}>
          <Cookie size={14} /> {tr("Cookies")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onBackups}>
          <CloudUpload size={14} /> {tr("Cloud backups")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onActivity}>
          <Activity size={14} /> {tr("Activity")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onHistory}>
          <History size={14} /> {tr("History")}
        </DropdownMenuItem>
        {onExport && (
          <DropdownMenuItem onSelect={onExport}>
            <FileDown size={14} /> {tr("Export to file")}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={onPin}>
          <KeyRound size={14} /> {hasPin ? tr("Change PIN") : tr("Protect with PIN")}
        </DropdownMenuItem>
        {onTransfer && (
          <DropdownMenuItem onSelect={onTransfer} disabled={disabled}>
            <Send size={14} /> {tr("Transfer to another account")}
          </DropdownMenuItem>
        )}
        {onDelete && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete} disabled={disabled}>
              <Trash2 size={14} /> {tr("Delete")}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const formatBytes = (n: number) =>
  n < 1024 ? `${n} B` : n < 1024 ** 2 ? `${(n / 1024).toFixed(0)} KB` : n < 1024 ** 3 ? `${(n / 1024 ** 2).toFixed(1)} MB` : `${(n / 1024 ** 3).toFixed(2)} GB`;

function RunButton({ state, blocked, onOpen, onStop }: { state: RunState; blocked?: boolean; onOpen: () => void; onStop: () => void }) {
  if (state === "starting" || state === "stopping") {
    return (
      <button disabled className="inline-flex h-8 w-20 items-center justify-center gap-1.5 rounded-md border border-border text-xs font-medium text-muted-foreground">
        <Loader2 size={13} className="animate-spin" />
        {state === "starting" ? tr("Starting") : tr("Stopping")}
      </button>
    );
  }
  if (state === "running") {
    return (
      <button
        onClick={onStop}
        className="inline-flex h-8 w-20 items-center justify-center gap-1.5 rounded-md border border-border bg-card text-xs font-medium text-foreground transition-colors hover:bg-accent"
      >
        <Square size={12} /> {tr("Stop")}
      </button>
    );
  }
  return (
    <button
      onClick={onOpen}
      disabled={blocked}
      className="inline-flex h-8 w-20 items-center justify-center gap-1.5 rounded-md bg-primary text-xs font-medium text-primary-foreground transition-colors hover:bg-primary-hover disabled:pointer-events-none disabled:opacity-50"
    >
      <Play size={12} /> {tr("Open")}
    </button>
  );
}

function SkeletonRows() {
  return (
    <div className="divide-y divide-border">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-4">
          <div className="size-4 animate-pulse rounded-sm bg-muted" />
          <div className="h-4 w-40 animate-pulse rounded bg-muted" />
          <div className="h-4 w-28 animate-pulse rounded bg-muted" />
          <div className="h-4 w-24 animate-pulse rounded bg-muted" />
          <div className="ml-auto h-8 w-20 animate-pulse rounded-md bg-muted" />
        </div>
      ))}
    </div>
  );
}
