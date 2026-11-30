"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Pencil, Trash2, UserPlus, Users } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import NoAccess from "@/components/common/RoleGate";
import { ErrorNote, Loading, formatDay } from "@/components/common/Panel";
import { useWorkspace } from "@/features/account/WorkspaceProvider";
import MemberDialog, { type Group, type Member } from "@/features/account/MemberDialog";
import { api, errorMessage } from "@/lib/api";
import { CAN_MANAGE_TEAM, WORKSPACE_ROLE_LABEL } from "@/lib/roles";
import { useApiData } from "@/lib/useApiData";

export default function TeamPage() {
  const { ctx } = useWorkspace();
  const role = ctx?.workspace.role;
  const allowed = !!role && CAN_MANAGE_TEAM.includes(role);
  const key = ctx?.workspace.ownerId;

  const members = useApiData<{ members: Member[] }>(allowed ? "/team/members" : null, key);
  const groups = useApiData<{ groups: Group[] }>(allowed ? "/groups" : null, key);
  const [editing, setEditing] = useState<Member | null>(null);
  const [inviting, setInviting] = useState(false);
  const [removing, setRemoving] = useState<Member | null>(null);
  const [busy, setBusy] = useState(false);

  if (!ctx) return <Loading />;
  if (!allowed) return <NoAccess text="Only the team owner and admins can manage members." />;
  if (members.loading && !members.data) return <Loading />;
  if (members.error) return <ErrorNote message={members.error} onRetry={members.reload} />;

  const list = members.data?.members ?? [];
  const isOwner = role === "OWNER";
  const canTouch = (m: Member) => isOwner || m.role !== "ADMIN";

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await api(`/team/members/${removing.id}`, { method: "DELETE" });
      toast.success(removing.status === "pending" ? "Invitation cancelled." : "Member removed.");
      setRemoving(null);
      await members.reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team"
        description="People who work in this account, their roles and the groups they can see."
        actions={
          <button onClick={() => setInviting(true)} className="btn-primary">
            <UserPlus size={15} /> Invite member
          </button>
        }
      />

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {list.length === 0 ? (
          <EmptyState icon={Users} title="No members yet" description="Invite people by email. They sign in with their own account." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-muted text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Member</th>
                  <th className="px-4 py-2.5 font-medium">Role</th>
                  <th className="px-4 py-2.5 font-medium">Groups</th>
                  <th className="px-4 py-2.5 font-medium">Since</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {list.map((m) => (
                  <tr key={m.id} className="border-t border-border">
                    <td className="px-4 py-3">
                      <span className="block font-medium text-foreground">{m.email}</span>
                      {m.status === "pending" && <span className="text-xs text-warning">Invitation pending</span>}
                    </td>
                    <td className="px-4 py-3 text-foreground">{WORKSPACE_ROLE_LABEL[m.role]}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {m.role === "ADMIN" ? "All groups" : m.groups.length ? m.groups.map((g) => g.name).join(", ") : "None"}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{formatDay(m.joinedAt ?? m.invitedAt)}</td>
                    <td className="px-4 py-3">
                      {canTouch(m) && (
                        <div className="flex justify-end gap-1">
                          <button aria-label={`Edit ${m.email}`} onClick={() => setEditing(m)} className="btn-ghost px-2">
                            <Pencil size={14} />
                          </button>
                          <button
                            aria-label={`Remove ${m.email}`}
                            onClick={() => setRemoving(m)}
                            className="btn-ghost px-2 hover:text-destructive"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {(inviting || editing) && (
        <MemberDialog
          key={editing?.id ?? "new"}
          open
          onOpenChange={(o) => {
            if (!o) {
              setInviting(false);
              setEditing(null);
            }
          }}
          member={editing}
          groups={groups.data?.groups ?? []}
          canAddAdmins={isOwner}
          onSaved={() => void members.reload()}
        />
      )}

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={removing?.status === "pending" ? "Cancel this invitation?" : "Remove this member?"}
        description={`${removing?.email ?? ""} will lose access to this team's profiles right away.`}
        confirmLabel={removing?.status === "pending" ? "Cancel invitation" : "Remove member"}
        busy={busy}
        onConfirm={remove}
      />
    </div>
  );
}
