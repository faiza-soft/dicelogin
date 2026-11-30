"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, errorMessage } from "@/lib/api";
import { WORKSPACE_ROLE_LABEL } from "@/lib/roles";
import { cn } from "@/lib/utils";

export type TeamRole = "ADMIN" | "MANAGER" | "MEMBER";
export type Group = { id: string; name: string; color: string };
export type Member = {
  id: string;
  email: string;
  role: TeamRole;
  status: "pending" | "active";
  invitedAt: string;
  joinedAt: string | null;
  groups: Group[];
};

const ROLE_HELP: Record<TeamRole, string> = {
  ADMIN: "Everything except billing. Sees all groups.",
  MANAGER: "Creates, edits and opens profiles in the groups below.",
  MEMBER: "Opens profiles in the groups below.",
};

/** Invite (member = null) or change a member's role and groups */
export default function MemberDialog({
  open,
  onOpenChange,
  member,
  groups,
  canAddAdmins,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  member: Member | null;
  groups: Group[];
  canAddAdmins: boolean;
  onSaved: () => void;
}) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<TeamRole>(member?.role ?? "MEMBER");
  const [groupIds, setGroupIds] = useState<string[]>(member?.groups.map((g) => g.id) ?? []);
  const [saving, setSaving] = useState(false);

  const roles: TeamRole[] = canAddAdmins ? ["ADMIN", "MANAGER", "MEMBER"] : ["MANAGER", "MEMBER"];

  const toggle = (id: string) => setGroupIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const body = { role, groupIds: role === "ADMIN" ? [] : groupIds };
      if (member) {
        await api(`/team/members/${member.id}`, { method: "PATCH", body });
        toast.success("Member updated.");
      } else {
        const res = await api<{ emailed?: boolean }>("/team/members", { method: "POST", body: { ...body, email: email.trim() } });
        toast.success(res.emailed === false ? "Invitation saved. The email couldn't be sent — ask them to log in." : "Invitation sent.");
      }
      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={save} className="space-y-5">
          <DialogHeader>
            <DialogTitle>{member ? "Edit member" : "Invite a member"}</DialogTitle>
            <DialogDescription>
              {member ? member.email : "They'll sign in with their own DiceLogin account and accept the invitation."}
            </DialogDescription>
          </DialogHeader>

          {!member && (
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-foreground">Email</span>
              <input
                type="email"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="colleague@company.com"
                className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40"
              />
            </label>
          )}

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-foreground">Role</legend>
            {roles.map((r) => (
              <label
                key={r}
                className={cn(
                  "flex cursor-pointer gap-3 rounded-md border px-3 py-2.5",
                  role === r ? "border-primary bg-primary-soft" : "border-border hover:bg-accent",
                )}
              >
                <input type="radio" name="role" checked={role === r} onChange={() => setRole(r)} className="mt-0.5 accent-primary" />
                <span>
                  <span className="block text-sm font-medium text-foreground">{WORKSPACE_ROLE_LABEL[r]}</span>
                  <span className="block text-xs text-muted-foreground">{ROLE_HELP[r]}</span>
                </span>
              </label>
            ))}
          </fieldset>

          {role !== "ADMIN" && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-foreground">Groups they can see</legend>
              {groups.length === 0 ? (
                <p className="text-sm text-muted-foreground">No groups yet. Create groups in the desktop app first.</p>
              ) : (
                <div className="grid max-h-48 gap-1 overflow-y-auto rounded-md border border-border p-2 custom-scrollbar sm:grid-cols-2">
                  {groups.map((g) => (
                    <label key={g.id} className="flex items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-accent">
                      <input type="checkbox" checked={groupIds.includes(g.id)} onChange={() => toggle(g.id)} className="accent-primary" />
                      <span className="truncate">{g.name}</span>
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
          )}

          <DialogFooter>
            <button type="button" onClick={() => onOpenChange(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving || (!member && !email.trim())} className="btn-primary disabled:opacity-60">
              {saving && <Loader2 size={14} className="animate-spin" />}
              {member ? "Save" : "Send invitation"}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
