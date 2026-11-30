"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AxiosError } from "axios";
import {
  ArrowLeftRight,
  Check,
  ChevronLeft,
  ChevronRight,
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
} from "lucide-react";
import { FaAndroid, FaApple, FaLinux, FaWindows } from "react-icons/fa";
import api from "@/lib/api";
import { cn } from "@/lib/utils";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import { btn } from "@/components/common/buttons";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import toast from "react-hot-toast";
import { useRouter, useSearchParams } from "next/navigation";
import { useRunStore, type RunState } from "@/store/runStore";
import { engineName } from "@/constants/engines";
import EngineIcon from "@/components/brand/EngineIcon";
import OrganizeProfilesDialog from "@/features/groups/components/OrganizeProfilesDialog";
import { groupDot, listGroups, type ProfileGroup } from "@/services/group.service";
import { useCan } from "@/store/workspaceStore";

// ─── Types (GET /api/profiles) ───────────────────────────────
type Profile = {
  id: string;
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
};


const PAGE_SIZE = 20;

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
  if (min < 1) return "Just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d} day${d === 1 ? "" : "s"} ago`;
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
  const openProfile = useRunStore((s) => s.open);
  const stopProfile = useRunStore((s) => s.stop);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [osFilter, setOsFilter] = useState("all");
  const searchParams = useSearchParams();
  // "all" | "none" (No group) | group id — Groups page-এর "View profiles" থেকে ?group=
  const [groupFilter, setGroupFilter] = useState(() => searchParams.get("group") || "all");
  const [tagFilter, setTagFilter] = useState("all");
  const [groups, setGroups] = useState<ProfileGroup[]>([]);
  const [organizeIds, setOrganizeIds] = useState<string[] | null>(null);
  const [myDeviceId, setMyDeviceId] = useState<string | null>(null);
  const can = useCan();

  useEffect(() => {
    void window.dicelogin?.app?.device?.().then((d) => setMyDeviceId(d?.id ?? null));
  }, []);
  const [statusFilter, setStatusFilter] = useState<"all" | "running">("all");
  const [page, setPage] = useState(1);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [{ data }, g] = await Promise.all([api.get("/profiles"), listGroups().catch(() => null)]);
      setProfiles(data.profiles ?? []);
      if (g) setGroups(g.groups);
    } catch (err) {
      setLoadError(errorMessage(err, "Could not load profiles."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // initial fetch; load() নিজেই state set করে
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  // ─── Derived list ──────────────────────────────────────────
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return profiles.filter((p) => {
      if (osFilter !== "all" && p.os !== osFilter) return false;
      if (groupFilter === "none" && p.groupId) return false;
      if (groupFilter !== "all" && groupFilter !== "none" && p.groupId !== groupFilter) return false;
      if (tagFilter !== "all" && !p.tags?.some((t) => t.toLowerCase() === tagFilter.toLowerCase())) return false;
      if (statusFilter === "running" && run[p.id] !== "running") return false;
      if (!q) return true;
      return [p.name, p.id, p.remark, p.proxy?.host, p.group?.name, ...(p.tags ?? []), ...p.platforms.map((x) => x.platformKey)]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [profiles, query, osFilter, groupFilter, tagFilter, statusFilter, run]);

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

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const runningCount = Object.values(run).filter((s) => s === "running").length;
  const allOnPageSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));

  // ─── Actions ───────────────────────────────────────────────
  const openSelected = async () => {
    const ids = [...selected].filter((id) => (run[id] ?? "idle") === "idle");
    for (const id of ids) await openProfile(id);
    setSelected(new Set());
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
      toast.error("Stop the running browser first.");
      return;
    }
    const one = profiles.find((p) => p.id === ids[0]);
    setPendingDelete({
      ids,
      label: ids.length === 1 ? `"${one?.name || "Untitled profile"}"` : `${ids.length} profiles`,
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
      toast.success(ids.length === 1 ? "Profile deleted" : `${ids.length} profiles deleted`);
      setPendingDelete(null);
    } catch (err) {
      toast.error(errorMessage(err, "Could not delete."));
    } finally {
      setDeleting(false);
    }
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
        title="Browser profiles"
        description={
          loading ? "Loading…" : `${profiles.length} profile${profiles.length === 1 ? "" : "s"} · ${runningCount} running`
        }
        actions={
          can.edit && (
            <Link href="/dashboard/new-profiles" className={btn.primary}>
              <Plus size={16} /> New profile
            </Link>
          )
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
              placeholder="Search name, ID, proxy, platform…"
              className="h-full w-full bg-transparent text-sm outline-none placeholder:text-subtle-foreground"
            />
          </div>

          <div role="tablist" className="flex h-9 items-center gap-0.5 rounded-md bg-muted p-0.5">
            {(["all", "running"] as const).map((s) => (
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
                {s === "all" ? "All" : `Running${runningCount ? ` · ${runningCount}` : ""}`}
              </button>
            ))}
          </div>

          <select
            value={osFilter}
            onChange={(e) => {
              setOsFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by operating system"
            className="h-9 rounded-md border border-input bg-card px-2.5 text-sm text-foreground outline-none focus:border-primary"
          >
            <option value="all">All systems</option>
            {Object.entries(OS_META).map(([v, m]) => (
              <option key={v} value={v}>
                {m.label}
              </option>
            ))}
          </select>

          <select
            value={groupMissing ? "all" : groupFilter}
            onChange={(e) => {
              setGroupFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by group"
            className="h-9 max-w-48 rounded-md border border-input bg-card px-2.5 text-sm text-foreground outline-none focus:border-foreground/40"
          >
            <option value="all">All groups</option>
            <option value="none">No group</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>

          {allTags.length > 0 && (
            <select
              value={tagFilter}
              onChange={(e) => {
                setTagFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by tag"
              className="h-9 max-w-44 rounded-md border border-input bg-card px-2.5 text-sm text-foreground outline-none focus:border-foreground/40"
            >
              <option value="all">All tags</option>
              {allTags.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          )}

          <button onClick={load} disabled={loading} className={cn(btn.icon, "ml-auto")} title="Refresh">
            <RefreshCw size={16} className={cn(loading && "animate-spin")} />
          </button>
        </div>

        {/* Selection bar */}
        {selected.size > 0 && (
          <div className="flex items-center gap-3 border-b border-border bg-primary-soft px-4 py-2 text-sm">
            <span className="font-medium text-foreground">{selected.size} selected</span>
            <button onClick={openSelected} className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline">
              <Play size={14} /> Open selected
            </button>
            {can.edit && (
              <>
                <button
                  onClick={() => setOrganizeIds([...selected])}
                  className="inline-flex items-center gap-1.5 font-medium text-foreground hover:underline"
                >
                  <Tags size={14} /> Group & tags
                </button>
                <button
                  onClick={() => askDelete([...selected])}
                  className="inline-flex items-center gap-1.5 font-medium text-destructive hover:underline"
                >
                  <Trash2 size={14} /> Delete selected
                </button>
              </>
            )}
            <button onClick={() => setSelected(new Set())} className="ml-auto text-muted-foreground hover:text-foreground">
              Clear
            </button>
          </div>
        )}

        {/* Body */}
        {loading ? (
          <SkeletonRows />
        ) : loadError ? (
          <EmptyState
            icon={TriangleAlert}
            title="Profiles could not be loaded"
            description={loadError}
            action={
              <button onClick={load} className={btn.secondary}>
                <RefreshCw size={16} /> Try again
              </button>
            }
          />
        ) : profiles.length === 0 ? (
          <EmptyState
            icon={AppWindow}
            title="No profiles yet"
            description="Each profile is a separate browser with its own cookies, storage and proxy."
            action={
              can.edit && (
                <Link href="/dashboard/new-profiles" className={btn.primary}>
                  <Plus size={16} /> Create your first profile
                </Link>
              )
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState icon={Search} title="No matching profiles" description="Try a different search or filter." />
        ) : (
          <div className="custom-scrollbar overflow-x-auto">
            <table className="w-full min-w-[1040px] text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/60 text-left text-xs font-medium text-muted-foreground">
                  <th className="w-10 px-4 py-2.5">
                    <input
                      type="checkbox"
                      aria-label="Select all on this page"
                      checked={allOnPageSelected}
                      onChange={togglePage}
                      className="size-4 rounded-sm accent-primary"
                    />
                  </th>
                  <th className="w-12 py-2.5 pr-3">#</th>
                  <th className="py-2.5 pr-3">Profile</th>
                  <th className="py-2.5 pr-3">Group</th>
                  <th className="py-2.5 pr-3">Environment</th>
                  <th className="py-2.5 pr-3">Proxy</th>
                  <th className="py-2.5 pr-3">Platforms</th>
                  <th className="py-2.5 pr-3">Remark</th>
                  <th className="py-2.5 pr-3">Last opened</th>
                  <th className="w-40 py-2.5 pr-4 text-right">Status</th>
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
                          aria-label={`Select ${p.name || "profile"}`}
                          checked={selected.has(p.id)}
                          onChange={() => toggleRow(p.id)}
                          className="size-4 rounded-sm accent-primary"
                        />
                      </td>
                      <td className="py-3 pr-3 text-muted-foreground tabular-nums">
                        {(currentPage - 1) * PAGE_SIZE + i + 1}
                      </td>
                      <td className="py-3 pr-3">
                        <p className="font-medium text-foreground">{p.name || "Untitled profile"}</p>
                        <button
                          onClick={() => copyId(p.id)}
                          title="Copy profile ID"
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
                                title={`Show profiles tagged "${t}"`}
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
                          <span className="text-xs">Direct</span>
                        )}
                      </td>
                      <td className="py-3 pr-3">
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
                      <td className="max-w-48 truncate py-3 pr-3 text-muted-foreground" title={p.remark ?? ""}>
                        {p.remark || <span className="text-subtle-foreground">—</span>}
                      </td>
                      <td className="py-3 pr-3 text-xs text-muted-foreground tabular-nums">
                        <span title={`Created ${new Date(p.createdAt).toLocaleString()}`}>
                          {p.lastOpenedAt ? timeAgo(p.lastOpenedAt) : "Never"}
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex items-center justify-end gap-2">
                          {state === "running" && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success">
                              <span className="size-1.5 rounded-full bg-success" /> Running
                            </span>
                          )}
                          {state === "idle" && p.lock && p.lock.deviceId !== myDeviceId && (
                            <span
                              className="inline-flex max-w-36 items-center gap-1.5 text-xs font-medium text-warning"
                              title={`Opened${p.lock.userEmail ? ` by ${p.lock.userEmail}` : ""} on ${p.lock.deviceName} at ${new Date(p.lock.startedAt).toLocaleString()}`}
                            >
                              <span className="size-1.5 shrink-0 rounded-full bg-warning" />
                              <span className="truncate">Open on {p.lock.deviceName}</span>
                            </span>
                          )}
                          <RunButton
                            state={state}
                            onOpen={() => openProfile(p.id)}
                            onStop={() => stopProfile(p.id)}
                          />
                          {can.edit && (
                            <RowMenu
                              disabled={state !== "idle"}
                              onEdit={() => router.push(`/dashboard/new-profiles?edit=${p.id}`)}
                              onDelete={() => askDelete([p.id])}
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
        {!loading && !loadError && filtered.length > 0 && (
          <div className="flex items-center justify-between border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
            <span>
              {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filtered.length)} of{" "}
              {filtered.length}
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setPage(currentPage - 1)}
                disabled={currentPage === 1}
                className="inline-flex size-7 items-center justify-center rounded-md hover:bg-accent disabled:opacity-40"
                aria-label="Previous page"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="px-2 tabular-nums">
                {currentPage} / {pageCount}
              </span>
              <button
                onClick={() => setPage(currentPage + 1)}
                disabled={currentPage === pageCount}
                className="inline-flex size-7 items-center justify-center rounded-md hover:bg-accent disabled:opacity-40"
                aria-label="Next page"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(o) => !o && setPendingDelete(null)}
        title={`Delete ${pendingDelete?.label ?? ""}?`}
        description="The profile moves to Trash. You can restore it from there."
        confirmLabel="Delete"
        busy={deleting}
        onConfirm={confirmDelete}
      />
      <OrganizeProfilesDialog
        ids={organizeIds}
        groups={groups}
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

/** Row-এর ⋯ menu: Edit / Delete (চলমান profile-এ বন্ধ) */
function RowMenu({ disabled, onEdit, onDelete }: { disabled: boolean; onEdit: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOpen(false)}>
      <button
        type="button"
        aria-label="More actions"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        title={disabled ? "Stop the browser to edit or delete" : "More actions"}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-40"
      >
        <MoreHorizontal size={16} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-20 mt-1 w-36 rounded-lg border border-border bg-popover p-1 shadow-lg">
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onEdit();
            }}
            className="flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-sm text-foreground hover:bg-accent"
          >
            <Pencil size={14} className="text-muted-foreground" /> Edit
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onDelete();
            }}
            className="flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-sm text-destructive hover:bg-destructive/10"
          >
            <Trash2 size={14} /> Delete
          </button>
        </div>
      )}
    </div>
  );
}

function RunButton({ state, onOpen, onStop }: { state: RunState; onOpen: () => void; onStop: () => void }) {
  if (state === "starting" || state === "stopping") {
    return (
      <button disabled className="inline-flex h-8 w-20 items-center justify-center gap-1.5 rounded-md border border-border text-xs font-medium text-muted-foreground">
        <Loader2 size={13} className="animate-spin" />
        {state === "starting" ? "Starting" : "Stopping"}
      </button>
    );
  }
  if (state === "running") {
    return (
      <button
        onClick={onStop}
        className="inline-flex h-8 w-20 items-center justify-center gap-1.5 rounded-md border border-border bg-card text-xs font-medium text-foreground transition-colors hover:bg-accent"
      >
        <Square size={12} /> Stop
      </button>
    );
  }
  return (
    <button
      onClick={onOpen}
      className="inline-flex h-8 w-20 items-center justify-center gap-1.5 rounded-md bg-primary text-xs font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
    >
      <Play size={12} /> Open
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
