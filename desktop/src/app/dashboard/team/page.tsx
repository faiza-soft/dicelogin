"use client";

import Pagination from "@/components/common/Pagination";
import { useClientPage } from "@/lib/useClientPage";

import { useCallback, useEffect, useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { Crown, Loader2, LogOut, Mail, Pencil, Trash2, UserPlus, Users } from "lucide-react";
import api from "@/lib/api";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { btn } from "@/components/common/buttons";
import { cn } from "@/lib/utils";
import { groupDot, listGroups, type ProfileGroup } from "@/services/group.service";
import { useCan, useWorkspace } from "@/store/workspaceStore";
import MemberDialog, { ROLE_INFO, type TeamMemberRow } from "@/features/team/MemberDialog";
import AllowedIpsCard from "@/features/team/AllowedIpsCard";
import { tr } from "@/i18n/t";

const errorMessage = (err: unknown, fallback: string) =>
  (err as AxiosError<{ message?: string }>).response?.data?.message || fallback;

const ROLE_LABEL = { OWNER: "Owner", ADMIN: "Admin", MANAGER: "Manager", MEMBER: "Member" } as const;

function Card({ title, description, action, children }: { title: string; description?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-lg border border-border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 className="text-base font-semibold text-foreground">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

export default function TeamPage() {
  const ctx = useWorkspace((s) => s.ctx);
  const reloadCtx = useWorkspace((s) => s.load);
  const switchTo = useWorkspace((s) => s.switchTo);
  const can = useCan();

  const [members, setMembers] = useState<TeamMemberRow[]>([]);
  const [groups, setGroups] = useState<ProfileGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [dialog, setDialog] = useState<{ open: boolean; member: TeamMemberRow | null }>({ open: false, member: null });
  const [removing, setRemoving] = useState<TeamMemberRow | null>(null);
  const [leaving, setLeaving] = useState<{ ownerId: string; ownerEmail: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const { pageItems, pager } = useClientPage(members, "team");

  const ws = ctx?.workspace;
  const isOwner = ws?.role === "OWNER";

  const loadMembers = useCallback(async () => {
    if (!can.manage) return;
    setLoading(true);
    try {
      const [{ data }, g] = await Promise.all([api.get("/team/members"), listGroups()]);
      setMembers(data.members ?? []);
      setGroups(g.groups);
    } catch (err) {
      toast.error(errorMessage(err, tr("Could not load the team.")));
    } finally {
      setLoading(false);
    }
  }, [can.manage]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadMembers();
  }, [loadMembers]);

  const respond = async (id: string, action: "accept" | "decline", ownerEmail: string) => {
    try {
      const { data } = await api.post(`/team/invitations/${id}/${action}`);
      if (action === "accept") {
        toast.success(tr("You joined {ownerEmail}'s team", { ownerEmail }));
        switchTo(data.ownerId); // সরাসরি সেই team-এ
      } else {
        toast.success(tr("Invitation declined"));
        void reloadCtx();
      }
    } catch (err) {
      toast.error(errorMessage(err, tr("Could not answer the invitation.")));
    }
  };

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await api.delete(`/team/members/${removing.id}`);
      toast.success(removing.status === "pending" ? tr("Invitation cancelled") : tr("Member removed"));
      setMembers((m) => m.filter((x) => x.id !== removing.id));
      setRemoving(null);
    } catch (err) {
      toast.error(errorMessage(err, tr("Could not remove.")));
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
    if (!leaving) return;
    setBusy(true);
    try {
      await api.post(`/team/leave/${leaving.ownerId}`);
      toast.success(tr("You left the team"));
      setLeaving(null);
      // এখন যে team-এ ছিলাম সেটাই ছাড়লে নিজের workspace-এ
      if (ws?.ownerId === leaving.ownerId) switchTo("");
      else void reloadCtx();
    } catch (err) {
      toast.error(errorMessage(err, tr("Could not leave the team.")));
    } finally {
      setBusy(false);
    }
  };

  if (!ctx) {
    return (
      <div className="flex items-center justify-center rounded-lg border border-border bg-card py-16 text-muted-foreground">
        <Loader2 size={18} className="animate-spin" />
      </div>
    );
  }

  const otherTeams = ctx.workspaces.filter((w) => w.role !== "OWNER");

  return (
    <div className="space-y-4">
      <PageHeader
        title={tr("Members")}
        description={isOwner ? tr("Invite people to work with your profiles.") : tr("You're in {ownerEmail}'s team.", { ownerEmail: ws?.ownerEmail })}
        actions={
          can.manage && (
            <button onClick={() => setDialog({ open: true, member: null })} className={btn.primary}>
              <UserPlus size={16} /> {tr("Invite")}
            </button>
          )
        }
      />

      {ctx.invitations.length > 0 && (
        <Card title={tr("Invitations for you")} description={tr("Join a team to open the profiles they share with you.")}>
          <ul className="divide-y divide-border">
            {ctx.invitations.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <Mail size={16} className="text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">{i.ownerEmail}</p>
                  <p className="text-xs text-muted-foreground">
                    {tr("Invited you as {value} · {toLocaleDateString}", { value: ROLE_LABEL[i.role], toLocaleDateString: new Date(i.invitedAt).toLocaleDateString() })}
                  </p>
                </div>
                <button onClick={() => respond(i.id, "decline", i.ownerEmail)} className={btn.ghost}>
                  {tr("Decline")}
                </button>
                <button onClick={() => respond(i.id, "accept", i.ownerEmail)} className={btn.primary}>
                  {tr("Accept")}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {can.manage ? (
        <Card
          title={isOwner ? tr("Your team") : tr("{ownerEmail}'s team", { ownerEmail: ws?.ownerEmail })}
          description={tr("Admins see every profile. Managers and members only see the groups you give them.")}
        >
          {loading ? (
            <div className="flex justify-center py-12 text-muted-foreground">
              <Loader2 size={18} className="animate-spin" />
            </div>
          ) : (
            <div className="custom-scrollbar overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/60 text-left text-xs font-medium text-muted-foreground">
                    <th className="px-5 py-2.5">{tr("Person")}</th>
                    <th className="py-2.5 pr-3">{tr("Role")}</th>
                    <th className="py-2.5 pr-3">{tr("Groups")}</th>
                    <th className="py-2.5 pr-3">{tr("Profiles made")}</th>
                    <th className="py-2.5 pr-3">{tr("Status")}</th>
                    <th className="w-28 py-2.5 pr-5 text-right">{tr("Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-border">
                    <td className="px-5 py-3 font-medium text-foreground">{ws?.ownerEmail}</td>
                    <td className="py-3 pr-3">
                      <span className="inline-flex items-center gap-1.5 text-foreground">
                        <Crown size={13} className="text-warning" /> {tr("Owner")}
                      </span>
                    </td>
                    <td className="py-3 pr-3 text-muted-foreground">{tr("All")}</td>
                    <td className="py-3 pr-3 text-muted-foreground">—</td>
                    <td className="py-3 pr-3 text-muted-foreground">—</td>
                    <td />
                  </tr>
                  {pageItems.map((m) => {
                    const locked = !isOwner && m.role === "ADMIN";
                    return (
                      <tr key={m.id} className="border-b border-border last:border-0 hover:bg-accent/60">
                        <td className="px-5 py-3 text-foreground">{m.email}</td>
                        <td className="py-3 pr-3 text-foreground" title={ROLE_INFO[m.role].text}>
                          {ROLE_LABEL[m.role]}
                        </td>
                        <td className="py-3 pr-3">
                          {m.role === "ADMIN" ? (
                            <span className="text-muted-foreground">{tr("All")}</span>
                          ) : m.groups.length ? (
                            <div className="flex flex-wrap gap-1.5">
                              {m.groups.map((g) => (
                                <span key={g.id} className="inline-flex items-center gap-1.5 rounded-sm bg-muted px-1.5 py-0.5 text-xs text-foreground">
                                  <span className={cn("size-1.5 rounded-full", groupDot(g.color))} />
                                  {g.name}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-warning">{tr("No groups — sees nothing")}</span>
                          )}
                        </td>
                        <td className="py-3 pr-3 text-xs tabular-nums">
                          {m.role === "MEMBER" ? (
                            <span className="text-muted-foreground">—</span>
                          ) : (
                            <span
                              className={cn(
                                m.profileLimit !== null && m.profileLimit !== undefined && (m.profilesMade ?? 0) >= m.profileLimit
                                  ? "font-medium text-warning"
                                  : "text-foreground",
                              )}
                            >
                              {m.profilesMade ?? 0}
                              {m.profileLimit !== null && m.profileLimit !== undefined ? ` / ${m.profileLimit}` : ""}
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-3 text-xs">
                          {m.status === "pending" ? (
                            <span className="rounded-sm bg-warning/15 px-1.5 py-0.5 font-medium text-warning">{tr("Invited")}</span>
                          ) : (
                            <span className="text-muted-foreground">
                              {tr("Joined")} {m.joinedAt ? new Date(m.joinedAt).toLocaleDateString() : ""}
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-5">
                          {!locked && (
                            <div className="flex justify-end gap-1">
                              <button
                                onClick={() => setDialog({ open: true, member: m })}
                                className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                                title={tr("Edit")}
                                aria-label={tr("Edit {email}", { email: m.email })}
                              >
                                <Pencil size={14} />
                              </button>
                              <button
                                onClick={() => setRemoving(m)}
                                className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                title={m.status === "pending" ? tr("Cancel invitation") : tr("Remove")}
                                aria-label={tr("Remove {email}", { email: m.email })}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <Pagination {...pager} className="text-xs" />
              {members.length === 0 && (
                <EmptyState
                  icon={Users}
                  title={tr("Just you so far")}
                  description={tr("Invite teammates by email. Give managers and members the groups they work on.")}
                  className="py-10"
                />
              )}
            </div>
          )}
        </Card>
      ) : (
        <Card title={tr("{ownerEmail}'s team", { ownerEmail: ws?.ownerEmail })}>
          <p className="px-5 py-4 text-sm text-muted-foreground">
            {tr("Your role here:")} <span className="font-medium text-foreground">{ws ? ROLE_LABEL[ws.role] : ""}</span>.{" "}
            {ws && ws.role !== "OWNER" ? ROLE_INFO[ws.role].text : ""} {tr("Only the owner and admins manage members.")}
          </p>
        </Card>
      )}

      {can.manage && <AllowedIpsCard isOwner={isOwner} />}

      {otherTeams.length > 0 && (
        <Card title={tr("Teams you're in")} description={tr("Switch teams from the top of the sidebar.")}>
          <ul className="divide-y divide-border">
            {otherTeams.map((t) => (
              <li key={t.ownerId} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <Users size={16} className="text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">{t.ownerEmail}</p>
                  <p className="text-xs text-muted-foreground">{ROLE_LABEL[t.role]}</p>
                </div>
                <button onClick={() => setLeaving(t)} className={cn(btn.ghost, "text-destructive hover:bg-destructive/10 hover:text-destructive")}>
                  <LogOut size={14} /> {tr("Leave")}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <MemberDialog
        open={dialog.open}
        member={dialog.member}
        groups={groups}
        isOwner={isOwner}
        onOpenChange={(o) => setDialog((d) => ({ ...d, open: o }))}
        onSaved={loadMembers}
      />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={removing?.status === "pending" ? tr("Cancel the invitation for {email}?", { email: removing?.email }) : tr("Remove {email}?", { email: removing?.email })}
        description={tr("They lose access to this team's profiles right away. Their own account is not affected.")}
        confirmLabel={removing?.status === "pending" ? tr("Cancel invitation") : tr("Remove")}
        busy={busy}
        onConfirm={remove}
      />
      <ConfirmDialog
        open={leaving !== null}
        onOpenChange={(o) => !o && setLeaving(null)}
        title={tr("Leave {ownerEmail}'s team?", { ownerEmail: leaving?.ownerEmail })}
        description={tr("You won't see their profiles anymore. They can invite you again.")}
        confirmLabel={tr("Leave team")}
        busy={busy}
        onConfirm={leave}
      />
    </div>
  );
}
