"use client";

import Link from "next/link";
import { useState } from "react";
import toast from "react-hot-toast";
import {
  Ban,
  CreditCard,
  Eye,
  ExternalLink,
  KeyRound,
  Loader2,
  LockKeyhole,
  LogOut,
  MoreHorizontal,
  Pencil,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import Pill from "@/components/common/Badge";
import { Loading, formatDateTime, formatDay } from "@/components/common/Panel";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api, errorMessage } from "@/lib/api";
import { PLATFORM_ROLE_LABEL, type PlatformRole } from "@/lib/roles";
import { useApiData } from "@/lib/useApiData";
import { DeleteUserDialog } from "@/features/admin/UserAccountDialogs";
import SetPlanDialog from "@/features/admin/SetPlanDialog";

// What staff can do to one account, from the users list (row menu, or several at once) and the account's page.
// The backend checks every action again.

export type UserTarget = {
  id: string;
  email: string;
  role: PlatformRole;
  isVerified: boolean;
  suspendedAt: string | null;
  suspendedUntil?: string | null;
  twoFactor: boolean;
};

export type UserAction = "sign-out" | "reset-2fa" | "unblock" | "password-reset";

export const USER_ACTION: Record<UserAction, { title: string; text: string; label: string; done: string }> = {
  "sign-out": { title: "Sign out everywhere?", text: "Every device signed in to this account will be signed out.", label: "Sign out everywhere", done: "Signed out everywhere." },
  "reset-2fa": {
    title: "Reset two-step sign-in?",
    text: "Only do this after you've confirmed it's really the account owner. Two-step sign-in is turned off and every device is signed out.",
    label: "Reset 2FA",
    done: "Two-step sign-in was reset.",
  },
  unblock: { title: "Unblock this account?", text: "They can sign in again straight away.", label: "Unblock", done: "Account unblocked." },
  "password-reset": {
    title: "Send a password reset code?",
    text: "They get the same email as from “Forgot password”, with a code to choose a new password. You never see or set the password.",
    label: "Send reset code",
    done: "Reset code sent.",
  },
};

/** "Blocked", or "Blocked until 5 Jan" for a timed block */
export const blockedLabel = (u: Pick<UserTarget, "suspendedUntil">) => (u.suspendedUntil ? `Blocked until ${formatDay(u.suspendedUntil)}` : "Blocked");

/** What the signed-in staff member may do to this account */
export function userPermissions(me: { id: string; role: string } | null | undefined, u: Pick<UserTarget, "id" | "role">) {
  const role = me?.role;
  const isSelf = me?.id === u.id;
  const targetIsStaff = u.role !== "USER";
  const canTouch = !isSelf && (!targetIsStaff || role === "SUPER_ADMIN");
  // only customers can be deleted, and only by a super admin: say why when it's not allowed
  const removeBlocked = isSelf
    ? "That's your own account"
    : role !== "SUPER_ADMIN"
      ? "Only a super admin can delete accounts"
      : targetIsStaff
        ? "Remove the staff role first (Edit user → Role)"
        : null;
  return {
    isSelf,
    block: canTouch && (role === "SUPER_ADMIN" || role === "ADMIN"),
    support: canTouch && (role === "SUPER_ADMIN" || role === "ADMIN" || role === "SUPPORT"),
    billing: role === "SUPER_ADMIN" || role === "FINANCE",
    remove: !removeBlocked,
    removeBlocked,
    setRole: !isSelf && role === "SUPER_ADMIN",
  };
}

export const runUserAction = (id: string, action: UserAction | "block", body?: object) =>
  api(`/admin/users/${id}/${action}`, { method: "POST", body, noWorkspace: true });

const field = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";
const DAY = 86400_000;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const DURATIONS: { id: string; label: string; ms: number | null }[] = [
  { id: "forever", label: "Until someone unblocks it", ms: null },
  { id: "1d", label: "1 day", ms: DAY },
  { id: "7d", label: "7 days", ms: 7 * DAY },
  { id: "30d", label: "30 days", ms: 30 * DAY },
  { id: "90d", label: "90 days", ms: 90 * DAY },
];

