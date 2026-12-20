"use client";

import { LoginEventsTable, type LoginEvent } from "@/features/account/LoginHistoryPanel";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import toast from "react-hot-toast";
import { ArrowLeft, Ban, Globe, KeyRound, LockKeyhole, LogOut, Mail, Monitor, Pencil, ShieldCheck, Trash2 } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading, Panel, Stat, formatDateTime, formatDay } from "@/components/common/Panel";
import { useAuth } from "@/provider/authProvider";
import { api, errorMessage } from "@/lib/api";
import { PLATFORM_ROLE_LABEL, WORKSPACE_ROLE_LABEL, type PlatformRole, type WorkspaceRole } from "@/lib/roles";
import { useApiData } from "@/lib/useApiData";
import SetPlanDialog from "@/features/admin/SetPlanDialog";
import DirectEmailDialog from "@/features/admin/support/DirectEmailDialog";
import { CustomPlanDialog, hasPriceLock, PriceLockDialog, StaffInvoiceDialog, type LockedSubscription } from "@/features/admin/billing/SalesDialogs";
import { blockedLabel, useUserActions, userPermissions } from "@/features/admin/UserActions";
import { formatMoney } from "@/lib/money";
import CreditPanel from "@/features/admin/billing/CreditPanel";
import GrantPanel from "@/features/admin/billing/GrantPanel";

type Detail = {
  id: string;
  email: string;
  role: PlatformRole;
  isVerified: boolean;
  createdAt: string;
  suspendedAt: string | null;
  suspendReason: string | null;
  suspendedUntil: string | null;
  twoFactor: boolean;
  twoFactorEnabledAt: string | null;
  subscription:
    | (LockedSubscription & {
        planId: string;
        status: string;
        currentPeriodEnd: string;
        cancelAtPeriodEnd: boolean;
        note: string;
      })
    | null;
  /** not shown to finance staff */
  devices?: { id: string; name: string; client: "desktop" | "web"; lastSeenAt: string; lastIp: string | null }[];
  loginEvents?: LoginEvent[];
  usage: { profiles: number; groups: number; proxies: number; extensions: number };
  team: { id: string; email: string; role: WorkspaceRole; status: string; joinedAt: string | null }[];
  memberOf: { ownerId: string; ownerEmail: string; role: WorkspaceRole; joinedAt: string | null }[];
};

type Related = {
  profiles: { id: string; number: number; name: string; browserType: string; os: string; lastOpenedAt: string | null; createdAt: string; group: { name: string } | null }[];
  tickets: { id: string; number: number; subject: string; status: string; priority: string; lastMessageAt: string }[] | null;
  invoices: { id: string; number: string; description: string; total: number; currency: string; status: string; createdAt: string; paidAt: string | null }[] | null;
  payments: { id: string; coin: string; network: string; txId: string; status: string; amountReceived: number | null; createdAt: string; invoice: { number: string } }[] | null;
  log: { id: string; action: string; actorEmail: string; createdAt: string }[] | null;
};

const TONE: Record<string, "success" | "warning" | "danger" | "neutral" | "primary"> = {
  open: "warning",
  pending: "neutral",
  closed: "neutral",
  paid: "success",
  approved: "success",
  rejected: "danger",
  refunded: "neutral",
  void: "neutral",
};

