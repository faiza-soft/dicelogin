"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import toast from "react-hot-toast";
import { Ban, LogOut, Plus, ShieldCheck, Users } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import Pill from "@/components/common/Badge";
import { ErrorNote, formatDay } from "@/components/common/Panel";
import { usePaged } from "@/lib/usePaged";
import { PLATFORM_ROLE_LABEL, type PlatformRole } from "@/lib/roles";
import { CreateUserDialog } from "@/features/admin/UserAccountDialogs";
import { BlockDialog, UserRowMenu, blockedLabel, runUserAction, userPermissions } from "@/features/admin/UserActions";
import { errorMessage } from "@/lib/api";
import { useAuth } from "@/provider/authProvider";
import DataTable, { type Column } from "@/features/admin/ui/DataTable";
import { FilterSelect, ListToolbar } from "@/features/admin/ui/ListToolbar";
import { useUrlFilters } from "@/features/admin/ui/useUrlFilters";
import ExportButton from "@/features/admin/ui/ExportButton";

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

export default function AdminUsersPage() {
  const [f, setF] = useUrlFilters({ q: "", status: "", role: "", sort: "-createdAt" });
  const list = usePaged<Row>("/admin/users", { q: f.q, status: f.status, role: f.role, sort: f.sort });
  const { user: me } = useAuth();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const canAdd = me?.role === "SUPER_ADMIN" || me?.role === "ADMIN";

  // choosing rows: only accounts this staff member may change; a new page or filter starts over
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [listKey, setListKey] = useState("");
  const nowKey = JSON.stringify([f, list.pager.page, list.pager.perPage]);
  if (nowKey !== listKey) {
    setListKey(nowKey);
    setSelected(new Set());
  }
  const canPick = (u: Row) => {
    const can = userPermissions(me, u);
    return can.support || can.block;
  };
  const chosen = list.items.filter((u) => selected.has(u.id));
  const bulkCan = {
    support: chosen.length > 0 && chosen.every((u) => userPermissions(me, u).support),
    block: chosen.length > 0 && chosen.every((u) => userPermissions(me, u).block),
  };

  const [bulk, setBulk] = useState<"sign-out" | "block" | "unblock" | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const bulkTargets = (a: "sign-out" | "block" | "unblock") =>
    a === "block" ? chosen.filter((u) => !u.suspendedAt) : a === "unblock" ? chosen.filter((u) => u.suspendedAt) : chosen;
  const runBulk = async (a: "sign-out" | "block" | "unblock", body?: object) => {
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

  const columns: Column<Row>[] = [
    {
      key: "email",
      header: "Email",
      sort: "email",
      mobile: "title",
      cell: (u) => (
        <>
          <Link href={`/admin/users/${u.id}`} className="font-medium break-all text-foreground hover:text-primary tap">
            {u.email}
          </Link>
          {u.role !== "USER" && (
            <span className="ml-2">
              <Pill tone="primary">{PLATFORM_ROLE_LABEL[u.role]}</Pill>
            </span>
          )}
          {me?.id === u.id && <span className="ml-2 text-xs text-muted-foreground">(you)</span>}
        </>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (u) => (u.suspendedAt ? <Pill tone="danger">{blockedLabel(u)}</Pill> : u.isVerified ? <Pill tone="success">Active</Pill> : <Pill>Not verified</Pill>),
    },
    { key: "profiles", header: "Profiles", sort: "profiles", align: "right", cell: (u) => u.profiles.toLocaleString() },
    { key: "members", header: "Members", align: "right", cell: (u) => u.members },
    { key: "2fa", header: "2FA", className: "text-muted-foreground", cell: (u) => (u.twoFactor ? "On" : "Off") },
    { key: "joined", header: "Joined", sort: "createdAt", className: "text-muted-foreground", cell: (u) => formatDay(u.createdAt) },
  ];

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

      <ListToolbar query={f.q} onSearch={(q) => setF({ q })} placeholder="Search by email (press Enter)">
        <FilterSelect
          label="Status"
          value={f.status}
          onChange={(status) => setF({ status })}
          options={[
            { value: "", label: "Any status" },
            { value: "active", label: "Active" },
            { value: "blocked", label: "Blocked" },
            { value: "unverified", label: "Not verified" },
          ]}
        />
        <FilterSelect
          label="Role"
          value={f.role}
          onChange={(role) => setF({ role })}
          options={[
            { value: "", label: "Any role" },
            { value: "USER", label: "Customers" },
            { value: "staff", label: "Staff" },
          ]}
        />
        {(me?.role === "SUPER_ADMIN" || me?.role === "ADMIN") && <ExportButton kind="users" filters={{ q: f.q, status: f.status, role: f.role }} />}
      </ListToolbar>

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
          {bulkCan.block && chosen.some((u) => u.suspendedAt) && (
            <button disabled={bulkBusy} onClick={() => setBulk("unblock")} className="btn-secondary h-8">
              <ShieldCheck size={14} /> Unblock
            </button>
          )}
          {bulkCan.block && chosen.some((u) => !u.suspendedAt) && (
            <button disabled={bulkBusy} onClick={() => setBulk("block")} className="btn-secondary h-8 text-destructive">
              <Ban size={14} /> Block
            </button>
          )}
          <button onClick={() => setSelected(new Set())} className="btn-ghost h-8">
            Clear
          </button>
        </div>
      )}

      <DataTable
        rows={list.items}
        rowKey={(u) => u.id}
        columns={columns}
        loading={list.loading}
        empty={{ icon: Users, title: "No users found", description: "Try a different search or filter." }}
        sort={f.sort}
        onSort={(sort) => setF({ sort })}
        selection={{ selected, onChange: setSelected, canSelect: canPick, label: "Select every account on this page", rowLabel: (u) => u.email }}
        actions={(u) => <UserRowMenu user={u} me={me} onChanged={() => void list.reload()} />}
        pager={list.pager}
        minWidth={820}
      />

      {(bulk === "sign-out" || bulk === "unblock") && (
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
      {bulk === "block" && (
        <BlockDialog
          who={`${bulkTargets("block").length} accounts`}
          busy={bulkBusy}
          onClose={() => setBulk(null)}
          onBlock={(reason, until) => void runBulk("block", { reason, until })}
        />
      )}
    </div>
  );
}
