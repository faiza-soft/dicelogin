"use client";

import Link from "next/link";
import { useState } from "react";
import toast from "react-hot-toast";
import { Loader2, ShieldCheck, UserPlus } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import NoAccess from "@/components/common/RoleGate";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading, Panel } from "@/components/common/Panel";
import { useAuth } from "@/provider/authProvider";
import { api, errorMessage } from "@/lib/api";
import { PLATFORM_ROLE_LABEL, type PlatformRole } from "@/lib/roles";
import { useApiData } from "@/lib/useApiData";
import DataTable from "@/features/admin/ui/DataTable";

type Staff = { id: string; email: string; role: PlatformRole; createdAt: string; twoFactor: boolean; suspendedAt: string | null };

const STAFF_ROLES: { role: PlatformRole; help: string }[] = [
  { role: "SUPER_ADMIN", help: "Everything, including staff and plans" },
  { role: "ADMIN", help: "Users, workspaces, blocking accounts, announcements" },
  { role: "SUPPORT", help: "Read users, sign out devices, reset 2FA, tickets" },
  { role: "FINANCE", help: "Subscriptions, invoices, refunds" },
];

const selectCls = "h-9 rounded-md border border-input bg-card px-2.5 text-sm outline-none focus:border-foreground/40";

export default function AdminStaffPage() {
  const { user } = useAuth();
  const allowed = user?.role === "SUPER_ADMIN";
  const { data, error, loading, reload } = useApiData<{ staff: Staff[] }>(allowed ? "/admin/staff" : null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<PlatformRole>("SUPPORT");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<Staff | null>(null);

  if (!allowed) return <NoAccess text="Only super admins manage staff." />;
  if (loading && !data) return <Loading />;
  if (error) return <ErrorNote message={error} onRetry={reload} />;

  const call = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(done);
      await reload();
      return true;
    } catch (err) {
      toast.error(errorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await call(() => api("/admin/staff", { method: "POST", body: { email: email.trim(), role }, noWorkspace: true }), "Staff role given.");
    if (ok) setEmail("");
  };

  const change = (s: Staff, next: PlatformRole) =>
    call(() => api(`/admin/staff/${s.id}`, { method: "PATCH", body: { role: next }, noWorkspace: true }), `${s.email} is now ${PLATFORM_ROLE_LABEL[next]}.`);

  return (
    <div className="space-y-6">
      <PageHeader title="Staff" description="DiceLogin team members who can open the admin area. They must use two-step sign-in." />

      <Panel title="Add staff" description="The person needs a verified DiceLogin account first.">
        <form onSubmit={add} className="flex flex-wrap gap-2">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@company.com"
            className="h-9 min-w-[240px] flex-1 rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40"
          />
          <select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value as PlatformRole)} className={selectCls}>
            {STAFF_ROLES.map((r) => (
              <option key={r.role} value={r.role}>
                {PLATFORM_ROLE_LABEL[r.role]}
              </option>
            ))}
          </select>
          <button type="submit" disabled={busy || !email.trim()} className="btn-primary disabled:opacity-60">
            {busy ? <Loader2 size={14} className="animate-spin" /> : <UserPlus size={14} />} Add
          </button>
        </form>
        <ul className="mt-4 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
          {STAFF_ROLES.map((r) => (
            <li key={r.role}>
              <span className="font-medium text-foreground">{PLATFORM_ROLE_LABEL[r.role]}</span> — {r.help}
            </li>
          ))}
        </ul>
      </Panel>

      <DataTable
        rows={data?.staff ?? []}
        rowKey={(s) => s.id}
        columns={[
          {
            key: "person",
            header: "Person",
            mobile: "title",
            cell: (s) => (
              <>
                <Link href={`/admin/users/${s.id}`} className="break-all font-medium text-foreground hover:text-primary tap">
                  {s.email}
                </Link>
                {s.id === user?.id && <span className="ml-2 text-xs text-muted-foreground">(you)</span>}
              </>
            ),
          },
          {
            key: "role",
            header: "Role",
            cell: (s) =>
              s.id === user?.id ? (
                <Pill tone="primary">{PLATFORM_ROLE_LABEL[s.role]}</Pill>
              ) : (
                <select
                  aria-label={`Role of ${s.email}`}
                  value={s.role}
                  disabled={busy}
                  onChange={(e) => void change(s, e.target.value as PlatformRole)}
                  className={selectCls}
                >
                  {STAFF_ROLES.map((r) => (
                    <option key={r.role} value={r.role}>
                      {PLATFORM_ROLE_LABEL[r.role]}
                    </option>
                  ))}
                </select>
              ),
          },
          { key: "2fa", header: "2FA", cell: (s) => (s.twoFactor ? <Pill tone="success">On</Pill> : <Pill tone="warning">Not set up</Pill>) },
        ]}
        empty={{ icon: ShieldCheck, title: "No staff yet" }}
        actions={(s) =>
          s.id !== user?.id ? (
            <button onClick={() => setRemoving(s)} className="btn-ghost h-8 px-2 hover:text-destructive">
              Remove
            </button>
          ) : null
        }
        minWidth={520}
      />

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Remove staff role?"
        description={`${removing?.email ?? ""} keeps their DiceLogin account but loses access to the admin area right away.`}
        confirmLabel="Remove staff role"
        busy={busy}
        onConfirm={() => {
          if (removing) void change(removing, "USER").then(() => setRemoving(null));
        }}
      />
    </div>
  );
}
