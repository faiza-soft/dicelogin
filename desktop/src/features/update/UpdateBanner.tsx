"use client";

import { useState } from "react";
import { ArrowDownToLine, Loader2, X } from "lucide-react";
import { useRunStore } from "@/store/runStore";
import { useUpdateStatus } from "./useUpdateStatus";
import { tr, trn } from "@/i18n/t";

/** Above the dashboard: a new version while it downloads, then "Restart now" once it's ready */
export default function UpdateBanner() {
  const status = useUpdateStatus();
  const [hidden, setHidden] = useState<string | null>(null);
  const [hiddenDownload, setHiddenDownload] = useState<string | null>(null);
  const running = useRunStore((s) => Object.values(s.run).filter((r) => r === "running").length);

  if (status?.state === "downloading" && hiddenDownload !== status.next) {
    return (
      <div className="flex flex-wrap items-center gap-3 border-b border-border bg-primary-soft px-6 py-2 text-sm">
        <Loader2 size={16} className="animate-spin text-primary" />
        <p className="flex-1 text-foreground">
          <span className="font-medium">{tr("Updating to DiceLogin {next}… {percent}%", { next: status.next, percent: status.percent })}</span>
          <span className="text-muted-foreground"> {tr("You can keep working while it downloads.")}</span>
        </p>
        <button
          type="button"
          aria-label={tr("Hide")}
          title={tr("Hide")}
          onClick={() => setHiddenDownload(status.next)}
          className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <X size={15} />
        </button>
      </div>
    );
  }

  if (status?.state !== "ready" || hidden === status.next) return null;

  return (
    <div role="status" className="flex flex-wrap items-center gap-3 border-b border-border bg-primary-soft px-6 py-2 text-sm">
      <ArrowDownToLine size={16} className="text-primary" />
      <p className="flex-1 text-foreground">
        <span className="font-medium">DiceLogin {status.next}</span> {tr("is ready to install.")}
        {running > 0 && (
          <span className="text-muted-foreground">
            {" "}
            {trn(running, "Restarting closes {n} open browser.", "Restarting closes {n} open browsers.")}
          </span>
        )}
        <span className="text-muted-foreground"> {tr("Otherwise it installs when you quit.")}</span>
      </p>
      <button
        type="button"
        onClick={() => void window.dicelogin?.update?.install()}
        className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary-hover"
      >
        {tr("Restart now")}
      </button>
      <button
        type="button"
        aria-label={tr("Later")}
        title={tr("Later")}
        onClick={() => setHidden(status.next)}
        className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
      >
        <X size={15} />
      </button>
    </div>
  );
}
