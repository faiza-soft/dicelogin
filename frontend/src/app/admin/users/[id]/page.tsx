"use client";

import { LoginEventsTable, type LoginEvent } from "@/features/account/LoginHistoryPanel";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import toast from "react-hot-toast";
import { ArrowLeft, AtSign, Ban, CheckCircle2, Globe, KeyRound, LogOut, Monitor, Trash2 } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading, Panel, Stat, formatDateTime, formatDay } from "@/components/common/Panel";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/provider/authProvider";
import { api, errorMessage } from "@/lib/api";
import { PLATFORM_ROLE_LABEL, WORKSPACE_ROLE_LABEL, type PlatformRole, type WorkspaceRole } from "@/lib/roles";
import { useApiData } from "@/lib/useApiData";
import SetPlanDialog from "@/features/admin/SetPlanDialog";
import { ChangeEmailDialog, DeleteUserDialog } from "@/features/admin/UserAccountDialogs";

type Detail = {
  id: string;
  email: string;
  role: PlatformRole;
  isVerified: boolean;
  createdAt: string;
  suspendedAt: string | null;
  suspendReason: string | null;
  twoFactor: boolean;
  twoFactorEnabledAt: string | null;
  subscription: {
    planId: string;
    interval: string;
    status: string;
    currentPeriodEnd: string;
    cancelAtPeriodEnd: boolean;
    note: string;
    plan: { name: string };
  } | null;
  devices: { id: string; name: string; client: "desktop" | "web"; lastSeenAt: string; lastIp: string | null }[];
  loginEvents?: LoginEvent[];
  usage: { profiles: number; groups: number; proxies: number; extensions: number };
  team: { id: string; email: string; role: WorkspaceRole; status: string; joinedAt: string | null }[];
  memberOf: { ownerId: string; ownerEmail: string; role: WorkspaceRole; joinedAt: string | null }[];
};

type Action = "sign-out" | "reset-2fa" | "unsuspend" | "verify";

const CONFIRM: Record<Action, { title: string; text: string; label: string; done: string }> = {
  "sign-out": { title: "Sign out everywhere?", text: "Every device signed in to this account will be signed out.", label: "Sign out everywhere", done: "Signed out everywhere." },
  "reset-2fa": {
    title: "Reset two-step sign-in?",
    text: "Only do this after you've confirmed it's really the account owner. Two-step sign-in is turned off and every device is signed out.",
    label: "Reset 2FA",
    done: "Two-step sign-in was reset.",
  },
  unsuspend: { title: "Lift the suspension?", text: "The account can sign in again.", label: "Lift suspension", done: "Suspension lifted." },
  verify: { title: "Mark as verified?", text: "Only if you've confirmed they own this email address.", label: "Mark verified", done: "Marked as verified." },
};