/** Block with a reason (kept in the admin log), for good or for a while — one account or several */
export function BlockDialog({
  who,
  busy,
  onClose,
  onBlock,
  defaultReason = "",
}: {
  who: string;
  busy: boolean;
  onClose: () => void;
  onBlock: (reason: string, until: string | null) => void;
  defaultReason?: string;
}) {
  const [reason, setReason] = useState(defaultReason);
  const [duration, setDuration] = useState("forever");
  const ms = DURATIONS.find((d) => d.id === duration)?.ms ?? null;
  // the moment the dialog opened: the preview of when the block ends counts from it
  const [openedAt] = useState(() => Date.now());
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onBlock(reason.trim(), ms ? new Date(Date.now() + ms).toISOString() : null);
          }}
          className="space-y-4"
        >
          <DialogHeader>
            <DialogTitle>Block {who}?</DialogTitle>
            <DialogDescription>
              They&apos;re signed out everywhere and can&apos;t sign in or use the API while blocked. Their profiles and data are kept.
            </DialogDescription>
          </DialogHeader>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">For how long</span>
            <select value={duration} onChange={(e) => setDuration(e.target.value)} className={field}>
              {DURATIONS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
            {ms && <span className="block text-xs text-muted-foreground">Unblocked by itself on {formatDateTime(new Date(openedAt + ms).toISOString())}.</span>}
          </label>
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
              {busy && <Loader2 size={14} className="animate-spin" />} Block
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const ROLE_CHOICES: PlatformRole[] = ["USER", "SUPPORT", "FINANCE", "ADMIN", "SUPER_ADMIN"];

/** Change an account's email, role and verified state in one place (each part only if this staff role may) */
function EditUserDialog({
  user: u,
  can,
  onClose,
  onSaved,
  onPlan,
}: {
  user: UserTarget;
  can: ReturnType<typeof userPermissions>;
  onClose: () => void;
  onSaved: () => void;
  onPlan: () => void;
}) {
  const [email, setEmail] = useState(u.email);
  const [role, setRole] = useState<PlatformRole>(u.role);
  const [verify, setVerify] = useState(false);
  const [busy, setBusy] = useState(false);
  const emailChanged = email.trim().toLowerCase() !== u.email.toLowerCase();
  const changed = (can.block && emailChanged) || (can.setRole && role !== u.role) || verify;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const done: string[] = [];
    try {
      // one change at a time: each is checked and written to the admin log on its own
      if (can.block && emailChanged) {
        await api(`/admin/users/${u.id}/email`, { method: "PUT", body: { email: email.trim() }, noWorkspace: true });
        done.push("email changed (signed out everywhere)");
      }
      if (verify) {
        await api(`/admin/users/${u.id}/verify`, { method: "POST", noWorkspace: true });
        done.push("marked verified");
      }
      if (can.setRole && role !== u.role) {
        await api(`/admin/staff/${u.id}`, { method: "PATCH", body: { role }, noWorkspace: true });
        done.push(`role: ${role === "USER" ? "customer" : PLATFORM_ROLE_LABEL[role]}`);
      }
      toast.success(`Saved — ${done.join(", ")}.`);
      onSaved();
      onClose();
    } catch (err) {
      toast.error(done.length ? `Saved ${done.join(", ")}, then: ${errorMessage(err)}` : errorMessage(err));
      if (done.length) onSaved();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={save} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Edit {u.email}</DialogTitle>
            <DialogDescription>Change the email only after you&apos;ve confirmed it&apos;s really the account owner — the old address gets a notice.</DialogDescription>
          </DialogHeader>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">Sign-in email</span>
            <input type="email" required value={email} disabled={!can.block} onChange={(e) => setEmail(e.target.value)} className={`${field} disabled:opacity-60`} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">Role</span>
            <select value={role} disabled={!can.setRole} onChange={(e) => setRole(e.target.value as PlatformRole)} className={`${field} disabled:opacity-60`}>
              {ROLE_CHOICES.map((r) => (
                <option key={r} value={r}>
                  {r === "USER" ? "Customer (no staff role)" : PLATFORM_ROLE_LABEL[r]}
                </option>
              ))}
            </select>
            {!can.setRole && <span className="block text-xs text-muted-foreground">Only a super admin changes roles.</span>}
          </label>
          <div className="space-y-1.5">
            <span className="text-sm font-medium text-foreground">Email verified</span>
            {u.isVerified ? (
              <p className="text-sm text-muted-foreground">Yes</p>
            ) : (
              <label className="flex items-center gap-2 text-sm text-foreground">
                <input type="checkbox" checked={verify} disabled={!can.block} onChange={(e) => setVerify(e.target.checked)} className="size-4 accent-[var(--primary)]" />
                Mark as verified (they own this email)
              </label>
            )}
          </div>
          {can.billing && (
            <div className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-sm">
              <span className="text-foreground">Plan</span>
              <button type="button" onClick={onPlan} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
                <CreditCard size={14} /> Change plan
              </button>
            </div>
          )}
          <DialogFooter>
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={busy || !changed} className="btn-primary">
              {busy && <Loader2 size={14} className="animate-spin" />} Save
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type Details = {
  id: string;
  email: string;
  role: PlatformRole;
  isVerified: boolean;
  createdAt: string;
  suspendedAt: string | null;
  suspendReason: string | null;
  suspendedUntil: string | null;
  twoFactor: boolean;
  subscription: { status: string; currentPeriodEnd: string; plan: { name: string } } | null;
  devices?: { id: string; name: string; client: string; lastSeenAt: string }[];
  loginEvents?: { result: string; createdAt: string; device: string }[];
  usage: { profiles: number; groups: number; proxies: number; extensions: number };
  team: { status: string }[];
  memberOf: { ownerEmail: string }[];
};
type Related = {
  tickets: { id: string; number: number; subject: string; status: string }[] | null;
  invoices: { id: string; number: string; status: string }[] | null;
};

/** A quick look at one account without leaving the list, with its main actions */
function UserDetailsDialog({
  id,
  can,
  onClose,
  onAction,
}: {
  id: string;
  can: ReturnType<typeof userPermissions>;
  onClose: () => void;
  onAction: (a: "edit" | "block" | "unblock" | "sign-out") => void;
}) {
  const { data, error } = useApiData<{ user: Details }>(`/admin/users/${id}`);
  const related = useApiData<Related>(`/admin/users/${id}/related`);
  const u = data?.user;
  const [now] = useState(() => Date.now());
  const planLive = !!u?.subscription && u.subscription.status === "active" && new Date(u.subscription.currentPeriodEnd).getTime() > now;
  const lastIn = u?.loginEvents?.find((e) => e.result === "ok");
  const row = (label: string, value: React.ReactNode) => (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right text-foreground">{value}</span>
    </div>
  );

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="truncate">{u?.email ?? "Account"}</DialogTitle>
          <DialogDescription>{u ? `Joined ${formatDay(u.createdAt)}` : "Loading…"}</DialogDescription>
        </DialogHeader>
        {error ? (
          <p className="text-sm text-destructive">{error}</p>
        ) : !u ? (
          <Loading className="py-8" />
        ) : (
          <div className="max-h-[60vh] space-y-4 overflow-y-auto custom-scrollbar">
            <div className="flex flex-wrap gap-2">
              {u.role !== "USER" && <Pill tone="primary">{PLATFORM_ROLE_LABEL[u.role]}</Pill>}
              {u.suspendedAt ? <Pill tone="danger">{blockedLabel(u)}</Pill> : u.isVerified ? <Pill tone="success">Active</Pill> : <Pill>Not verified</Pill>}
              <Pill tone={u.twoFactor ? "success" : "neutral"}>2FA {u.twoFactor ? "on" : "off"}</Pill>
              <Pill tone={planLive ? "primary" : "neutral"}>{planLive && u.subscription ? `${u.subscription.plan.name} until ${formatDay(u.subscription.currentPeriodEnd)}` : "Free plan"}</Pill>
            </div>
            {u.suspendedAt && (
              <div className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-foreground">
                Blocked {formatDateTime(u.suspendedAt)}
                {u.suspendedUntil ? `, until ${formatDateTime(u.suspendedUntil)}` : ""} — {u.suspendReason || "no reason given"}
              </div>
            )}
            <div className="divide-y divide-border rounded-md border border-border px-3">
              {row("Profiles", u.usage.profiles.toLocaleString())}
              {row("Groups · saved proxies · extensions", `${u.usage.groups} · ${u.usage.proxies} · ${u.usage.extensions}`)}
              {row(
                "Team",
                u.team.length ? `${plural(u.team.filter((m) => m.status === "active").length, "member")}${u.team.some((m) => m.status !== "active") ? ", invites waiting" : ""}` : "Works alone",
              )}
              {u.memberOf.length > 0 && row("Member of", u.memberOf.map((m) => m.ownerEmail).join(", "))}
              {u.loginEvents && row("Last sign-in", lastIn ? `${formatDateTime(lastIn.createdAt)} · ${lastIn.device}` : "Never")}
              {u.devices && row("Signed-in devices", u.devices.length ? u.devices.map((d) => d.name).join(", ") : "None")}
              {related.data?.tickets && row("Support tickets", related.data.tickets.length ? `${related.data.tickets.length}, newest: #${related.data.tickets[0].number} ${related.data.tickets[0].subject}` : "None")}
              {related.data?.invoices && row("Invoices", related.data.invoices.length ? `${related.data.invoices.length} (newest ${related.data.invoices[0].number}, ${related.data.invoices[0].status})` : "None")}
            </div>
          </div>
        )}
        <DialogFooter className="flex-wrap gap-2 sm:justify-between">
          <Link href={`/admin/users/${id}`} className="btn-secondary">
            <ExternalLink size={14} /> Open full page
          </Link>
          {u && (
            <span className="flex flex-wrap gap-2">
              {can.support && (
                <button onClick={() => onAction("sign-out")} className="btn-secondary">
                  <LogOut size={14} /> Sign out
                </button>
              )}
              {(can.block || can.setRole || can.billing) && (
                <button onClick={() => onAction("edit")} className="btn-secondary">
                  <Pencil size={14} /> Edit
                </button>
              )}
              {can.block &&
                (u.suspendedAt ? (
                  <button onClick={() => onAction("unblock")} className="btn-secondary">
                    <ShieldCheck size={14} /> Unblock
                  </button>
                ) : (
                  <button onClick={() => onAction("block")} className="btn-secondary text-destructive">
                    <Ban size={14} /> Block
                  </button>
                ))}
            </span>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type OpenAction = UserAction | "block" | "edit" | "delete" | "details" | "plan";

/**
 * The dialogs behind every account action. `open(action)` shows the right one; `onDone` runs after a change
 * (and `onDeleted` after a delete).
 */
export function useUserActions(
  u: UserTarget | null,
  me: { id: string; role: string } | null | undefined,
  { onDone, onDeleted }: { onDone: () => void; onDeleted: () => void },
) {
  const [action, setAction] = useState<OpenAction | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (a: UserAction | "block", body?: object) => {
    if (!u) return;
    setBusy(true);
    try {
      await runUserAction(u.id, a, body);
      toast.success(a === "block" ? "Account blocked." : USER_ACTION[a].done);
      setAction(null);
      onDone();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const can = u ? userPermissions(me, u) : null;
  const dialogs =
    !u || !can ? null : (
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
        {action === "block" && <BlockDialog who={u.email} busy={busy} onClose={() => setAction(null)} onBlock={(reason, until) => void run("block", { reason, until })} />}
        {action === "edit" && <EditUserDialog user={u} can={can} onClose={() => setAction(null)} onSaved={onDone} onPlan={() => setAction("plan")} />}
        {action === "plan" && <SetPlanDialog userId={u.id} email={u.email} onClose={() => setAction(null)} onSaved={onDone} />}
        {action === "details" && <UserDetailsDialog id={u.id} can={can} onClose={() => setAction(null)} onAction={setAction} />}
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
  const { open, dialogs } = useUserActions(u, me, { onDone: onChanged, onDeleted: onChanged });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button aria-label={`Actions for ${u.email}`} className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground">
            <MoreHorizontal size={16} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuItem onSelect={() => open("details")}>
            <Eye size={14} /> View details
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href={`/admin/users/${u.id}`}>
              <ExternalLink size={14} /> Open full page
            </Link>
          </DropdownMenuItem>
          {(can.block || can.setRole || can.billing || can.support) && <DropdownMenuSeparator />}
          {(can.block || can.setRole || can.billing) && (
            <DropdownMenuItem onSelect={() => open("edit")}>
              <Pencil size={14} /> Edit user
            </DropdownMenuItem>
          )}
          {can.support && (
            <>
              {u.isVerified && !u.suspendedAt && (
                <DropdownMenuItem onSelect={() => open("password-reset")}>
                  <LockKeyhole size={14} /> Send password reset
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={() => open("sign-out")}>
                <LogOut size={14} /> Sign out everywhere
              </DropdownMenuItem>
              {u.twoFactor && (
                <DropdownMenuItem onSelect={() => open("reset-2fa")}>
                  <KeyRound size={14} /> Reset 2FA
                </DropdownMenuItem>
              )}
            </>
          )}
          <DropdownMenuSeparator />
          {can.block &&
            (u.suspendedAt ? (
              <DropdownMenuItem onSelect={() => open("unblock")}>
                <ShieldCheck size={14} /> Unblock
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem variant="destructive" onSelect={() => open("block")}>
                <Ban size={14} /> Block
              </DropdownMenuItem>
            ))}
          {/* shown even when not allowed, greyed with the reason, so it's clear where delete is */}
          <DropdownMenuItem variant="destructive" disabled={!can.remove} onSelect={() => open("delete")} className="h-auto min-h-9 py-1.5">
            <Trash2 size={14} />
            <span className="flex flex-col">
              Delete account
              {can.removeBlocked && <span className="text-[11px] text-muted-foreground">{can.removeBlocked}</span>}
            </span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {dialogs}
    </>
  );
}
