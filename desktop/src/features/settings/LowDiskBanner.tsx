"use client";

import { useCallback, useEffect, useState } from "react";
import { HardDrive, Loader2, X } from "lucide-react";
import { clearCacheOf, sizeText } from "@/features/profiles/clearCache";
import { tr } from "@/i18n/t";

const LOW_BYTES = 5 * 1024 ** 3;
const CHECK_MS = 5 * 60 * 1000;

/** Above the dashboard: the drive with the profiles is almost full. Hidden until the next start once closed */
export default function LowDiskBanner() {
  const [free, setFree] = useState<number | null>(null);
  const [hidden, setHidden] = useState(false);
  const [clearing, setClearing] = useState(false);

  const check = useCallback(async () => {
    const r = await window.dicelogin?.storage?.disk?.().catch(() => null);
    if (r?.ok) setFree(r.data.free);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first check
    void check();
    const t = setInterval(() => void check(), CHECK_MS);
    return () => clearInterval(t);
  }, [check]);

  if (free === null || free >= LOW_BYTES || hidden) return null;

  const clear = async () => {
    setClearing(true);
    try {
      await clearCacheOf(null);
      await check();
    } finally {
      setClearing(false);
    }
  };

  return (
    <div role="status" className="flex flex-wrap items-center gap-3 border-b border-border bg-warning/10 px-6 py-2 text-sm">
      <HardDrive size={16} className="shrink-0 text-warning" />
      <p className="flex-1 text-foreground">
        <span className="font-medium">{tr("Only {size} free on the drive your profiles are on.", { size: sizeText(free) })}</span>{" "}
        <span className="text-muted-foreground">{tr("When it's full, browsers and other programs can stop working. Clearing the cache keeps cookies and sign-ins.")}</span>
      </p>
      <button
        type="button"
        onClick={() => void clear()}
        disabled={clearing}
        className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary-hover disabled:opacity-60"
      >
        {clearing && <Loader2 size={13} className="animate-spin" />} {clearing ? tr("Clearing…") : tr("Clear cache")}
      </button>
      <button
        type="button"
        aria-label={tr("Hide")}
        title={tr("Hide")}
        onClick={() => setHidden(true)}
        className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
      >
        <X size={15} />
      </button>
    </div>
  );
}
