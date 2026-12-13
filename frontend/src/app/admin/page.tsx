"use client";

import Link from "next/link";
import { ArrowUpRight, Bug, CreditCard, Flag, LifeBuoy, UserCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import { ErrorNote, Loading, Panel, Stat } from "@/components/common/Panel";
import DayChart from "@/features/admin/DayChart";
import type { AdminCounts } from "@/features/admin/useAdminCounts";
import { formatMoney } from "@/lib/money";
import { useApiData } from "@/lib/useApiData";
import { cn } from "@/lib/utils";

type Stats = {
  users: { total: number; verified: number; blocked: number; new7: number; new30: number; active7: number };
  profiles: number;
  teams: number;
  staff: number;
  signups: { day: string; signups: number }[];
  /** only the sections this staff member's role opens */
  work: AdminCounts;
  /** finance roles only */
  money?: {
    mrr: number;
    revenue30: number;
    revenuePrev30: number;
    paidInvoices30: number;
    activeSubscriptions: number;
    openInvoices: number;
    byPlan: Record<string, number>;
    revenue: { day: string; amount: number }[];
  };
};

const n = (v: number) => v.toLocaleString();

/** A card of things waiting; the whole card opens the list already filtered */
function WorkCard({
  href,
  icon: Icon,
  label,
  count,
  hint,
  quiet,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  count: number;
  hint: string;
  /** a number to know, not a job: never highlighted */
  quiet?: boolean;
}) {
  const waiting = count > 0 && !quiet;
  return (
    <Link
      href={href}
      className={cn(
        "group flex items-start gap-3 rounded-lg border bg-card p-5 transition-colors hover:border-foreground/25",
        waiting ? "border-primary/40" : "border-border",
      )}
    >
      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-md", waiting ? "bg-primary-soft text-primary" : "bg-muted text-muted-foreground")}>
        <Icon size={17} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
          {label}
          <ArrowUpRight size={14} className="opacity-0 transition-opacity group-hover:opacity-100" />
        </span>
        <span className="mt-1 block text-2xl font-semibold text-foreground">{n(count)}</span>
        <span className="mt-0.5 block text-xs text-subtle-foreground">{hint}</span>
      </span>
    </Link>
  );
}

/** "+25% on the 30 days before" — or the amount when there was nothing before */
const change = (now: number, before: number) => {
  if (before <= 0) return now > 0 ? "nothing the 30 days before" : "the same as the 30 days before";
  const pct = Math.round(((now - before) / before) * 100);
  return pct === 0 ? "the same as the 30 days before" : `${pct > 0 ? "+" : ""}${pct}% on the 30 days before`;
};

export default function AdminDashboardPage() {
  const { data, error, loading, reload } = useApiData<Stats>("/admin/stats");
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorNote message={error ?? "Could not load the dashboard."} onRetry={reload} />;
  const { work, money } = data;

  const cards = [
    work.payments !== undefined && (
      <WorkCard key="payments" href="/admin/billing?tab=payments" icon={CreditCard} label="Payments to check" count={work.payments} hint="sent by customers, not approved yet" />
    ),
    work.tickets !== undefined && (
      <WorkCard key="tickets" href="/admin/tickets" icon={LifeBuoy} label="Tickets to answer" count={work.tickets} hint={`${n(work.ticketsUnassigned ?? 0)} not assigned to anyone`} />
    ),
    work.ticketsMine !== undefined && (
      <WorkCard key="mine" href="/admin/tickets?assigned=me" icon={UserCheck} label="Assigned to you" count={work.ticketsMine} hint="tickets waiting for your reply" />
    ),
    work.abuse !== undefined && <WorkCard key="abuse" href="/admin/abuse" icon={Flag} label="New abuse reports" count={work.abuse} hint="nobody has looked at them yet" />,
    work.errors24h !== undefined && <WorkCard key="errors" href="/admin/errors" icon={Bug} label="App errors" count={work.errors24h} hint="reports in the last 24 hours" quiet />,
  ].filter(Boolean);

  const plans = money ? Object.entries(money.byPlan).sort((a, b) => b[1] - a[1]) : [];

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" description="What needs doing, the money and DiceLogin at a glance." />

      {cards.length > 0 && (
        <section aria-labelledby="work" className="space-y-3">
          <h2 id="work" className="text-sm font-semibold text-foreground">
            Waiting for staff
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">{cards}</div>
        </section>
      )}

      {money && (
        <section aria-labelledby="money" className="space-y-3">
          <h2 id="money" className="text-sm font-semibold text-foreground">
            Money
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Monthly recurring revenue" value={formatMoney(money.mrr)} hint="yearly plans counted per month" />
            <Stat label="Revenue, last 30 days" value={formatMoney(money.revenue30)} hint={change(money.revenue30, money.revenuePrev30)} />
            <Stat
              label="Paying accounts"
              value={n(money.activeSubscriptions)}
              hint={plans.length ? plans.map(([name, count]) => `${name} ${n(count)}`).join(" · ") : "none yet"}
            />
            <Stat label="Paid invoices, 30 days" value={n(money.paidInvoices30)} hint={`${n(money.openInvoices)} unpaid now`} />
          </div>
          <Panel>
            <DayChart
              title="Money in, last 30 days"
              days={money.revenue.map((d) => ({ day: d.day, value: d.amount }))}
              format={(v) => formatMoney(v)}
              total={`${formatMoney(money.revenue30)} after refunds`}
            />
          </Panel>
        </section>
      )}

      <section aria-labelledby="customers" className="space-y-3">
        <h2 id="customers" className="text-sm font-semibold text-foreground">
          Customers
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Accounts" value={n(data.users.verified)} hint={`${n(data.users.total - data.users.verified)} not verified`} />
          <Stat label="New this week" value={n(data.users.new7)} hint={`${n(data.users.new30)} in 30 days`} />
          <Stat label="Active this week" value={n(data.users.active7)} hint="used the app or site in 7 days" />
          <Stat label="Profiles" value={n(data.profiles)} hint="not in the trash" />
          <Stat label="Teams" value={n(data.teams)} hint="accounts with members" />
          <Stat label="Blocked" value={n(data.users.blocked)} />
          <Stat label="Staff" value={n(data.staff)} />
        </div>
        <Panel>
          <DayChart title="Sign-ups, last 30 days" days={data.signups.map((d) => ({ day: d.day, value: d.signups }))} />
        </Panel>
      </section>
    </div>
  );
}
