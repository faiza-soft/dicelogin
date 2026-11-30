"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Check, LogOut, Mail, X } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { Loading, Panel, formatDay } from "@/components/common/Panel";
import { useAuth } from "@/provider/authProvider";
import { useWorkspace, type WorkspaceRef } from "@/features/account/WorkspaceProvider";
import { api, errorMessage } from "@/lib/api";
import { WORKSPACE_ROLE_LABEL } from "@/lib/roles";

export default function WorkspacesPage() {
  const { user } = useAuth();
  const { ctx, loading, reload, switchTo } = useWorkspace();
  const [busy, setBusy] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<WorkspaceRef | null>(null);

  if (loading && !ctx) return <Loading />;
  if (!ctx) return null;

  const act = async (id: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(id);
    try {
      await fn();
      toast.success(done);
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const leave = async () => {
    if (!leaving) return;
    const ownerId = leaving.ownerId;
    await act(ownerId, () => api(`/team/leave/${ownerId}`, { method: "POST", noWorkspace: true }), "You left the team.");
    if (ctx.workspace.ownerId === ownerId) await switchTo(null);
    setLeaving(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Workspaces" description="Your own account and the teams you've been invited to." />

      {ctx.invitations.length > 0 && (
        <Panel title="Invitations" description="Accept to work in that team with your own DiceLogin account." bodyClassName="p-0">
          <ul className="divide-y divide-border">
            {ctx.invitations.map((inv) => (
              <li key={inv.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                <Mail size={16} className="text-info" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">{inv.owner.email}</span>
                  <span className="block text-xs text-muted-foreground">
                    as {WORKSPACE_ROLE_LABEL[inv.role]} · invited {formatDay(inv.invitedAt)}
                  </span>
                </span>
                <button
                  disabled={busy === inv.id}
                  onClick={() =>
                    act(inv.id, () => api(`/team/invitations/${inv.id}/decline`, { method: "POST", noWorkspace: true }), "Invitation declined.")
                  }
                  className="btn-ghost"
                >
                  <X size={14} /> Decline
                </button>
                <button
                  disabled={busy === inv.id}
                  onClick={() =>
                    act(inv.id, () => api(`/team/invitations/${inv.id}/accept`, { method: "POST", noWorkspace: true }), "You joined the team.")
                  }
                  className="btn-primary"
                >
                  <Check size={14} /> Accept
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title="Your teams" bodyClassName="p-0">
        <ul className="divide-y divide-border">
          {ctx.workspaces.map((w) => {
            const mine = w.ownerId === user?.id;
            const current = w.ownerId === ctx.workspace.ownerId;
            return (
              <li key={w.ownerId} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                <span className="flex size-8 items-center justify-center rounded-md bg-primary-soft text-xs font-semibold uppercase text-primary">
                  {w.ownerEmail.charAt(0)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">{mine ? "My account" : w.ownerEmail}</span>
                  <span className="block text-xs text-muted-foreground">{WORKSPACE_ROLE_LABEL[w.role]}</span>
                </span>
                {current ? (
                  <span className="rounded-sm bg-primary-soft px-2 py-0.5 text-xs font-medium text-primary">Current</span>
                ) : (
                  <button onClick={() => void switchTo(mine ? null : w.ownerId)} className="btn-secondary">
                    Switch
                  </button>
                )}
                {!mine && (
                  <button onClick={() => setLeaving(w)} className="btn-ghost text-destructive hover:text-destructive">
                    <LogOut size={14} /> Leave
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </Panel>

      <ConfirmDialog
        open={!!leaving}
        onOpenChange={(o) => !o && setLeaving(null)}
        title="Leave this team?"
        description={`You'll lose access to ${leaving?.ownerEmail}'s profiles. They can invite you again later.`}
        confirmLabel="Leave team"
        onConfirm={leave}
      />
    </div>
  );
}
