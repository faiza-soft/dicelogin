"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import toast from "react-hot-toast";
import { ArrowLeft, UserRound } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading, Panel, Stat, formatDateTime, formatDay } from "@/components/common/Panel";
import { useAuth } from "@/provider/authProvider";
import { api, errorMessage } from "@/lib/api";
import { WORKSPACE_ROLE_LABEL, type WorkspaceRole } from "@/lib/roles";
import { useApiData } from "@/lib/useApiData";

type Workspace = {
  owner: {
    id: string;
    email: string;
    createdAt: string;
    suspendedAt: string | null;
    subscription: { status: string; currentPeriodEnd: string; plan: { name: string } } | null;
  };
  usage: { profiles: number; groups: number; proxies: number };
  members: { id: string; userId: string | null; email: string; role: WorkspaceRole; status: string; invitedAt: string; joinedAt: string | null; groups: number }[];
  groups: { id: string; name: string; color: string; profiles: number }[];
  profiles: { id: string; number: number; name: string; browserType: string; os: string; lastOpenedAt: string | null; group: { name: string } | null }[];
};

type Member = Workspace["members"][number];

/** One customer workspace: owner, team, groups and profiles — staff can take someone off the team */
export default function AdminWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const { user: me } = useAuth();
  const { data, error, loading, reload } = useApiData<Workspace>(`/admin/workspaces/${id}`);
  const [removing, setRemoving] = useState<Member | null>(null);
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => Date.now());
  const canManage = me?.role === "SUPER_ADMIN" || me?.role === "ADMIN";

  if (loading && !data) return <Loading />;
  if (!data && (!error || /not found/i.test(error)))
    return (
      <div className="space-y-4">
        <ErrorNote message="This workspace doesn't exist — the account was deleted or the link is old." />
        <Link href="/admin/workspaces" className="btn-secondary">
          <ArrowLeft size={14} /> Back to workspaces
        </Link>
      </div>
    );
  if (error || !data) return <ErrorNote message={error ?? "Could not load the workspace."} onRetry={reload} />;

  const { owner, usage, members, groups, profiles } = data;
  const active = members.filter((m) => m.status === "active");
  const invited = members.filter((m) => m.status !== "active");
  const sub = owner.subscription;
  const planLive = !!sub && sub.status === "active" && new Date(sub.currentPeriodEnd).getTime() > now;

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await api(`/admin/workspaces/${owner.id}/members/${removing.id}`, { method: "DELETE", noWorkspace: true });
      toast.success(removing.status === "active" ? `${removing.email} was removed from the team.` : `The invite to ${removing.email} was cancelled.`);
      setRemoving(null);
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const memberRow = (m: Member) => (
    <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-sm">
      {m.userId ? (
        <Link href={`/admin/users/${m.userId}`} className="min-w-0 flex-1 truncate text-foreground hover:text-primary tap">
          {m.email}
        </Link>
      ) : (
        <span className="min-w-0 flex-1 truncate text-foreground">{m.email}</span>
      )}
      <span className="text-xs text-muted-foreground">
        {WORKSPACE_ROLE_LABEL[m.role]} · {m.role === "ADMIN" ? "all groups" : `${m.groups || "no"} group${m.groups === 1 ? "" : "s"}`}
      </span>
      <span className="text-xs text-muted-foreground">{m.status === "active" ? `joined ${formatDay(m.joinedAt)}` : `invited ${formatDay(m.invitedAt)}`}</span>
      {canManage && (
        <button onClick={() => setRemoving(m)} className="btn-ghost h-7 px-2 text-xs hover:text-destructive">
          {m.status === "active" ? "Remove" : "Cancel invite"}
        </button>
      )}
    </li>
  );

  return (
    <div className="space-y-6">
      <Link href="/admin/workspaces" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground tap">
        <ArrowLeft size={14} /> Workspaces
      </Link>
      <PageHeader
        title={`${owner.email}'s workspace`}
        description={`Since ${formatDay(owner.createdAt)}`}
        actions={
          <Link href={`/admin/users/${owner.id}`} className="btn-secondary">
            <UserRound size={14} /> Owner&apos;s account
          </Link>
        }
      />

      <div className="flex flex-wrap gap-2">
        {owner.suspendedAt ? <Pill tone="danger">Owner suspended</Pill> : <Pill tone="success">Active</Pill>}
        <Pill tone={planLive ? "primary" : "neutral"}>{planLive && sub ? `${sub.plan.name} until ${formatDay(sub.currentPeriodEnd)}` : "Free plan"}</Pill>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Profiles" value={usage.profiles.toLocaleString()} />
        <Stat label="People" value={active.length + 1} hint={invited.length ? `${invited.length} invited` : "owner included"} />
        <Stat label="Groups" value={usage.groups} />
        <Stat label="Saved proxies" value={usage.proxies} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Team" description="The owner and everyone who joined" bodyClassName="p-0">
          <ul className="divide-y divide-border">
            <li className="flex items-center gap-3 px-5 py-3 text-sm">
              <span className="min-w-0 flex-1 truncate text-foreground">{owner.email}</span>
              <span className="text-xs text-muted-foreground">Owner</span>
            </li>
            {active.map(memberRow)}
          </ul>
        </Panel>

        <Panel title="Invites waiting" description="Not accepted yet" bodyClassName="p-0">
          {invited.length === 0 ? <p className="p-5 text-sm text-muted-foreground">None.</p> : <ul className="divide-y divide-border">{invited.map(memberRow)}</ul>}
        </Panel>

        <Panel title="Groups" bodyClassName="p-0">
          {groups.length === 0 ? (
            <p className="p-5 text-sm text-muted-foreground">No groups.</p>
          ) : (
            <ul className="divide-y divide-border">
              {groups.map((g) => (
                <li key={g.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                  <span className="min-w-0 flex-1 truncate text-foreground">{g.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {g.profiles.toLocaleString()} profile{g.profiles === 1 ? "" : "s"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Profiles"
          description={usage.profiles > 100 ? `The 100 used most recently, of ${usage.profiles.toLocaleString()}` : "Most recently used first"}
          className="xl:col-span-2"
          bodyClassName="p-0"
        >
          {profiles.length === 0 ? (
            <p className="p-5 text-sm text-muted-foreground">No profiles.</p>
          ) : (
            <div className="max-h-[28rem] overflow-auto custom-scrollbar">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
                  <tr>
                    <th className="px-5 py-2 font-medium">#</th>
                    <th className="px-5 py-2 font-medium">Name</th>
                    <th className="px-5 py-2 font-medium">Group</th>
                    <th className="px-5 py-2 font-medium">Browser</th>
                    <th className="px-5 py-2 font-medium">Last opened</th>
                  </tr>
                </thead>
                <tbody>
                  {profiles.map((p) => (
                    <tr key={p.id} className="border-t border-border">
                      <td className="px-5 py-2 tabular-nums text-muted-foreground">{p.number}</td>
                      <td className="px-5 py-2 text-foreground">{p.name || "—"}</td>
                      <td className="px-5 py-2 text-muted-foreground">{p.group?.name ?? "—"}</td>
                      <td className="px-5 py-2 text-muted-foreground">
                        {p.browserType === "firefox" ? "DiceFox" : "DiceCore"} · {p.os}
                      </td>
                      <td className="px-5 py-2 text-muted-foreground">{p.lastOpenedAt ? formatDateTime(p.lastOpenedAt) : "Never"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={removing?.status === "active" ? `Remove ${removing?.email ?? ""} from the team?` : `Cancel the invite to ${removing?.email ?? ""}?`}
        description={
          removing?.status === "active"
            ? "They lose access to this workspace's profiles right away. Their own DiceLogin account stays."
            : "The invite disappears from their Team page. The owner can invite them again."
        }
        confirmLabel={removing?.status === "active" ? "Remove from team" : "Cancel invite"}
        busy={busy}
        onConfirm={() => void remove()}
      />
    </div>
  );
}