export default function AdminUserPage() {
  const { id } = useParams<{ id: string }>();
  const { user: me } = useAuth();
  const { data, error, loading, reload } = useApiData<{ user: Detail }>(`/admin/users/${id}`);
  const [action, setAction] = useState<Action | null>(null);
  const [suspending, setSuspending] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [settingPlan, setSettingPlan] = useState(false);
  const [editing, setEditing] = useState<"email" | "delete" | null>(null);
  const router = useRouter();
  const [now] = useState(() => Date.now());

  if (loading && !data) return <Loading />;
  // a deleted user or an old link: trying again won't help, so offer the way back instead
  if (!data && (!error || /not found/i.test(error)))
    return (
      <div className="space-y-4">
        <ErrorNote message="This user doesn't exist — the account was deleted or the link is old." />
        <Link href="/admin/users" className="btn-secondary">
          <ArrowLeft size={14} /> Back to users
        </Link>
      </div>
    );
  if (error || !data) return <ErrorNote message={error ?? "Could not load the user."} onRetry={reload} />;
  const u = data.user;

  const role = me?.role;
  const isSelf = me?.id === u.id;
  const targetIsStaff = u.role !== "USER";
  const canTouch = !isSelf && (!targetIsStaff || role === "SUPER_ADMIN");
  const can = {
    suspend: canTouch && (role === "SUPER_ADMIN" || role === "ADMIN"),
    support: canTouch && (role === "SUPER_ADMIN" || role === "ADMIN" || role === "SUPPORT"),
    billing: role === "SUPER_ADMIN" || role === "FINANCE",
    // only customers can be deleted: staff lose their role first
    remove: !isSelf && !targetIsStaff && role === "SUPER_ADMIN",
  };
  const sub = u.subscription;
  const planLive = !!sub && sub.status === "active" && new Date(sub.currentPeriodEnd).getTime() > now;

  const run = async (path: string, body: object | undefined, done: string) => {
    setBusy(true);
    try {
      await api(`/admin/users/${u.id}/${path}`, { method: "POST", body, noWorkspace: true });
      toast.success(done);
      setAction(null);
      setSuspending(false);
      setReason("");
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <Link href="/admin/users" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground tap">
        <ArrowLeft size={14} /> Users
      </Link>
      <PageHeader
        title={u.email}
        description={`Joined ${formatDay(u.createdAt)}`}
        actions={
          <>
            {can.support && (
              <>
                <button onClick={() => setAction("sign-out")} className="btn-secondary">
                  <LogOut size={14} /> Sign out everywhere
                </button>
                {u.twoFactor && (
                  <button onClick={() => setAction("reset-2fa")} className="btn-secondary">
                    <KeyRound size={14} /> Reset 2FA
                  </button>
                )}
              </>
            )}
            {can.suspend && (
              <button onClick={() => setEditing("email")} className="btn-secondary">
                <AtSign size={14} /> Change email
              </button>
            )}
            {can.suspend && !u.isVerified && (
              <button onClick={() => setAction("verify")} className="btn-secondary">
                <CheckCircle2 size={14} /> Mark verified
              </button>
            )}
            {can.suspend &&
              (u.suspendedAt ? (
                <button onClick={() => setAction("unsuspend")} className="btn-secondary">
                  Lift suspension
                </button>
              ) : (
                <button onClick={() => setSuspending(true)} className="btn-secondary text-destructive">
                  <Ban size={14} /> Suspend
                </button>
              ))}
            {can.remove && (
              <button onClick={() => setEditing("delete")} className="btn-secondary text-destructive">
                <Trash2 size={14} /> Delete
              </button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap gap-2">
        {u.role !== "USER" && <Pill tone="primary">{PLATFORM_ROLE_LABEL[u.role]}</Pill>}
        {u.suspendedAt ? <Pill tone="danger">Suspended</Pill> : u.isVerified ? <Pill tone="success">Active</Pill> : <Pill>Not verified</Pill>}
        <Pill tone={u.twoFactor ? "success" : "neutral"}>2FA {u.twoFactor ? "on" : "off"}</Pill>
        <Pill tone={planLive ? "primary" : "neutral"}>
          {planLive && sub ? `${sub.plan.name} until ${formatDay(sub.currentPeriodEnd)}` : "Free plan"}
        </Pill>
        {can.billing && (
          <button onClick={() => setSettingPlan(true)} className="text-xs font-medium text-primary hover:underline tap">
            Set plan
          </button>
        )}
      </div>

      {u.suspendedAt && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-foreground">
          Suspended {formatDateTime(u.suspendedAt)} — {u.suspendReason || "no reason given"}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Profiles" value={u.usage.profiles.toLocaleString()} />
        <Stat label="Groups" value={u.usage.groups} />
        <Stat label="Saved proxies" value={u.usage.proxies} />
        <Stat label="Extensions" value={u.usage.extensions} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Signed-in devices" description="Active in the last 30 days" bodyClassName="p-0">
          {u.devices.length === 0 ? (
            <p className="p-5 text-sm text-muted-foreground">None.</p>
          ) : (
            <ul className="divide-y divide-border">
              {u.devices.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-sm">
                  {d.client === "desktop" ? <Monitor size={15} className="text-muted-foreground" /> : <Globe size={15} className="text-muted-foreground" />}
                  <span className="min-w-0 flex-1 truncate text-foreground">{d.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {formatDateTime(d.lastSeenAt)} {d.lastIp ? `· ${d.lastIp}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Sign-in history" description="Last 100 sign-ins and failed attempts" className="xl:col-span-2">
          <LoginEventsTable items={u.loginEvents ?? []} />
        </Panel>

        <Panel title="Team" description="People in this account's team" bodyClassName="p-0">
          {u.team.length === 0 ? (
            <p className="p-5 text-sm text-muted-foreground">Works alone.</p>
          ) : (
            <ul className="divide-y divide-border">
              {u.team.map((m) => (
                <li key={m.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                  <span className="flex-1 text-foreground">{m.email}</span>
                  <span className="text-xs text-muted-foreground">
                    {WORKSPACE_ROLE_LABEL[m.role]}
                    {m.status === "pending" ? " · invited" : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {u.memberOf.length > 0 && (
          <Panel title="Member of" bodyClassName="p-0">
            <ul className="divide-y divide-border">
              {u.memberOf.map((m) => (
                <li key={m.ownerId} className="flex items-center gap-3 px-5 py-3 text-sm">
                  <Link href={`/admin/users/${m.ownerId}`} className="flex-1 text-foreground hover:text-primary tap">
                    {m.ownerEmail}
                  </Link>
                  <span className="text-xs text-muted-foreground">{WORKSPACE_ROLE_LABEL[m.role]}</span>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>

      {settingPlan && <SetPlanDialog userId={u.id} email={u.email} onClose={() => setSettingPlan(false)} onSaved={() => void reload()} />}

      {editing === "email" && <ChangeEmailDialog userId={u.id} email={u.email} onClose={() => setEditing(null)} onSaved={() => void reload()} />}
      {editing === "delete" && (
        <DeleteUserDialog userId={u.id} email={u.email} onClose={() => setEditing(null)} onDeleted={() => router.replace("/admin/users")} />
      )}

      {action && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setAction(null)}
          title={CONFIRM[action].title}
          description={CONFIRM[action].text}
          confirmLabel={CONFIRM[action].label}
          busy={busy}
          onConfirm={() => void run(action, undefined, CONFIRM[action].done)}
        />
      )}

      <Dialog open={suspending} onOpenChange={(o) => !busy && setSuspending(o)}>
        <DialogContent className="sm:max-w-md">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run("suspend", { reason: reason.trim() }, "Account suspended.");
            }}
            className="space-y-4"
          >
            <DialogHeader>
              <DialogTitle>Suspend {u.email}?</DialogTitle>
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
                className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus:border-foreground/40"
              />
            </label>
            <DialogFooter>
              <button type="button" onClick={() => setSuspending(false)} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={busy || reason.trim().length < 3} className="btn-secondary text-destructive disabled:opacity-60">
                Suspend account
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
