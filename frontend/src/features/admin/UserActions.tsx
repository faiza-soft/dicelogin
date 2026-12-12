"use client";

import Link from "next/link";
import { useState } from "react";
import toast from "react-hot-toast";
import { AtSign, Ban, CheckCircle2, ExternalLink, KeyRound, Loader2, LockKeyhole, LogOut, MoreHorizontal, ShieldCheck, Trash2 } from "lucide-react";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api, errorMessage } from "@/lib/api";
import type { PlatformRole } from "@/lib/roles";
import { ChangeEmailDialog, DeleteUserDialog } from "@/features/admin/UserAccountDialogs";

// What staff can do to one account, from the users list (row menu, or several at once) and the account's page.
// The backend checks every action again.

export type UserTarget = {
  id: string;
  email: string;
  role: PlatformRole;
  isVerified: boolean;
  suspendedAt: string | null;
  twoFactor: boolean;
};

export type UserAction = "sign-out" | "reset-2fa" | "unsuspend" | "verify" | "password-reset";

export const USER_ACTION: Record<UserAction, { title: string; text: string; label: string; done: string }> = {
  "sign-out": { title: "Sign out everywhere?", text: "Every device signed in to this account will be signed out.", label: "Sign out everywhere", done: "Signed out everywhere." },
  "reset-2fa": {
    title: "Reset two-step sign-in?",
    text: "Only do this after you've confirmed it's really the account owner. Two-step sign-in is turned off and every device is signed out.",
    label: "Reset 2FA",
    done: "Two-step sign-in was reset.",
  },
  unsuspend: { title: "Lift the suspension?", text: "The account can sign in again.", label: "Lift suspension", done: "Suspension lifted." },
  verify: { title: "Mark as verified?", text: "Only if you've confirmed they own this email address.", label: "Mark verified", done: "Marked as verified." },
  "password-reset": {
    title: "Send a password reset code?",
    text: "They get the same email as from “Forgot password”, with a code to choose a new password. You never see or set the password.",
    label: "Send reset code",
    done: "Reset code sent.",
  },
};

/** What the signed-in staff member may do to this account */
export function userPermissions(me: { id: string; role: string } | null | undefined, u: Pick<UserTarget, "id" | "role">) {
  const role = me?.role;
  const isSelf = me?.id === u.id;
  const targetIsStaff = u.role !== "USER";
  const canTouch = !isSelf && (!targetIsStaff || role === "SUPER_ADMIN");
  return {
    isSelf,
    suspend: canTouch && (role === "SUPER_ADMIN" || role === "ADMIN"),
    support: canTouch && (role === "SUPER_ADMIN" || role === "ADMIN" || role === "SUPPORT"),
    billing: role === "SUPER_ADMIN" || role === "FINANCE",
    // only customers can be deleted: staff lose their role first
    remove: !isSelf && !targetIsStaff && role === "SUPER_ADMIN",
    setRole: !isSelf && role === "SUPER_ADMIN",
  };
}

export const runUserAction = (id: string, action: UserAction | "suspend", body?: object) =>
  api(`/admin/users/${id}/${action}`, { method: "POST", body, noWorkspace: true });

/** Suspend with a reason (kept in the admin log) — for one account or several */
export function SuspendDialog({
  who,
  busy,
  onClose,
  onSuspend,
}: {
  who: string;
  busy: boolean;
  onClose: () => void;
  onSuspend: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSuspend(reason.trim());
          }}
          className="space-y-4"
        >
          <DialogHeader>
            <DialogTitle>Suspend {who}?</DialogTitle>
            <DialogDescription>They&apos;re signed out everywhere and can&apos;t sign in until the suspension is lifted. Their data is kept.</DialogDescription>
          </DialogHeader>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">Reason (kept in the admin log)</span>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              maxLength={500}
              required
              autoFocus
              className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus:border-foreground/40"
            />
          </label>
          <DialogFooter>
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={busy || reason.trim().length < 3} className="btn-secondary text-destructive disabled:opacity-60">
              {busy && <Loader2 size={14} className="animate-spin" />} Suspend
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The dialogs behind every account action. `open(action)` shows the right one; `onDone` runs after a change
 * (and `onDeleted` after a delete).
 */
