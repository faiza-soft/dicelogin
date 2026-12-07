"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Download, Loader2 } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import NoAccess from "@/components/common/RoleGate";
import { ErrorNote, Loading, Panel, Stat } from "@/components/common/Panel";
import UsageChart from "@/features/account/UsageChart";
import { useWorkspace } from "@/features/account/WorkspaceProvider";
import { API_URL, api, errorMessage, readWorkspace } from "@/lib/api";
import { CAN_MANAGE_TEAM } from "@/lib/roles";

type Usage = {
  days: number;
  totals: { opens: number; hours: number; profiles: number; truncated: boolean };
  byDay: { date: string; opens: number; hours: number }[];
  topProfiles: { profileId: string; name: string; opens: number; hours: number }[];
  byMember: { email: string; opens: number; hours: number }[];
};

const RANGES = [7, 30, 90] as const;

const fmtHours = (h: number) => (h < 1 ? `${Math.round(h * 60)} min` : `${h.toLocaleString(undefined, { maximumFractionDigits: 1 })} h`);

export default function UsagePage() {
  const { ctx } = useWorkspace();
  const role = ctx?.workspace.role;
  const allowed = !!role && CAN_MANAGE_TEAM.includes(role);
  const ownerId = ctx?.workspace.ownerId;
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const [data, setData] = useState<Usage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const load = useCallback(async () => {
    if (!allowed) return;
    setError(null);
    try {
      setData(await api<Usage>("/usage", { query: { days } }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [allowed, days]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reload when the range or team changes
    void load();
  }, [load, ownerId]);

  const downloadCsv = async () => {
    setDownloading(true);
    try {
      const ws = readWorkspace();
      const res = await fetch(`${API_URL.replace(/\/$/, "")}/usage/sessions.csv?days=${days}`, {
        credentials: "include",
        headers: ws ? { "X-DiceLogin-Workspace": ws } : {},
      });
      if (!res.ok) throw new Error("Could not download the file.");
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `dicelogin-usage-${days}d.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDownloading(false);
    }
  };

  if (!ctx) return <Loading />;
  if (!allowed) return <NoAccess text="Only the team owner and admins can see usage." />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Usage"
        description="How long profiles were open in this team, from the DiceLogin app on every computer."
        actions={
          <div className="flex items-center gap-2">
            <div role="radiogroup" aria-label="Time range" className="flex rounded-md border border-border bg-card p-0.5">
              {RANGES.map((r) => (
                <button
                  key={r}
                  role="radio"
                  aria-checked={days === r}
                  onClick={() => setDays(r)}
                  className={`rounded px-2.5 py-1 text-sm pointer-coarse:py-2.5 ${days === r ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {r} days
                </button>
              ))}
            </div>
            <button onClick={downloadCsv} disabled={downloading} className="btn-secondary">
              {downloading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} CSV
            </button>
          </div>
        }
      />

      {error ? (
        <ErrorNote message={error} onRetry={load} />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat label="Time open" value={fmtHours(data.totals.hours)} hint={`Last ${data.days} days`} />
            <Stat label="Times opened" value={data.totals.opens.toLocaleString()} />
            <Stat label="Profiles used" value={data.totals.profiles.toLocaleString()} />
          </div>
          {data.totals.truncated && (
            <p className="text-sm text-muted-foreground">Only the newest 50,000 sessions are counted. Download the CSV for a shorter range to see all.</p>
          )}

          <Panel>
            <UsageChart days={data.byDay} />
          </Panel>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Most-used profiles" description="By time open.">
              <UsageTable rows={data.topProfiles.map((p) => ({ key: p.profileId, label: p.name || "Untitled profile", opens: p.opens, hours: p.hours }))} />
            </Panel>
            <Panel title="By person" description="Who opened profiles.">
              <UsageTable rows={data.byMember.map((m) => ({ key: m.email, label: m.email, opens: m.opens, hours: m.hours }))} />
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}

function UsageTable({ rows }: { rows: { key: string; label: string; opens: number; hours: number }[] }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">Nothing opened in this time.</p>;
  return (
    <table className="w-full text-left text-sm">
      <thead>
        <tr className="border-b border-border text-xs font-medium text-muted-foreground">
          <th className="py-2 pr-3">Name</th>
          <th className="py-2 pr-3 text-right">Opens</th>
          <th className="py-2 text-right">Time open</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key} className="border-b border-border last:border-0">
            <td className="max-w-0 truncate py-2.5 pr-3 text-foreground">{r.label}</td>
            <td className="py-2.5 pr-3 text-right tabular-nums text-muted-foreground">{r.opens.toLocaleString()}</td>
            <td className="py-2.5 text-right tabular-nums text-foreground">{fmtHours(r.hours)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
