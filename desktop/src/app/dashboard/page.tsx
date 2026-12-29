"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AxiosError } from "axios";
import {
  ArrowRight,
  CalendarPlus,
  Globe,
  AppWindow,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Square,
  TriangleAlert,
  Zap,
} from "lucide-react";
import api from "@/lib/api";
import { useCan } from "@/store/workspaceStore";
import { useAuth } from "@/provider/authProvider";
import { useRunStore } from "@/store/runStore";
import { engineName } from "@/constants/engines";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import { btn } from "@/components/common/buttons";
import { cn } from "@/lib/utils";
import { tr } from "@/i18n/t";

type Profile = {
  id: string;
  name: string;
  os: string;
  browserType: string;
  browserVersion: number;
  createdAt: string;
  proxy: { host: string | null } | null;
};

const OS_LABEL: Record<string, string> = {
  windows: "Windows",
  mac: "macOS",
  linux: "Linux",
  android: "Android",
  ios: "iOS",
};

export default function OverviewPage() {
  const { user } = useAuth();
  const can = useCan();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loadedAt, setLoadedAt] = useState(0); // "এই সপ্তাহ" হিসাবের ভিত্তি — render-এ Date.now() নয়
  const run = useRunStore((s) => s.run);
  const openProfile = useRunStore((s) => s.open);
  const stopProfile = useRunStore((s) => s.stop);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get("/profiles");
      setProfiles(data.profiles ?? []);
      setLoadedAt(Date.now());
    } catch (err) {
      setError((err as AxiosError<{ message?: string }>).response?.data?.message || tr("Could not load your data."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const stats = useMemo(() => {
    const weekAgo = loadedAt - 7 * 24 * 60 * 60 * 1000;
    const byOs = new Map<string, number>();
    profiles.forEach((p) => byOs.set(p.os, (byOs.get(p.os) ?? 0) + 1));
    return {
      total: profiles.length,
      running: profiles.filter((p) => run[p.id] === "running").length,
      withProxy: profiles.filter((p) => p.proxy?.host).length,
      thisWeek: profiles.filter((p) => new Date(p.createdAt).getTime() >= weekAgo).length,
      byOs: [...byOs.entries()].sort((a, b) => b[1] - a[1]),
      recent: profiles.slice(0, 5), // API createdAt desc
    };
  }, [profiles, run, loadedAt]);

  const name = user?.email?.split("@")[0];

  return (
    <div className="space-y-5">
      <PageHeader
        title={name ? tr("Hello, {name}", { name }) : tr("Overview")}
        description={tr("A quick look at your browser profiles.")}
        actions={
          <>
            <button onClick={load} disabled={loading} className={btn.icon} title={tr("Refresh")}>
              <RefreshCw size={16} className={cn(loading && "animate-spin")} />
            </button>
            {can.edit && (
              <Link href="/dashboard/new-profiles" className={btn.primary}>
                <Plus size={16} /> {tr("New profile")}
              </Link>
            )}
          </>
        }
      />

      {error ? (
        <div className="rounded-lg border border-border bg-card">
          <EmptyState
            icon={TriangleAlert}
            title={tr("Overview could not be loaded")}
            description={error}
            action={
              <button onClick={load} className={btn.secondary}>
                <RefreshCw size={16} /> {tr("Try again")}
              </button>
            }
          />
        </div>
      ) : (
        <>
          {/* Stat cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard icon={AppWindow} label={tr("Total profiles")} value={stats.total} loading={loading} />
            <StatCard icon={Zap} label={tr("Running now")} value={stats.running} loading={loading} accent />
            <StatCard icon={Globe} label={tr("Using a proxy")} value={stats.withProxy} loading={loading} />
            <StatCard icon={CalendarPlus} label={tr("Created this week")} value={stats.thisWeek} loading={loading} />
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            {/* Recent profiles */}
            <section className="overflow-hidden rounded-lg border border-border bg-card xl:col-span-2">
              <header className="flex items-center justify-between border-b border-border px-4 py-3">
                <h3 className="text-sm font-semibold text-foreground">{tr("Recent profiles")}</h3>
                <Link href="/dashboard/profiles" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                  {tr("View all")} <ArrowRight size={12} />
                </Link>
              </header>
              {loading ? (
                <div className="flex items-center justify-center py-14 text-muted-foreground">
                  <Loader2 size={18} className="animate-spin" />
                </div>
              ) : stats.recent.length === 0 ? (
                <EmptyState
                  icon={AppWindow}
                  title={tr("No profiles yet")}
                  description={tr("Create a profile to get a separate browser with its own cookies and proxy.")}
                  action={
                    can.edit && (
                      <Link href="/dashboard/new-profiles" className={btn.primary}>
                        <Plus size={16} /> {tr("New profile")}
                      </Link>
                    )
                  }
                />
              ) : (
                <ul className="divide-y divide-border">
                  {stats.recent.map((p) => {
                    const state = run[p.id] ?? "idle";
                    const busy = state === "starting" || state === "stopping";
                    return (
                      <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted font-heading text-sm font-semibold text-muted-foreground">
                          {(p.name || "U").charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-foreground">{p.name || tr("Untitled profile")}</p>
                          <p className="text-xs text-muted-foreground">
                            {engineName(p.browserType)} {p.browserVersion} ·{" "}
                            {OS_LABEL[p.os] ?? p.os} · {p.proxy?.host ? tr("Proxy") : tr("Direct")}
                          </p>
                        </div>
                        {state === "running" && (
                          <span className="hidden items-center gap-1.5 text-xs font-medium text-success sm:inline-flex">
                            <span className="size-1.5 rounded-full bg-success" /> {tr("Running")}
                          </span>
                        )}
                        <button
                          disabled={busy}
                          onClick={() => (state === "running" ? stopProfile(p.id) : openProfile(p.id))}
                          className={cn(
                            "inline-flex h-8 w-20 items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-colors",
                            state === "running"
                              ? "border border-border bg-card text-foreground hover:bg-accent"
                              : "bg-primary text-primary-foreground hover:bg-primary-hover",
                            busy && "border border-border bg-card text-muted-foreground",
                          )}
                        >
                          {busy ? (
                            <Loader2 size={13} className="animate-spin" />
                          ) : state === "running" ? (
                            <>
                              <Square size={12} /> {tr("Stop")}
                            </>
                          ) : (
                            <>
                              <Play size={12} /> {tr("Open")}
                            </>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* OS breakdown + quick links */}
            <div className="space-y-4">
              <section className="rounded-lg border border-border bg-card p-4">
                <h3 className="text-sm font-semibold text-foreground">{tr("By operating system")}</h3>
                {loading ? (
                  <div className="mt-4 space-y-3">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="h-2 animate-pulse rounded-full bg-muted" />
                    ))}
                  </div>
                ) : stats.byOs.length === 0 ? (
                  <p className="mt-3 text-sm text-muted-foreground">{tr("No data yet.")}</p>
                ) : (
                  <ul className="mt-4 space-y-3">
                    {stats.byOs.map(([os, count]) => (
                      <li key={os}>
                        <div className="mb-1 flex justify-between text-xs">
                          <span className="text-foreground">{OS_LABEL[os] ?? os}</span>
                          <span className="tabular-nums text-muted-foreground">{count}</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{ width: `${Math.max(6, (count / stats.total) * 100)}%` }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="rounded-lg border border-border bg-card p-4">
                <h3 className="text-sm font-semibold text-foreground">{tr("Shortcuts")}</h3>
                <div className="mt-3 grid gap-2">
                  {can.edit && (
                    <Link href="/dashboard/new-profiles" className={cn(btn.secondary, "justify-start")}>
                      <Plus size={16} className="text-primary" /> {tr("Create a profile")}
                    </Link>
                  )}
                  <Link href="/dashboard/profiles" className={cn(btn.secondary, "justify-start")}>
                    <AppWindow size={16} className="text-primary" /> {tr("Manage profiles")}
                  </Link>
                </div>
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  loading,
  accent,
}: {
  icon: React.ComponentType<{ size?: number; className?: string }>;
  label: string;
  value: number;
  loading: boolean;
  accent?: boolean;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <span className={cn("flex size-7 items-center justify-center rounded-md", accent ? "bg-primary-soft text-primary" : "bg-muted text-muted-foreground")}>
          <Icon size={15} />
        </span>
      </div>
      {loading ? (
        <div className="mt-3 h-7 w-12 animate-pulse rounded bg-muted" />
      ) : (
        <p className="mt-2 font-heading text-2xl font-semibold tabular-nums text-foreground">{value}</p>
      )}
    </div>
  );
}