export default function AdminUserPage() {
  const { id } = useParams<{ id: string }>();
  const { user: me } = useAuth();
  const { data, error, loading, reload } = useApiData<{ user: Detail }>(`/admin/users/${id}`);
  const related = useApiData<Related>(`/admin/users/${id}/related`);
  const [busy, setBusy] = useState(false);
  const [settingPlan, setSettingPlan] = useState(false);
  const [selling, setSelling] = useState<"invoice" | "lock" | "custom" | null>(null);
  const [signingOut, setSigningOut] = useState<{ id: string; name: string } | null>(null);
  const [emailing, setEmailing] = useState(false);
  const router = useRouter();
  const [now] = useState(() => Date.now());
  const refresh = () => {
    void reload();
    void related.reload();
  };
  const actions = useUserActions(data?.user ?? null, me, { onDone: refresh, onDeleted: () => router.replace("/admin/users") });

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

  const can = userPermissions(me, u);
  const sub = u.subscription;
  const planLive = !!sub && sub.status === "active" && new Date(sub.currentPeriodEnd).getTime() > now;

  const call = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(done);
      refresh();
      return true;
    } catch (err) {
      toast.error(errorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const rel = related.data;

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
                <button onClick={() => setEmailing(true)} className="btn-secondary">
                  <Mail size={14} /> Send email
                </button>
                <button onClick={() => actions.open("sign-out")} className="btn-secondary">
                  <LogOut size={14} /> Sign out everywhere
                </button>
                {u.isVerified && !u.suspendedAt && (
                  <button onClick={() => actions.open("password-reset")} className="btn-secondary">
                    <LockKeyhole size={14} /> Send password reset
                  </button>
                )}
                {u.twoFactor && (
                  <button onClick={() => actions.open("reset-2fa")} className="btn-secondary">
                    <KeyRound size={14} /> Reset 2FA
                  </button>
                )}
              </>
            )}
            {(can.block || can.setRole || can.billing) && (
              <button onClick={() => actions.open("edit")} className="btn-secondary">
                <Pencil size={14} /> Edit user
              </button>
            )}
            {can.block &&
              (u.suspendedAt ? (
                <button onClick={() => actions.open("unblock")} className="btn-secondary">
                  <ShieldCheck size={14} /> Unblock
                </button>
              ) : (
                <button onClick={() => actions.open("block")} className="btn-secondary text-destructive">
                  <Ban size={14} /> Block
                </button>
              ))}
            <button
              onClick={() => actions.open("delete")}
              disabled={!can.remove}
              title={can.removeBlocked ?? undefined}
              className="btn-secondary text-destructive disabled:opacity-50"
            >
              <Trash2 size={14} /> Delete
            </button>
          </>
        }
      />

      <div className="flex flex-wrap gap-2">
        {u.role !== "USER" && <Pill tone="primary">{PLATFORM_ROLE_LABEL[u.role]}</Pill>}
        {u.suspendedAt ? <Pill tone="danger">{blockedLabel(u)}</Pill> : u.isVerified ? <Pill tone="success">Active</Pill> : <Pill>Not verified</Pill>}
        <Pill tone={u.twoFactor ? "success" : "neutral"}>2FA {u.twoFactor ? "on" : "off"}</Pill>
        <Pill tone={planLive ? "primary" : "neutral"}>
          {planLive && sub ? `${sub.plan.name} until ${formatDay(sub.currentPeriodEnd)}` : "Free plan"}
        </Pill>
        {planLive && sub && hasPriceLock(sub) && (
          <Pill tone="warning">
            Kept price{" "}
            {[sub.priceMonthlyLock !== null && `${formatMoney(sub.priceMonthlyLock)}/mo`, sub.priceYearlyLock !== null && `${formatMoney(sub.priceYearlyLock)}/yr`]
              .filter(Boolean)
              .join(" · ")}
            {sub.priceLockUntil ? ` until ${formatDay(sub.priceLockUntil)}` : ""}
          </Pill>
        )}
        {can.billing && (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <button onClick={() => setSettingPlan(true)} className="text-xs font-medium text-primary hover:underline tap">
              Set plan
            </button>
            <button onClick={() => setSelling("invoice")} className="text-xs font-medium text-primary hover:underline tap">
              Create invoice
            </button>
            {planLive && sub && (
              <button onClick={() => setSelling("lock")} className="text-xs font-medium text-primary hover:underline tap">
                {hasPriceLock(sub) ? "Change kept price" : "Keep a price"}
              </button>
            )}
            <button onClick={() => setSelling("custom")} className="text-xs font-medium text-primary hover:underline tap">
              Custom plan
            </button>
          </span>
        )}
      </div>

      {u.suspendedAt && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-foreground">
          Blocked {formatDateTime(u.suspendedAt)}
          {u.suspendedUntil ? `, unblocked by itself on ${formatDateTime(u.suspendedUntil)}` : " until someone unblocks it"} — {u.suspendReason || "no reason given"}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Profiles" value={u.usage.profiles.toLocaleString()} />
        <Stat label="Groups" value={u.usage.groups} />
        <Stat label="Saved proxies" value={u.usage.proxies} />
        <Stat label="Extensions" value={u.usage.extensions} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {u.devices && (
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
                    {can.support && (
                      <button onClick={() => setSigningOut(d)} className="btn-ghost h-7 px-2 text-xs hover:text-destructive">
                        Sign out
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}

        {u.loginEvents && (
          <Panel title="Sign-in history" description="Last 100 sign-ins and failed attempts" className="xl:col-span-2">
            <LoginEventsTable items={u.loginEvents} />
          </Panel>
        )}

        <Panel
          title="Profiles"
          description={u.usage.profiles > 100 ? `The 100 used most recently, of ${u.usage.profiles.toLocaleString()}` : "Most recently used first"}
          className="xl:col-span-2"
          bodyClassName="p-0"
        >
          {!rel ? (
            related.error ? <p className="p-5 text-sm text-destructive">{related.error}</p> : <Loading className="py-8" />
          ) : rel.profiles.length === 0 ? (
            <p className="p-5 text-sm text-muted-foreground">No profiles.</p>
          ) : (
            <div className="max-h-96 overflow-auto custom-scrollbar">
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
                  {rel.profiles.map((p) => (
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

        {rel?.tickets && (
          <Panel title="Support tickets" description="Newest 20" bodyClassName="p-0">
            {rel.tickets.length === 0 ? (
              <p className="p-5 text-sm text-muted-foreground">None.</p>
            ) : (
              <ul className="divide-y divide-border">
                {rel.tickets.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                    <Link href={`/admin/tickets/${t.id}`} className="min-w-0 flex-1 truncate text-foreground hover:text-primary tap">
                      #{t.number} {t.subject}
                    </Link>
                    {t.priority === "high" && <Pill tone="danger">High</Pill>}
                    <Pill tone={TONE[t.status] ?? "neutral"}>{t.status}</Pill>
                    <span className="text-xs text-muted-foreground">{formatDay(t.lastMessageAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}

        {rel?.invoices && (
          <Panel
            title="Billing"
            description="Newest 20 invoices and crypto payments"
            bodyClassName="p-0"
            actions={
              <Link href={`/admin/billing?tab=invoices&q=${encodeURIComponent(u.email)}`} className="text-xs font-medium text-primary hover:underline tap">
                Open in Billing
              </Link>
            }
          >
            {rel.invoices.length === 0 && (rel.payments ?? []).length === 0 ? (
              <p className="p-5 text-sm text-muted-foreground">No invoices or payments.</p>
            ) : (
              <ul className="divide-y divide-border">
                {rel.invoices.map((i) => (
                  <li key={i.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                    <span className="min-w-0 flex-1 truncate text-foreground">
                      {i.number} <span className="text-muted-foreground">· {i.description}</span>
                    </span>
                    <span className="tabular-nums text-foreground">{formatMoney(i.total, i.currency)}</span>
                    <Pill tone={TONE[i.status] ?? "neutral"}>{i.status}</Pill>
                    <span className="text-xs text-muted-foreground">{formatDay(i.createdAt)}</span>
                  </li>
                ))}
                {(rel.payments ?? []).map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                    <span className="min-w-0 flex-1 truncate text-foreground">
                      {p.coin} {p.network} <span className="text-muted-foreground">· for {p.invoice.number}</span>
                    </span>
                    <Pill tone={TONE[p.status] ?? "neutral"}>{p.status === "pending" ? "to check" : p.status}</Pill>
                    <span className="text-xs text-muted-foreground">{formatDay(p.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}

        {rel?.invoices && <GrantPanel userId={u.id} email={u.email} canEdit={me?.role === "SUPER_ADMIN" || me?.role === "FINANCE"} />}

        {rel?.invoices && <CreditPanel userId={u.id} email={u.email} canAdjust={me?.role === "SUPER_ADMIN" || me?.role === "FINANCE"} />}

        {rel?.log && (
          <Panel
            title="Admin history"
            description="Staff actions on this account, newest 20"
            bodyClassName="p-0"
            actions={
              <Link href={`/admin/log?target=${u.id}`} className="text-xs font-medium text-primary hover:underline tap">
                Full log
              </Link>
            }
          >
            {rel.log.length === 0 ? (
              <p className="p-5 text-sm text-muted-foreground">Nothing yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {rel.log.map((l) => (
                  <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-sm">
                    <code className="font-mono text-xs text-foreground">{l.action}</code>
                    <span className="flex-1 text-xs text-muted-foreground">{l.actorEmail}</span>
                    <span className="text-xs text-muted-foreground">{formatDateTime(l.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}

        <Panel
          title="Team"
          description="People in this account's team"
          bodyClassName="p-0"
          actions={
            <Link href={`/admin/workspaces/${u.id}`} className="text-xs font-medium text-primary hover:underline tap">
              Manage workspace
            </Link>
          }
        >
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

      {settingPlan && <SetPlanDialog userId={u.id} email={u.email} onClose={() => setSettingPlan(false)} onSaved={refresh} />}
      {selling === "invoice" && <StaffInvoiceDialog userId={u.id} email={u.email} onClose={() => setSelling(null)} onSaved={refresh} />}
      {selling === "lock" && sub && <PriceLockDialog sub={sub} email={u.email} onClose={() => setSelling(null)} onSaved={refresh} />}
      {selling === "custom" && <CustomPlanDialog userId={u.id} email={u.email} onClose={() => setSelling(null)} onSaved={refresh} />}
      {emailing && <DirectEmailDialog userId={u.id} email={u.email} onClose={() => setEmailing(false)} />}
      {actions.dialogs}
      <ConfirmDialog
        open={!!signingOut}
        onOpenChange={(o) => !o && setSigningOut(null)}
        title={`Sign out ${signingOut?.name ?? "this device"}?`}
        description="Only this device is signed out; the others stay signed in."
        confirmLabel="Sign out device"
        busy={busy}
        onConfirm={() => {
          const d = signingOut;
          if (d)
            void call(() => api(`/admin/users/${u.id}/devices/${d.id}/sign-out`, { method: "POST", noWorkspace: true }), `${d.name} was signed out.`).then(
              (ok) => ok && setSigningOut(null),
            );
        }}
      />
    </div>
  );
}
