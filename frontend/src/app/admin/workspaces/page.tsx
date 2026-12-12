"use client";

import Link from "next/link";
import { useState } from "react";
import { Building2, Search } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading, formatDay } from "@/components/common/Panel";
import { usePaged } from "@/lib/usePaged";
import Pagination from "@/components/common/Pagination";

type Row = { id: string; email: string; createdAt: string; suspendedAt: string | null; profiles: number; members: number; groups: number };

export default function AdminWorkspacesPage() {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const list = usePaged<Row>("/admin/workspaces", { q: query });

  return (
    <div className="space-y-6">
      <PageHeader title="Workspaces" description="Accounts that have profiles or a team, with their size." />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(q.trim());
        }}
        className="flex h-9 max-w-md items-center gap-2 rounded-md border border-input bg-card px-2.5"
      >
        <Search size={14} className="text-subtle-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Owner email (press Enter)" className="h-full flex-1 bg-transparent text-sm outline-none" />
      </form>

      {list.error && <ErrorNote message={list.error} onRetry={list.reload} />}

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {list.loading ? (
          <Loading />
        ) : list.items.length === 0 ? (
          <EmptyState icon={Building2} title="No workspaces found" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-muted text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Owner</th>
                  <th className="px-4 py-2.5 text-right font-medium">Profiles</th>
                  <th className="px-4 py-2.5 text-right font-medium">People</th>
                  <th className="px-4 py-2.5 text-right font-medium">Groups</th>
                  <th className="px-4 py-2.5 font-medium">Since</th>
                  <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.items.map((w) => (
                  <tr key={w.id} className="border-t border-border hover:bg-accent/50">
                    <td className="px-4 py-3">
                      <Link href={`/admin/workspaces/${w.id}`} className="font-medium text-foreground hover:text-primary tap">
                        {w.email}
                      </Link>
                      {w.suspendedAt && (
                        <span className="ml-2">
                          <Pill tone="danger">Suspended</Pill>
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{w.profiles.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{w.members}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{w.groups}</td>
                    <td className="px-4 py-3 text-muted-foreground">{formatDay(w.createdAt)}</td>
                    <td className="px-4 py-2 text-right whitespace-nowrap">
                      <Link href={`/admin/workspaces/${w.id}`} className="btn-ghost h-8 px-2.5 text-xs">
                        Manage
                      </Link>
                      <Link href={`/admin/users/${w.id}`} className="btn-ghost h-8 px-2.5 text-xs">
                        Owner
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination {...list.pager} />
      </div>
    </div>
  );
}
