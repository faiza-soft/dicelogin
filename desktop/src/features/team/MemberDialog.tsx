"use client";

import { useEffect, useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { Check, Loader2 } from "lucide-react";
import api from "@/lib/api";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import { TextInput } from "@/features/dashboard/components/newProfile/fields";
import { groupDot, type ProfileGroup } from "@/services/group.service";
import { cn } from "@/lib/utils";
import { useCan } from "@/store/workspaceStore";
import { tr } from "@/i18n/t";

export type TeamRoleValue = "ADMIN" | "MANAGER" | "MEMBER";

export type TeamMemberRow = {
  id: string;
  email: string;
  role: TeamRoleValue;
  status: "pending" | "active";
  invitedAt: string;
  joinedAt: string | null;
  groups: { id: string; name: string; color: string }[];
  /** how many profiles they may make here; null: no limit of their own */
  profileLimit?: number | null;
  /** how many they've made (not counting the trash) */
  profilesMade?: number;
  /** may move profiles to the trash / export profiles and cookies */
  canDelete?: boolean;
  canExport?: boolean;
};

export const ROLE_INFO: Record<TeamRoleValue, { label: string; text: string }> = {
  ADMIN: { label: tr("Admin"), text: tr("Everything, including groups, trash and members. Sees all profiles.") },
  MANAGER: { label: tr("Manager"), text: tr("Creates, edits and opens profiles in their groups. Can use proxies.") },
  MEMBER: { label: tr("Member"), text: tr("Opens profiles in their groups. Can't change them.") },
};

/** Invite (member = null) বা role / group বদল */
export default function MemberDialog({
  open,
  member,
  groups,
  isOwner,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  member: TeamMemberRow | null;
  groups: ProfileGroup[];
  /** শুধু Owner admin বানাতে পারেন */
  isOwner: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<TeamRoleValue>("MEMBER");
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [limit, setLimit] = useState("");
  const [mayDelete, setMayDelete] = useState(true);
  const [mayExport, setMayExport] = useState(true);
  const [saving, setSaving] = useState(false);
  // you can't give what you haven't been given
  const can = useCan();

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEmail(member?.email ?? "");
    setRole(member?.role ?? "MEMBER");
    setGroupIds(member?.groups.map((g) => g.id) ?? []);
    setLimit(member?.profileLimit === null || member?.profileLimit === undefined ? "" : String(member.profileLimit));
    setMayDelete(member?.canDelete !== false);
    setMayExport(member?.canExport !== false);
  }, [open, member]);

  const roles: TeamRoleValue[] = isOwner ? ["ADMIN", "MANAGER", "MEMBER"] : ["MANAGER", "MEMBER"];
  const needsGroups = role !== "ADMIN";
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  // a Member can't make profiles, so a limit means nothing for them
  const canCreate = role !== "MEMBER";
  const limitValue = limit.trim() === "" ? null : Number(limit);
  const validLimit = limitValue === null || (Number.isInteger(limitValue) && limitValue >= 0 && limitValue <= 100000);

  const toggle = (id: string) => setGroupIds((g) => (g.includes(id) ? g.filter((x) => x !== id) : [...g, id]));

  const save = async () => {
    setSaving(true);
    try {
      const body = { role, groupIds: needsGroups ? groupIds : [] };
      if (member) {
        await api.patch(`/team/members/${member.id}`, {
          ...body,
          ...(canCreate ? { profileLimit: limitValue } : {}),
          ...(canCreate && mayDelete !== (member.canDelete !== false) ? { canDelete: mayDelete } : {}),
          ...(canCreate && mayExport !== (member.canExport !== false) ? { canExport: mayExport } : {}),
        });
        toast.success(tr("Member updated"));
      } else {
        const { data } = await api.post("/team/members", { email: email.trim(), ...body });
        toast.success(
          data.emailed
            ? tr("Invitation sent to {trim}", { trim: email.trim() })
            : tr("Invitation saved. Ask {trim} to sign in to DiceLogin with this email to accept it.", { trim: email.trim() }),
          { duration: data.emailed ? 4000 : 8000 },
        );
      }
      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error((err as AxiosError<{ message?: string }>).response?.data?.message || tr("Could not save."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{member ? tr("Edit member") : tr("Invite to your team")}</DialogTitle>
          <DialogDescription>
            {member
              ? member.email
              : tr("They sign in to DiceLogin with this email (or create an account with it) and accept the invitation.")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {!member && (
            <div className="space-y-1.5">
              <label htmlFor="invite-email" className="text-sm font-medium text-foreground">
                {tr("Email")}
              </label>
              <TextInput
                id="invite-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={tr("name@company.com")}
                autoFocus
              />
            </div>
          )}

          <div className="space-y-1.5">
            <p className="text-sm font-medium text-foreground">{tr("Role")}</p>
            <div role="radiogroup" aria-label={tr("Role")} className="grid gap-2">
              {roles.map((r) => (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={role === r}
                  onClick={() => setRole(r)}
                  className={cn(
                    "flex items-start gap-3 rounded-md border p-3 text-left transition-colors",
                    role === r ? "border-primary bg-primary-soft" : "border-border hover:bg-accent",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border",
                      role === r ? "border-primary" : "border-input",
                    )}
                  >
                    {role === r && <span className="size-2 rounded-full bg-primary" />}
                  </span>
                  <span>
                    <span className="block text-sm font-medium text-foreground">{ROLE_INFO[r].label}</span>
                    <span className="block text-xs text-muted-foreground">{ROLE_INFO[r].text}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          {member && canCreate && (
            <div className="space-y-1.5">
              <label htmlFor="member-limit" className="text-sm font-medium text-foreground">
                {tr("Profile limit")}
              </label>
              <TextInput
                id="member-limit"
                inputMode="numeric"
                value={limit}
                onChange={(e) => setLimit(e.target.value.replace(/[^\d]/g, "").slice(0, 6))}
                placeholder={tr("No limit")}
                className="w-40"
              />
              <p className="text-xs text-muted-foreground">
                {tr("How many profiles they can make in your team (copies count, the trash doesn't).")}
                {member.profilesMade !== undefined && tr(" They have {profilesMade} now.", { profilesMade: member.profilesMade })} {tr("Leave empty for no limit.")}
              </p>
            </div>
          )}

          {member && canCreate && (
            <div className="space-y-1.5">
              <p className="text-sm font-medium text-foreground">{tr("They may")}</p>
              <label className="flex items-center gap-2 text-sm text-foreground">
                <input
                  type="checkbox"
                  className="accent-primary"
                  checked={mayDelete}
                  disabled={!mayDelete && !can.delete}
                  onChange={(e) => setMayDelete(e.target.checked)}
                />
                {tr("Delete profiles")}
              </label>
              <label className="flex items-center gap-2 text-sm text-foreground">
                <input
                  type="checkbox"
                  className="accent-primary"
                  checked={mayExport}
                  disabled={!mayExport && !can.export}
                  onChange={(e) => setMayExport(e.target.checked)}
                />
                {tr("Export profiles and cookies, and send profiles to another account")}
              </label>
            </div>
          )}

          {needsGroups && (
            <div className="space-y-1.5">
              <p className="text-sm font-medium text-foreground">{tr("Groups")}</p>
              {groups.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {tr("You have no groups yet. Create groups first — members only see profiles in their groups.")}
                </p>
              ) : (
                <>
                  <div className="custom-scrollbar max-h-48 overflow-y-auto rounded-md border border-border">
                    {groups.map((g) => {
                      const on = groupIds.includes(g.id);
                      return (
                        <button
                          key={g.id}
                          type="button"
                          role="checkbox"
                          aria-checked={on}
                          onClick={() => toggle(g.id)}
                          className="flex w-full items-center gap-3 border-b border-border px-3 py-2 text-left text-sm last:border-0 hover:bg-accent/60"
                        >
                          <span
                            className={cn(
                              "flex size-4 items-center justify-center rounded-sm border",
                              on ? "border-primary bg-primary text-primary-foreground" : "border-input",
                            )}
                          >
                            {on && <Check size={11} />}
                          </span>
                          <span className={cn("size-2 rounded-full", groupDot(g.color))} />
                          <span className="flex-1 text-foreground">{g.name}</span>
                          <span className="text-xs text-muted-foreground">{g.profileCount}</span>
                        </button>
                      );
                    })}
                  </div>
                  {groupIds.length === 0 && (
                    <p className="text-xs text-warning">{tr("Without a group they won't see any profiles.")}</p>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <button type="button" className={btn.ghost} onClick={() => onOpenChange(false)} disabled={saving}>
            {tr("Cancel")}
          </button>
          <button type="button" className={btn.primary} onClick={save} disabled={saving || (!member && !validEmail) || !validLimit}>
            {saving && <Loader2 size={15} className="animate-spin" />}
            {member ? tr("Save changes") : tr("Send invitation")}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
