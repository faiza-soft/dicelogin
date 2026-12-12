"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import toast from "react-hot-toast";
import { ArrowDown, ArrowUp, ArrowUpDown, Ban, LogOut, Plus, Search, ShieldCheck, Users } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import EmptyState from "@/components/common/EmptyState";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading, formatDay } from "@/components/common/Panel";
import { usePaged } from "@/lib/usePaged";
import Pagination from "@/components/common/Pagination";
import { PLATFORM_ROLE_LABEL, type PlatformRole } from "@/lib/roles";
import { CreateUserDialog } from "@/features/admin/UserAccountDialogs";
import { BlockDialog, UserRowMenu, blockedLabel, runUserAction, userPermissions } from "@/features/admin/UserActions";
import { errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useAuth } from "@/provider/authProvider";

type Row = {
  id: string;
  email: string;
  role: PlatformRole;
  isVerified: boolean;
  createdAt: string;
  suspendedAt: string | null;
  suspendedUntil: string | null;
  twoFactor: boolean;
  profiles: number;
  members: number;
};

const selectCls = "h-9 rounded-md border border-input bg-card px-2.5 text-sm outline-none focus:border-foreground/40";

export default function AdminUsersPage() {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [role, setRole] = useState("");
  const [sort, setSort] = useState("-createdAt");
  const list = usePaged<Row>("/admin/users", { q: query, status, role, sort });
  const { user: me } = useAuth();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const canAdd = me?.role === "SUPER_ADMIN" || me?.role === "ADMIN";

  // choosing rows: only accounts this staff member may change; a new page or filter starts over
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [listKey, setListKey] = useState("");
  const nowKey = JSON.stringify([query, status, role, sort, list.pager.page, list.pager.perPage]);
  if (nowKey !== listKey) {
    setListKey(nowKey);
    setSelected(new Set());
  }
  const selectable = list.items.filter((u) => {
    const can = userPermissions(me, u);
    return can.support || can.suspend;
  });
  const chosen = list.items.filter((u) => selected.has(u.id));
  const allChosen = selectable.length > 0 && selectable.every((u) => selected.has(u.id));
  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const bulkCan = {
    support: chosen.length > 0 && chosen.every((u) => userPermissions(me, u).support),
    suspend: chosen.length > 0 && chosen.every((u) => userPermissions(me, u).suspend),
  };

  const [bulk, setBulk] = useState<"sign-out" | "suspend" | "unsuspend" | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const bulkTargets = (a: "sign-out" | "suspend" | "unsuspend") =>
    a === "suspend" ? chosen.filter((u) => !u.suspendedAt) : a === "unsuspend" ? chosen.filter((u) => u.suspendedAt) : chosen;
  const runBulk = async (a: "sign-out" | "suspend" | "unsuspend", body?: object) => {
    setBulkBusy(true);
    const targets = bulkTargets(a);
    const failed: string[] = [];
    // one at a time: each is checked and written to the admin log on its own
    for (const u of targets) {
      try {
        await runUserAction(u.id, a, body);
      } catch (err) {
        failed.push(`${u.email}: ${errorMessage(err)}`);
      }
    }
    const done = targets.length - failed.length;
    if (done) toast.success(`${done} of ${targets.length} accounts done.`);
    if (failed.length) toast.error(failed.slice(0, 3).join("\n") + (failed.length > 3 ? `\n…and ${failed.length - 3} more` : ""));
    setBulkBusy(false);
    setBulk(null);
    setSelected(new Set());
    await list.reload();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        description="Every DiceLogin account. Use ⋯ on a row to view, edit, block or delete it, or tick several to act on them together."
        actions={
          canAdd && (
            <button onClick={() => setAdding(true)} className="btn-primary">
              <Plus size={14} /> Add customer
            </button>
          )
        }
      />
      {adding && <CreateUserDialog onClose={() => setAdding(false)} onCreated={(id) => router.push(`/admin/users/${id}`)} />}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(q.trim());
        }}
        className="flex flex-wrap gap-2"
      >
        <div className="flex h-9 min-w-[240px] flex-1 items-center gap-2 rounded-md border border-input bg-card px-2.5">
          <Search size={14} className="text-subtle-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by email (press Enter)" className="h-full flex-1 bg-transparent text-sm outline-none" />
        </div>
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className={selectCls}>
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="suspended">Blocked</option>
          <option value="unverified">Not verified</option>
        </select>
        <select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value)} className={selectCls}>
          <option value="">Any role</option>
          <option value="USER">Customers</option>
          <option value="staff">Staff</option>
        </select>
      </form>

      {list.error && <ErrorNote message={list.error} onRetry={list.reload} />}

      {chosen.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-primary-soft px-4 py-2.5 text-sm">
          <span className="font-medium text-foreground">{chosen.length} selected</span>
          <span className="flex-1" />
          {bulkCan.support && (
            <button disabled={bulkBusy} onClick={() => setBulk("sign-out")} className="btn-secondary h-8">
              <LogOut size={14} /> Sign out everywhere
            </button>
          )}
          {bulkCan.suspend && chosen.some((u) => u.suspendedAt) && (
            <button disabled={bulkBusy} onClick={() => setBulk("unsuspend")} className="btn-secondary h-8">
              <ShieldCheck size={14} /> Unblock
            </button>
          )}
          {bulkCan.suspend && chosen.some((u) => !u.suspendedAt) && (
            <button disabled={bulkBusy} onClick={() => setBulk("suspend")} className="btn-secondary h-8 text-destructive">
              <Ban size={14} /> Block
            </button>
          )}
          <button onClick={() => setSelected(new Set())} className="btn-ghost h-8">
            Clear
          </button>
        </div>
      )}

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {list.loading ? (
          <Loading />
        ) : list.items.length === 0 ? (
          <EmptyState icon={Users} title="No users found" description="Try a different search or filter." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-muted text-xs text-muted-foreground">
                <tr>
                  <th className="w-10 px-4 py-2.5">
                    <input
                      type="checkbox"
                      aria-label="Select every account on this page"
                      checked={allChosen}
                      ref={(el) => {
                        if (el) el.indeterminate = chosen.length > 0 && !allChosen;
                      }}
                      onChange={() => setSelected(allChosen ? new Set() : new Set(selectable.map((u) => u.id)))}
                      disabled={selectable.length === 0}
                      className="size-4 accent-[var(--primary)]"
                    />
                  </th>
                  <SortHeader label="Email" field="email" sort={sort} onSort={setSort} />
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <SortHeader label="Profiles" field="profiles" sort={sort} onSort={setSort} right />
                  <th className="px-4 py-2.5 text-right font-medium">Members</th>
                  <th className="px-4 py-2.5 font-medium">2FA</th>
                  <SortHeader label="Joined" field="createdAt" sort={sort} onSort={setSort} />
                  <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.items.map((u) => {
                  const canPick = selectable.some((s) => s.id === u.id);
                  return (
                    <tr key={u.id} className={cn("border-t border-border hover:bg-accent/50", selected.has(u.id) && "bg-primary-soft/40")}>
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${u.email}`}
                          checked={selected.has(u.id)}
                          disabled={!canPick}
                          title={canPick ? undefined : "You can't change this account"}
                          onChange={() => toggle(u.id)}
                          className="size-4 accent-[var(--primary)] disabled:opacity-40"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <Link href={`/admin/users/${u.id}`} className="font-medium text-foreground hover:text-primary tap">
                          {u.email}
                        </Link>
                        {u.role !== "USER" && (
                          <span className="ml-2">
                            <Pill tone="primary">{PLATFORM_ROLE_LABEL[u.role]}</Pill>
                          </span>
                        )}
                        {me?.id === u.id && <span className="ml-2 text-xs text-muted-foreground">(you)</span>}
                      </td>
                      <td className="px-4 py-3">
                        {u.suspendedAt ? <Pill tone="danger">{blockedLabel(u)}</Pill> : u.isVerified ? <Pill tone="success">Active</Pill> : <Pill>Not verified</Pill>}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-foreground">{u.profiles.toLocaleString()}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-foreground">{u.members}</td>
                      <td className="px-4 py-3 text-muted-foreground">{u.twoFactor ? "On" : "Off"}</td>
                      <td className="px-4 py-3 text-muted-foreground">{formatDay(u.createdAt)}</td>
                      <td className="px-4 py-2 text-right">
                        <UserRowMenu user={u} me={me} onChanged={() => void list.reload()} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination {...list.pager} />
      </div>

      {(bulk === "sign-out" || bulk === "unsuspend") && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setBulk(null)}
          title={bulk === "sign-out" ? `Sign out ${chosen.length} accounts everywhere?` : `Unblock ${bulkTargets(bulk).length} accounts?`}
          description={bulk === "sign-out" ? "Every device signed in to these accounts will be signed out." : "They can sign in again."}
          confirmLabel={bulk === "sign-out" ? "Sign out everywhere" : "Unblock"}
          busy={bulkBusy}
          onConfirm={() => void runBulk(bulk)}
        />
      )}
      {bulk === "suspend" && (
        <BlockDialog
          who={`${bulkTargets("suspend").length} accounts`}
          busy={bulkBusy}
          onClose={() => setBulk(null)}
          onBlock={(reason, until) => void runBulk("suspend", { reason, until })}
        />
      )}
    </div>
  );
}

/** A column title that sorts the list: first click A→Z / smallest first, second click the other way */
function SortHeader({
  label,
  field,
  sort,
  onSort,
  right,
}: {
  label: string;
  field: string;
  sort: string;
  onSort: (s: string) => void;
  right?: boolean;
}) {
  const active = sort.replace(/^-/, "") === field;
  const desc = sort.startsWith("-");
  const Icon = !active ? ArrowUpDown : desc ? ArrowDown : ArrowUp;
  return (
    <th className={cn("px-4 py-2.5 font-medium", right && "text-right")} aria-sort={active ? (desc ? "descending" : "ascending") : "none"}>
      <button
        onClick={() => onSort(active && !desc ? `-${field}` : field)}
        className={cn("inline-flex items-center gap-1 hover:text-foreground", active && "text-foreground")}
      >
        {label} <Icon size={12} />
      </button>
    </th>
  );
}
