import Link from "next/link";
import { Folder } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import { btn } from "@/components/common/buttons";

// Group API এখনো backend-এ নেই (PROJECT_PLAN.md §7 — R2) — তাই সৎ empty state
export default function GroupsPage() {
  return (
    <div className="space-y-4">
      <PageHeader title="Groups" description="Organize profiles and control who on your team can open them." />
      <div className="rounded-lg border border-border bg-card">
        <EmptyState
          icon={Folder}
          title="Groups are coming soon"
          description="You'll be able to sort profiles into groups and give team members access per group. For now, all profiles are ungrouped."
          action={
            <Link href="/dashboard/profiles" className={btn.secondary}>
              Back to profiles
            </Link>
          }
        />
      </div>
    </div>
  );
}
