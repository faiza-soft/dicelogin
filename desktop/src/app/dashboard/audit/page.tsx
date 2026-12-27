"use client";

import Pagination, { PER_PAGE_OPTIONS } from "@/components/common/Pagination";

import { useCallback, useEffect, useState } from "react";
import { AxiosError } from "axios";
import {
  AppWindow,
  Folder,
  Globe,
  Loader2,
  RefreshCw,
  Puzzle,
  ScrollText,
  Search,
  TriangleAlert,
  Users,
  type LucideIcon,
} from "lucide-react";
import api from "@/lib/api";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import { btn } from "@/components/common/buttons";
import { Select, inputClass } from "@/features/dashboard/components/newProfile/fields";
import { cn } from "@/lib/utils";
import { useCan } from "@/store/workspaceStore";

type AuditItem = {
  id: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetName: string;
  details: Record<string, unknown> | null;
  ip: string | null;
  createdAt: string;
};

const CATEGORIES = [
  { value: "all", label: "All activity" },
  { value: "profile", label: "Profiles" },
  { value: "group", label: "Groups" },
  { value: "proxy", label: "Proxies" },
  { value: "member", label: "Members" },
  { value: "team", label: "Joined / left" },
  { value: "extension", label: "Extensions" },
];

const ICON: Record<string, LucideIcon> = { profile: AppWindow, group: Folder, proxy: Globe, member: Users, team: Users, extension: Puzzle };

const VERB: Record<string, string> = {
  "profile.create": "created profile",
  "profile.update": "edited profile",
  "profile.organize": "changed group / tags of",
  "profile.delete": "moved to trash",
  "profile.restore": "restored",
  "profile.purge": "deleted forever",
  "profile.open": "opened",
  "profile.takeover": "took over",
  "status.create": "created status",
  "status.update": "edited status",
  "status.delete": "deleted status",
  "group.create": "created group",
  "group.update": "edited group",
  "group.delete": "deleted group",
  "proxy.create": "added proxy",
  "proxy.update": "edited proxy",
  "proxy.import": "imported",
  "proxy.assign": "used proxy",
  "proxy.delete": "deleted",
  "member.invite": "invited",
  "member.update": "changed access of",
  "member.remove": "removed",
  "team.join": "joined the team",
  "team.leave": "left the team",
  "team.settings": "changed the allowed IP addresses",
  "extension.add": "added extension",
  "extension.update": "changed extension",
  "extension.remove": "removed extension",
};

const ROLE: Record<string, string> = { ADMIN: "Admin", MANAGER: "Manager", MEMBER: "Member" };

/** details → ছোট এক লাইন (secret কখনো আসে না) */
const describe = (it: AuditItem) => {
  const d = it.details ?? {};
  const parts: string[] = [];
  if (typeof d.device === "string") parts.push(it.action === "profile.takeover" ? `on ${d.device}` : `on ${d.device}`);
  if (typeof d.from === "string") parts.push(`from ${d.from}${typeof d.fromUser === "string" ? ` (${d.fromUser})` : ""}`);
  if (typeof d.renamedFrom === "string") parts.push(`was “${d.renamedFrom}”`);
  if (d.cookies === "imported") parts.push("imported cookies");
  if (d.cookies === "removed") parts.push("removed cookies");
  if (Array.isArray(d.addTags) && d.addTags.length) parts.push(`+ tags ${d.addTags.join(", ")}`);
  if (Array.isArray(d.removeTags) && d.removeTags.length) parts.push(`− tags ${d.removeTags.join(", ")}`);
  if (d.group === "changed") parts.push("moved to another group");
  if (d.group === "removed") parts.push("removed from group");
  if (typeof d.profiles === "number") parts.push(`in ${d.profiles} profile${d.profiles === 1 ? "" : "s"}`);
  if (typeof d.role === "string" && ROLE[d.role]) parts.push(`as ${ROLE[d.role]}`);
  if (Array.isArray(d.groups)) parts.push(d.groups.length ? `groups: ${d.groups.join(", ")}` : "no groups");
  if (typeof d.profileLimit === "number") parts.push(`up to ${d.profileLimit} profile${d.profileLimit === 1 ? "" : "s"}`);
  if (Array.isArray(d.allowedIps)) parts.push(d.allowedIps.length ? d.allowedIps.join(", ") : "any address");
  if (typeof d.in === "string") parts.push(`in ${d.in}`);
  if (d.enabled === false) parts.push("turned off");
  if (Array.isArray(d.names) && d.names.length) parts.push(d.names.join(", "));
  return parts.join(" · ");
};

const dayLabel = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
};

const errorMessage = (err: unknown, fallback: string) =>
  (err as AxiosError<{ message?: string }>).response?.data?.message || fallback;

