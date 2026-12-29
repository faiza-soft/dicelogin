"use client";

import { useState } from "react";
import PageHeader from "@/components/common/PageHeader";
import RunsTab from "@/features/automation/RunsTab";
import FlowsTab from "@/features/automation/FlowsTab";
import SchedulesTab from "@/features/automation/SchedulesTab";
import ScriptsTab from "@/features/automation/ScriptsTab";
import WorkerToggle from "@/features/automation/WorkerToggle";
import { readWorkerSettings } from "@/lib/taskWorker";
import { cn } from "@/lib/utils";
import { tr } from "@/i18n/t";

const TABS = [
  { id: "runs", label: tr("Runs") },
  { id: "flows", label: tr("Flows") },
  { id: "schedules", label: tr("Schedules") },
  { id: "scripts", label: tr("Scripts") },
] as const;

type Tab = (typeof TABS)[number]["id"];

export default function AutomationPage() {
  // the tab is kept in the address (?tab=flows), so a reload stays on it
  const [tab, setTabState] = useState<Tab>(() => {
    const want = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("tab") : null;
    return TABS.find((t) => t.id === want)?.id ?? "runs";
  });
  const setTab = (next: Tab) => {
    setTabState(next);
    const url = new URL(window.location.href);
    if (next === "runs") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState(window.history.state, "", url);
  };
  const [workerOn, setWorkerOn] = useState(() => (typeof window !== "undefined" ? readWorkerSettings().enabled : false));

  return (
    <div className="space-y-4">
      <PageHeader title={tr("Automation")} description={tr("Run flows and scripts on many profiles, and open profiles on a schedule.")} />
      <div className="rounded-lg border border-border bg-card px-4 py-3">
        <WorkerToggle onChange={(s) => setWorkerOn(s.enabled)} />
      </div>
      <div role="tablist" className="flex gap-1 border-b border-border">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium",
              tab === t.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === "runs" && <RunsTab workerOn={workerOn} />}
      {tab === "flows" && <FlowsTab />}
      {tab === "schedules" && <SchedulesTab />}
      {tab === "scripts" && <ScriptsTab />}
    </div>
  );
}
