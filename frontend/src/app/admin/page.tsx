"use client";

import PageHeader from "@/components/common/PageHeader";
import { ErrorNote, Loading, Panel, Stat } from "@/components/common/Panel";
import SignupsChart from "@/features/admin/SignupsChart";
import { useApiData } from "@/lib/useApiData";

type Stats = {
  users: { total: number; verified: number; suspended: number; new7: number; new30: number; active7: number };
  profiles: number;
  teams: number;
  staff: number;
  signups: { day: string; signups: number }[];
};

export default function AdminDashboardPage() {
  const { data, error, loading, reload } = useApiData<Stats>("/admin/stats");
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorNote message={error ?? "Could not load the dashboard."} onRetry={reload} />;
  const n = (v: number) => v.toLocaleString();

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" description="DiceLogin at a glance." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Accounts" value={n(data.users.verified)} hint={`${n(data.users.total - data.users.verified)} not verified`} />
        <Stat label="New this week" value={n(data.users.new7)} hint={`${n(data.users.new30)} in 30 days`} />
        <Stat label="Active this week" value={n(data.users.active7)} hint="used the app or site in 7 days" />
        <Stat label="Profiles" value={n(data.profiles)} hint="not in the trash" />
        <Stat label="Teams" value={n(data.teams)} hint="accounts with members" />
        <Stat label="Suspended" value={n(data.users.suspended)} />
        <Stat label="Staff" value={n(data.staff)} />
      </div>
      <Panel>
        <SignupsChart days={data.signups} />
      </Panel>
    </div>
  );
}
