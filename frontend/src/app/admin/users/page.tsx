"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2, Plus, Search, Users } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading, formatDay } from "@/components/common/Panel";
import { usePaged } from "@/features/admin/usePaged";
import { PLATFORM_ROLE_LABEL, type PlatformRole } from "@/lib/roles";
import { CreateUserDialog } from "@/features/admin/UserAccountDialogs";
import { useAuth } from "@/provider/authProvider";

type Row = {
  id: string;
  email: string;
  role: PlatformRole;
  isVerified: boolean;
  createdAt: string;
  suspendedAt: string | null;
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
  const list = usePaged<Row>("/admin/users", { q: query, status, role });
  const { user: me } = useAuth();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const canAdd = me?.role === "SUPER_ADMIN" || me?.role === "ADMIN";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        description="Every DiceLogin account. Open one to see its devices, team and actions."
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
          <option value="suspended">Suspended</option>
          <option value="unverified">Not verified</option>
        </select>
        <select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value)} className={selectCls}>
          <option value="">Any role</option>
          <option value="USER">Customers</option>
          <option value="staff">Staff</option>
        </select>
      </form>

      {list.error && <ErrorNote message={list.error} onRetry={list.reload} />}

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {list.loading ? (
          <Loading />
        ) : list.items.length === 0 ? (
          <EmptyState icon={Users} title="No users found" description="Try a different search or filter." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-muted text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Email</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 text-right font-medium">Profiles</th>
                  <th className="px-4 py-2.5 text-right font-medium">Members</th>
                  <th className="px-4 py-2.5 font-medium">2FA</th>
                  <th className="px-4 py-2.5 font-medium">Joined</th>
                </tr>
              </thead>
              <tbody>
                {list.items.map((u) => (
                  <tr key={u.id} className="border-t border-border hover:bg-accent/50">
                    <td className="px-4 py-3">
                      <Link href={`/admin/users/${u.id}`} className="font-medium text-foreground hover:text-primary">
                        {u.email}
                      </Link>
                      {u.role !== "USER" && (
                        <span className="ml-2">
                          <Pill tone="primary">{PLATFORM_ROLE_LABEL[u.role]}</Pill>
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {u.suspendedAt ? <Pill tone="danger">Suspended</Pill> : u.isVerified ? <Pill tone="success">Active</Pill> : <Pill>Not verified</Pill>}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-foreground">{u.profiles.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-foreground">{u.members}</td>
                    <td className="px-4 py-3 text-muted-foreground">{u.twoFactor ? "On" : "Off"}</td>
                    <td className="px-4 py-3 text-muted-foreground">{formatDay(u.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {list.hasMore && (
        <div className="flex justify-center">
          <button onClick={() => void list.loadMore()} disabled={list.more} className="btn-secondary">
            {list.more && <Loader2 size={14} className="animate-spin" />} Load more
          </button>
        </div>
      )}
    </div>
  );
}
