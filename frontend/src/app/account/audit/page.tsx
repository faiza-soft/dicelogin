"use client";

import { useCallback, useEffect, useState } from "react";
import { History, Loader2, Search } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import NoAccess from "@/components/common/RoleGate";
import { ErrorNote, Loading, formatDateTime } from "@/components/common/Panel";
import { useWorkspace } from "@/features/account/WorkspaceProvider";
import { api, errorMessage } from "@/lib/api";
import { CAN_MANAGE_TEAM } from "@/lib/roles";

type Item = {
  id: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetName: string;
  ip: string | null;
  createdAt: string;
};

const CATEGORIES = [
  { value: "", label: "Everything" },
  { value: "profile", label: "Profiles" },
  { value: "group", label: "Groups" },
  { value: "proxy", label: "Proxies" },
  { value: "member", label: "Members" },
  { value: "team", label: "Team" },
  { value: "extension", label: "Extensions" },
];

/** "profile.open" → "Opened profile" style text */
const describe = (action: string) => {
  const [what, verb = ""] = action.split(".");
  const verbs: Record<string, string> = {
    create: "Created",
    update: "Changed",
    delete: "Deleted",
    restore: "Restored",
    purge: "Deleted for good",
    open: "Opened",
    close: "Closed",
    invite: "Invited",
    remove: "Removed",
    join: "Joined",
    leave: "Left",
    import: "Imported",
    move: "Moved",
    assign: "Assigned",
    add: "Added",
    organize: "Organized",
    takeover: "Took over",
  };
  return `${verbs[verb] ?? verb.replace(/-/g, " ")} ${what}`;
};

const selectCls = "h-9 rounded-md border border-input bg-card px-2.5 text-sm outline-none focus:border-foreground/40";

export default function AuditPage() {
  const { ctx } = useWorkspace();
  const role = ctx?.workspace.role;
  const allowed = !!role && CAN_MANAGE_TEAM.includes(role);
  const ownerId = ctx?.workspace.ownerId;

  const [items, setItems] = useState<Item[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [actors, setActors] = useState<string[]>([]);
  const [category, setCategory] = useState("");
  const [actor, setActor] = useState("");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (after?: string) => {
      if (!allowed) return;
      if (after) setMore(true);
      else setLoading(true);
      try {
        const res = await api<{ items: Item[]; nextCursor: string | null }>("/audit", {
          query: { category, actor, q: query, cursor: after },
        });
        setItems((prev) => (after ? [...prev, ...res.items] : res.items));
        setCursor(res.nextCursor);
        setError(null);
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        setLoading(false);
        setMore(false);
      }
    },
    [allowed, category, actor, query],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reload when filters or team change
    void load();
  }, [load, ownerId]);

  useEffect(() => {
    if (!allowed) return;
    api<{ actors: string[] }>("/audit/actors")
      .then((r) => setActors(r.actors))
      .catch(() => setActors([]));
  }, [allowed, ownerId]);

  if (!ctx) return <Loading />;
  if (!allowed) return <NoAccess text="Only the team owner and admins can see the audit log." />;

  return (
    <div className="space-y-6">
      <PageHeader title="Audit log" description="Who did what in this team, newest first." />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(q.trim());
        }}
        className="flex flex-wrap gap-2"
      >
        <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)} className={selectCls}>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <select aria-label="Person" value={actor} onChange={(e) => setActor(e.target.value)} className={selectCls}>
          <option value="">Everyone</option>
          {actors.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
        <div className="flex h-9 min-w-[220px] flex-1 items-center gap-2 rounded-md border border-input bg-card px-2.5">
          <Search size={14} className="text-subtle-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by name (press Enter)"
            className="h-full flex-1 bg-transparent text-sm outline-none"
          />
        </div>
      </form>

      {error && <ErrorNote message={error} onRetry={() => void load()} />}

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {loading ? (
          <Loading />
        ) : items.length === 0 ? (
          <EmptyState icon={History} title="Nothing here yet" description="Changes to profiles, groups, proxies and members show up here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-muted text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">When</th>
                  <th className="px-4 py-2.5 font-medium">Who</th>
                  <th className="px-4 py-2.5 font-medium">What</th>
                  <th className="px-4 py-2.5 font-medium">IP</th>
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.id} className="border-t border-border">
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{formatDateTime(i.createdAt)}</td>
                    <td className="px-4 py-3 text-foreground">{i.actorEmail}</td>
                    <td className="px-4 py-3">
                      <span className="text-foreground">{describe(i.action)}</span>
                      {i.targetName && <span className="text-muted-foreground"> · {i.targetName}</span>}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{i.ip ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {cursor && (
        <div className="flex justify-center">
          <button onClick={() => void load(cursor)} disabled={more} className="btn-secondary">
            {more && <Loader2 size={14} className="animate-spin" />} Load more
          </button>
        </div>
      )}
    </div>
  );
}
