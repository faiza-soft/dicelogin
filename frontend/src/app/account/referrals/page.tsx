"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Check, Copy, Gift } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import { ErrorNote, Loading, Panel, Stat, formatDay } from "@/components/common/Panel";
import { formatMoney } from "@/lib/money";
import { useApiData } from "@/lib/useApiData";

type Referrals = {
  settings: { enabled: boolean; rewardPercent: number; months: number; welcomePercent: number; holdDays: number };
  code: string | null;
  balance: { available: number; waiting: number };
  earned: number;
  invited: { email: string; joinedAt: string; paid: boolean }[];
  history: { id: string; amount: number; kind: string; note: string; availableAt: string; createdAt: string }[];
};

const KIND: Record<string, string> = {
  referral: "Referral reward",
  spent: "Used on an invoice",
  returned: "Given back (refund)",
  reversed: "Taken back (refund)",
  manual: "From DiceLogin",
};

/** Account → Referrals: your link, who joined with it, and your credit */
export default function ReferralsPage() {
  const { data, error, loading, reload } = useApiData<Referrals>("/billing/referrals");
  const [copied, setCopied] = useState(false);
  // when the page opened: a reward still waiting shows its date
  const [now] = useState(() => Date.now());

  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorNote message={error ?? "Could not load referrals."} onRetry={reload} />;
  const s = data.settings;
  const link = data.code && typeof window !== "undefined" ? `${window.location.origin}/?ref=${data.code}` : "";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast.success("Link copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy — select the link and copy it yourself.");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Referrals" description="Invite people to DiceLogin and earn credit for your own plan." />

      {s.enabled && data.code ? (
        <Panel
          title="Your link"
          description={`Anyone who signs up with it gets ${s.welcomePercent}% off their first payment. You get ${s.rewardPercent}% of everything they pay in their first ${s.months} months, as credit for your plan.`}
        >
          <div className="flex flex-col gap-2 sm:flex-row">
            <input readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Your referral link" className="h-9 min-w-0 flex-1 rounded-md border border-input bg-muted/40 px-3 font-mono text-sm" />
            <button type="button" onClick={() => void copy()} className="btn-primary h-9 shrink-0">
              {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy link"}
            </button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Your code is <span className="font-mono font-medium text-foreground">{data.code}</span>. Credit can be used {s.holdDays} days after their payment and comes off your next invoice by itself. It can&apos;t be paid out.
          </p>
        </Panel>
      ) : (
        <Panel title="Referrals are paused">
          <p className="text-sm text-muted-foreground">New referral links don&apos;t earn credit right now. Credit you already have still comes off your next invoice.</p>
        </Panel>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Credit you can use" value={formatMoney(data.balance.available)} hint="comes off your next invoice" />
        <Stat label="Credit on its way" value={formatMoney(data.balance.waiting)} hint={`usable ${s.holdDays} days after their payment`} />
        <Stat label="Earned so far" value={formatMoney(data.earned)} />
        <Stat label="People who joined" value={data.invited.length} hint={`${data.invited.filter((i) => i.paid).length} paying`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Who joined with your link">
          {data.invited.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Gift size={16} /> Nobody yet. Share your link with people who need many browser profiles.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {data.invited.map((i, n) => (
                <li key={n} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0 truncate text-foreground">{i.email}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {formatDay(i.joinedAt)} · {i.paid ? <span className="font-medium text-success">paying</span> : "not paying yet"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Credit history">
          {data.history.length === 0 ? (
            <p className="text-sm text-muted-foreground">No credit yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {data.history.map((h) => (
                <li key={h.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="block text-foreground">{KIND[h.kind] ?? h.kind}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {formatDay(h.createdAt)}
                      {h.note ? ` · ${h.note}` : ""}
                      {h.amount > 0 && new Date(h.availableAt).getTime() > now ? ` · usable from ${formatDay(h.availableAt)}` : ""}
                    </span>
                  </span>
                  <span className={h.amount < 0 ? "shrink-0 tabular-nums text-muted-foreground" : "shrink-0 font-medium tabular-nums text-success"}>
                    {h.amount < 0 ? "−" : "+"}
                    {formatMoney(Math.abs(h.amount))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