export default function AuditPage() {
  const can = useCan();
  const [items, setItems] = useState<AuditItem[]>([]);
  const [paging, setPaging] = useState({ total: 0, pages: 1 });
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(() => {
    const n = Number(localStorage.getItem("dicelogin-per-page:audit"));
    return (PER_PAGE_OPTIONS as readonly number[]).includes(n) ? n : 50;
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState("all");
  const [actor, setActor] = useState("all");
  const [actors, setActors] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [q, setQ] = useState("");

  // লেখা থামার পরে খোঁজা
  useEffect(() => {
    const t = setTimeout(() => setQ(query.trim()), 350);
    return () => clearTimeout(t);
  }, [query]);

  // new filters → first page
  const filterKey = `${category}|${actor}|${q}`;
  const [lastFilter, setLastFilter] = useState(filterKey);
  if (filterKey !== lastFilter) {
    setLastFilter(filterKey);
    setPage(1);
  }

  const fetchPage = useCallback(async () => {
    const params = new URLSearchParams({ page: String(page), perPage: String(perPage) });
    if (category !== "all") params.set("category", category);
    if (actor !== "all") params.set("actor", actor);
    if (q) params.set("q", q);
    const { data } = await api.get(`/audit?${params}`);
    return data as { items: AuditItem[]; total: number; pages: number };
  }, [category, actor, q, page, perPage]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const page = await fetchPage();
      setItems(page.items);
      setPaging({ total: page.total, pages: page.pages });
    } catch (err) {
      setError(errorMessage(err, "Could not load the activity."));
    } finally {
      setLoading(false);
    }
  }, [fetchPage]);

  useEffect(() => {
    if (!can.manage) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load, can.manage]);

  useEffect(() => {
    if (!can.manage) return;
    void api
      .get("/audit/actors")
      .then(({ data }) => setActors(data.actors ?? []))
      .catch(() => undefined);
  }, [can.manage]);

  if (!can.manage) {
    return (
      <div className="rounded-lg border border-border bg-card">
        <EmptyState icon={ScrollText} title="Only the owner and admins can see activity" description="Ask your team owner if you need to know who changed something." />
      </div>
    );
  }

  const filtered = category !== "all" || actor !== "all" || !!q;
  // দিন অনুযায়ী ভাগ
  const days: { label: string; rows: AuditItem[] }[] = [];
  for (const it of items) {
    const label = dayLabel(it.createdAt);
    const last = days[days.length - 1];
    if (last?.label === label) last.rows.push(it);
    else days.push({ label, rows: [it] });
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Audit log"
        description="Who opened, changed or removed what in this team."
        actions={
          <button onClick={load} disabled={loading} className={btn.icon} title="Refresh">
            <RefreshCw size={16} className={cn(loading && "animate-spin")} />
          </button>
        }
      />

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <div className="relative w-full max-w-xs">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-subtle-foreground" />
            <input
              aria-label="Search by name"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search profile, group, proxy, person…"
              className={cn(inputClass, "pl-9")}
            />
          </div>
          <Select aria-label="Type of activity" value={category} onChange={setCategory} className="w-auto min-w-36" options={CATEGORIES} />
          {actors.length > 1 && (
            <Select
              aria-label="Person"
              value={actor}
              onChange={setActor}
              className="w-auto min-w-36 max-w-64"
              options={[{ value: "all", label: "Everyone" }, ...actors.map((a) => ({ value: a, label: a }))]}
            />
          )}
        </div>

        {loading ? (
          <div className="flex justify-center py-16 text-muted-foreground">
            <Loader2 size={18} className="animate-spin" />
          </div>
        ) : error ? (
          <EmptyState
            icon={TriangleAlert}
            title="Activity could not be loaded"
            description={error}
            action={
              <button onClick={load} className={btn.secondary}>
                <RefreshCw size={16} /> Try again
              </button>
            }
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={ScrollText}
            title={filtered ? "Nothing matches" : "No activity yet"}
            description={filtered ? "Try a different filter." : "When someone opens or changes a profile, group, proxy or member, it shows up here."}
          />
        ) : (
          <div>
            {days.map((day) => (
              <div key={day.label}>
                <p className="sticky top-0 border-b border-border bg-muted/60 px-4 py-1.5 text-xs font-medium text-muted-foreground backdrop-blur">
                  {day.label}
                </p>
                <ul className="divide-y divide-border">
                  {day.rows.map((it) => {
                    const Icon = ICON[it.targetType] ?? ScrollText;
                    const extra = describe(it);
                    return (
                      <li key={it.id} className="flex items-start gap-3 px-4 py-3 text-sm">
                        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                          <Icon size={14} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-foreground">
                            <span className="font-medium">{it.actorEmail}</span>{" "}
                            <span className="text-muted-foreground">{VERB[it.action] ?? it.action}</span>{" "}
                            {!it.action.startsWith("team.") && <span className="font-medium">{it.targetName}</span>}
                          </p>
                          {extra && <p className="mt-0.5 truncate text-xs text-muted-foreground" title={extra}>{extra}</p>}
                        </div>
                        <time
                          dateTime={it.createdAt}
                          title={`${new Date(it.createdAt).toLocaleString()}${it.ip ? ` · ${it.ip}` : ""}`}
                          className="shrink-0 text-xs tabular-nums text-subtle-foreground"
                        >
                          {new Date(it.createdAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                        </time>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
            <Pagination
              page={page}
              pages={paging.pages}
              total={paging.total}
              perPage={perPage}
              busy={loading}
              className="text-xs"
              onPage={setPage}
              onPerPage={(n) => {
                localStorage.setItem("dicelogin-per-page:audit", String(n));
                setPerPage(n);
                setPage(1);
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
