"use client";

import Link from "next/link";
import PageHeader from "@/components/common/PageHeader";
import NoAccess from "@/components/common/RoleGate";
import { Loading } from "@/components/common/Panel";
import ApiKeysPanel from "@/features/account/api/ApiKeysPanel";
import WebhooksPanel from "@/features/account/api/WebhooksPanel";
import { useWorkspace } from "@/features/account/WorkspaceProvider";
import { CAN_MANAGE_TEAM } from "@/lib/roles";

export default function ApiPage() {
  const { ctx } = useWorkspace();
  const role = ctx?.workspace.role;
  const allowed = !!role && CAN_MANAGE_TEAM.includes(role);

  if (!ctx) return <Loading />;
  if (!allowed) return <NoAccess text="Only the team owner and admins can manage API keys and webhooks." />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="API and webhooks"
        description="Connect DiceLogin to your own tools."
        actions={
          <Link href="/docs/api" className="btn-secondary">
            API documentation
          </Link>
        }
      />
      {/* key changes per team: reload the panels when switching */}
      <div key={ctx.workspace.ownerId} className="space-y-6">
        <ApiKeysPanel />
        <WebhooksPanel />
      </div>
    </div>
  );
}
