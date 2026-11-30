"use client";

import PageHeader from "@/components/common/PageHeader";
import { useAuth } from "@/provider/authProvider";
import { useWorkspace } from "@/features/account/WorkspaceProvider";
import { WORKSPACE_ROLE_LABEL } from "@/lib/roles";

export default function AccountOverviewPage() {
  const { user } = useAuth();
  const { ctx } = useWorkspace();
  return (
    <div className="space-y-6">
      <PageHeader title="Overview" description={user?.email} />
      {ctx && (
        <div className="rounded-lg border border-border bg-card p-5">
          <p className="text-sm text-muted-foreground">Current team</p>
          <p className="mt-1 font-medium text-foreground">
            {ctx.workspace.ownerEmail} · {WORKSPACE_ROLE_LABEL[ctx.workspace.role]}
          </p>
        </div>
      )}
    </div>
  );
}
