"use client";

import Link from "next/link";
import { ArrowRight, Download, KeyRound, Mail, ShieldAlert } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import Meter from "@/components/common/Meter";
import { ErrorNote, Loading, Panel, Stat, formatDay } from "@/components/common/Panel";
import { useWorkspace } from "@/features/account/WorkspaceProvider";
import { WORKSPACE_ROLE_LABEL, type WorkspaceRole } from "@/lib/roles";
import { useApiData } from "@/lib/useApiData";

type Overview = {
  account: { email: string; createdAt: string; twoFactorEnabled: boolean; devices: number };
  workspace: {
    ownerId: string;
    ownerEmail: string;
    role: WorkspaceRole;
    plan: { id: string; name: string; profileLimit: number; memberLimit: number; renewsAt: string | null; freeUntil: string | null };
    totalProfiles?: number;
    profiles: number;
    groups?: number;
    members?: number;
    proxies?: number;
    extensions?: number;
  };
};

export default function AccountOverviewPage() {
  const { ctx } = useWorkspace();
  const { data, error, loading, reload } = useApiData<Overview>("/account/overview", ctx?.workspace.ownerId);

  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorNote message={error ?? "Could not load your account."} onRetry={reload} />;

  const { account, workspace } = data;
  const own = workspace.role === "OWNER";
  const invitations = ctx?.invitations ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description={own ? `Signed in as ${account.email}` : `Working in ${workspace.ownerEmail}'s team as ${WORKSPACE_ROLE_LABEL[workspace.role]}`}
      />

      {invitations.length > 0 && (
        <Link
          href="/account/workspaces"
          className="flex items-center gap-3 rounded-lg border border-info/30 bg-info/5 px-4 py-3 text-sm text-foreground hover:bg-info/10"
        >
          <Mail size={16} className="text-info" />
          <span className="flex-1">
            You have {invitations.length} team invitation{invitations.length > 1 ? "s" : ""} waiting.
          </span>
          <ArrowRight size={14} />
        </Link>
      )}

      {!account.twoFactorEnabled && (
        <Link
          href="/account/security"
          className="flex items-center gap-3 rounded-lg border border-warning/30 bg-warning/5 px-4 py-3 text-sm text-foreground hover:bg-warning/10"
        >
          <ShieldAlert size={16} className="text-warning" />
          <span className="flex-1">Turn on two-step sign-in to keep your account safe even if your password leaks.</span>
          <ArrowRight size={14} />
        </Link>
      )}

      {workspace.totalProfiles !== undefined && workspace.members !== undefined && (
        <Panel
          title={`${workspace.plan.name} plan`}
          description={
            workspace.plan.freeUntil
              ? `Everything free until ${formatDay(workspace.plan.freeUntil)}`
              : workspace.plan.renewsAt
                ? `Paid until ${formatDay(workspace.plan.renewsAt)}`
                : own
                  ? "No plan — choose one to open profiles"
                  : undefined
          }
          actions={
            own && (
              <Link href="/account/billing" className="btn-secondary">
                {workspace.plan.id === "free" ? "Upgrade" : "Manage plan"}
              </Link>
            )
          }
        >
          <div className="grid gap-5 md:grid-cols-2">
            <Meter label="Profiles" used={workspace.totalProfiles} limit={workspace.plan.profileLimit} />
            <Meter label="Team members" used={workspace.members - 1} limit={workspace.plan.memberLimit} />
          </div>
        </Panel>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label={own ? "Profiles" : "Profiles you can see"} value={workspace.profiles.toLocaleString()} />
        {workspace.members !== undefined && <Stat label="Team members" value={workspace.members} hint="including the owner" />}
        {workspace.groups !== undefined && <Stat label="Groups" value={workspace.groups} />}
        {workspace.proxies !== undefined && <Stat label="Saved proxies" value={workspace.proxies} />}
        {workspace.extensions !== undefined && <Stat label="Extensions" value={workspace.extensions} />}
        <Stat label="Your signed-in devices" value={account.devices} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Your account">
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Email</dt>
              <dd className="truncate font-medium text-foreground">{account.email}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Member since</dt>
              <dd className="text-foreground">{formatDay(account.createdAt)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Two-step sign-in</dt>
              <dd className={account.twoFactorEnabled ? "font-medium text-success" : "text-muted-foreground"}>
                {account.twoFactorEnabled ? "On" : "Off"}
              </dd>
            </div>
          </dl>
        </Panel>
        <Panel title="Quick links">
          <div className="grid gap-2 sm:grid-cols-2">
            <Link href="/account/downloads" className="btn-secondary justify-start">
              <Download size={15} /> Download the app
            </Link>
            <Link href="/account/security" className="btn-secondary justify-start">
              <KeyRound size={15} /> Password and 2FA
            </Link>
            <Link href="/docs/getting-started" className="btn-secondary justify-start">
              Getting started guide
            </Link>
            <Link href="/docs/team" className="btn-secondary justify-start">
              Team and roles guide
            </Link>
          </div>
        </Panel>
      </div>
    </div>
  );
}