export function useUserActions(u: UserTarget | null, { onDone, onDeleted }: { onDone: () => void; onDeleted: () => void }) {
  const [action, setAction] = useState<UserAction | "suspend" | "email" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (a: UserAction | "suspend", body?: object) => {
    if (!u) return;
    setBusy(true);
    try {
      await runUserAction(u.id, a, body);
      toast.success(a === "suspend" ? "Account suspended." : USER_ACTION[a].done);
      setAction(null);
      onDone();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const dialogs = !u ? null : (
    <>
      {action && action in USER_ACTION && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setAction(null)}
          title={USER_ACTION[action as UserAction].title}
          description={USER_ACTION[action as UserAction].text}
          confirmLabel={USER_ACTION[action as UserAction].label}
          busy={busy}
          onConfirm={() => void run(action as UserAction)}
        />
      )}
      {action === "suspend" && <SuspendDialog who={u.email} busy={busy} onClose={() => setAction(null)} onSuspend={(reason) => void run("suspend", { reason })} />}
      {action === "email" && <ChangeEmailDialog userId={u.id} email={u.email} onClose={() => setAction(null)} onSaved={onDone} />}
      {action === "delete" && (
        <DeleteUserDialog
          userId={u.id}
          email={u.email}
          onClose={() => setAction(null)}
          onDeleted={() => {
            setAction(null);
            onDeleted();
          }}
        />
      )}
    </>
  );

  return { open: setAction, dialogs };
}

/** The ⋯ menu on a row of the users list */
export function UserRowMenu({
  user: u,
  me,
  onChanged,
}: {
  user: UserTarget;
  me: { id: string; role: string } | null | undefined;
  onChanged: () => void;
}) {
  const can = userPermissions(me, u);
  const { open, dialogs } = useUserActions(u, { onDone: onChanged, onDeleted: onChanged });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button aria-label={`Actions for ${u.email}`} className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground">
            <MoreHorizontal size={16} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem asChild>
            <Link href={`/admin/users/${u.id}`}>
              <ExternalLink size={14} /> Open account
            </Link>
          </DropdownMenuItem>
          {(can.support || can.suspend) && <DropdownMenuSeparator />}
          {can.support && (
            <>
              <DropdownMenuItem onSelect={() => open("sign-out")}>
                <LogOut size={14} /> Sign out everywhere
              </DropdownMenuItem>
              {u.isVerified && !u.suspendedAt && (
                <DropdownMenuItem onSelect={() => open("password-reset")}>
                  <LockKeyhole size={14} /> Send password reset
                </DropdownMenuItem>
              )}
              {u.twoFactor && (
                <DropdownMenuItem onSelect={() => open("reset-2fa")}>
                  <KeyRound size={14} /> Reset 2FA
                </DropdownMenuItem>
              )}
            </>
          )}
          {can.suspend && (
            <>
              <DropdownMenuItem onSelect={() => open("email")}>
                <AtSign size={14} /> Change email
              </DropdownMenuItem>
              {!u.isVerified && (
                <DropdownMenuItem onSelect={() => open("verify")}>
                  <CheckCircle2 size={14} /> Mark verified
                </DropdownMenuItem>
              )}
              {u.suspendedAt ? (
                <DropdownMenuItem onSelect={() => open("unsuspend")}>
                  <ShieldCheck size={14} /> Lift suspension
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem variant="destructive" onSelect={() => open("suspend")}>
                  <Ban size={14} /> Suspend
                </DropdownMenuItem>
              )}
            </>
          )}
          {can.remove && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => open("delete")}>
                <Trash2 size={14} /> Delete account
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {dialogs}
    </>
  );
}
