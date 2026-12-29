"use client";

import { useState } from "react";
import { readWorkerSettings, writeWorkerSettings, type WorkerSettings } from "@/lib/taskWorker";
import { tr } from "@/i18n/t";

/** "Run tasks on this computer" and how many at once (Automation page and Settings) */
export default function WorkerToggle({ onChange }: { onChange?: (s: WorkerSettings) => void }) {
  const [s, setS] = useState<WorkerSettings>(() => (typeof window !== "undefined" ? readWorkerSettings() : { enabled: false, maxAtOnce: 3 }));
  const update = (patch: Partial<WorkerSettings>) => {
    const next = { ...s, ...patch };
    writeWorkerSettings(next);
    setS(next);
    onChange?.(next);
  };
  return (
    <div className="flex flex-wrap items-center gap-4 text-sm">
      <label className="inline-flex cursor-pointer items-center gap-2 text-foreground">
        <input type="checkbox" className="size-4 accent-primary" checked={s.enabled} onChange={(e) => update({ enabled: e.target.checked })} />
        {tr("Run tasks on this computer")}
      </label>
      <label className="inline-flex items-center gap-2 text-muted-foreground">
        {tr("At most")}
        <select
          className="h-8 rounded-md border border-input bg-card px-2 text-sm text-foreground"
          value={s.maxAtOnce}
          onChange={(e) => update({ maxAtOnce: Number(e.target.value) })}
          disabled={!s.enabled}
          aria-label={tr("Profiles at once")}
        >
          {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        {tr("profiles at once")}
      </label>
    </div>
  );
}
