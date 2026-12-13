"use client";

import Link from "next/link";
import { Building2 } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import Pill from "@/components/common/Badge";
import { ErrorNote, formatDay } from "@/components/common/Panel";
import { usePaged } from "@/lib/usePaged";
import DataTable, { type Column } from "@/features/admin/ui/DataTable";
import { ListToolbar } from "@/features/admin/ui/ListToolbar";
import { useUrlFilters } from "@/features/admin/ui/useUrlFilters";

type Row = { id: string; email: string; createdAt: string; suspendedAt: string | null; profiles: number; members: number; groups: number };

const columns: Column<Row>[] = [
  {
    key: "owner",
    header: "Owner",
    mobile: "title",
    cell: (w) => (
      <>
        <Link href={`/admin/workspaces/${w.id}`} className="font-medium break-all text-foreground hover:text-primary tap">
          {w.email}
        </Link>
        {w.suspendedAt && (
          <span className="ml-2">
            <Pill tone="danger">Blocked</Pill>
          </span>
        )}
      </>
    ),
  },
  { key: "profiles", header: "Profiles", align: "right", cell: (w) => w.profiles.toLocaleString() },
  { key: "people", header: "People", align: "right", cell: (w) => w.members },
  { key: "groups", header: "Groups", align: "right", cell: (w) => w.groups },
  { key: "since", header: "Since", className: "text-muted-foreground", cell: (w) => formatDay(w.createdAt) },
];

export default function AdminWorkspacesPage() {
  const [f, setF] = useUrlFilters({ q: "" });
  const list = usePaged<Row>("/admin/workspaces", { q: f.q });

  return (
    <div className="space-y-6">
      <PageHeader title="Workspaces" description="Accounts that have profiles or a team, with their size." />
      <ListToolbar query={f.q} onSearch={(q) => setF({ q })} placeholder="Owner email (press Enter)" />
      {list.error && <ErrorNote message={list.error} onRetry={list.reload} />}
      <DataTable
        rows={list.items}
        rowKey={(w) => w.id}
        columns={columns}
        loading={list.loading}
        empty={{ icon: Building2, title: "No workspaces found" }}
        actions={(w) => (
          <span className="whitespace-nowrap">
            <Link href={`/admin/workspaces/${w.id}`} className="btn-ghost h-8 px-2.5 text-xs">
              Manage
            </Link>
            <Link href={`/admin/users/${w.id}`} className="btn-ghost h-8 px-2.5 text-xs">
              Owner
            </Link>
          </span>
        )}
        pager={list.pager}
      />
    </div>
  );
}
