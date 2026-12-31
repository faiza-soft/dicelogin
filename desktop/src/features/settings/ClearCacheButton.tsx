"use client";

import { useCallback, useEffect, useState } from "react";
import { Eraser, Loader2 } from "lucide-react";
import { CACHE_CLEARED, clearCacheOf, sizeText } from "@/features/profiles/clearCache";
import { cn } from "@/lib/utils";
import { tr } from "@/i18n/t";

const REFRESH_MS = 10 * 60 * 1000;
/** from here on the size stands out */
const MUCH_BYTES = 1024 ** 3;

/** Top bar, on every page: how much cache the profiles have here; a click clears it */
export default function ClearCacheButton() {
  const [size, setSize] = useState<number | null>(null);
  const [clearing, setClearing] = useState(false);

  const load = useCallback(async () => {
    const r = await window.dicelogin?.storage?.cache?.().catch(() => null);
    if (r?.ok) setSize(r.data);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load
    void load();
    const again = () => void load();
    const t = setInterval(again, REFRESH_MS);
    window.addEventListener(CACHE_CLEARED, again);
    return () => {
      clearInterval(t);
      window.removeEventListener(CACHE_CLEARED, again);
    };
  }, [load]);

  // a web browser, or not measured yet
  if (size === null) return null;

  const clear = async () => {
    setClearing(true);
    try {
      await clearCacheOf(null);
    } finally {
      setClearing(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void clear()}
      disabled={clearing}
      title={tr("Clears the cache of all profiles to free space on this computer. Cookies, sign-ins and history stay.")}
      className="inline-flex h-9 shrink-0 items-center gap-2 rounded-md border border-border px-3 text-sm font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-60"
    >
      {clearing ? <Loader2 size={15} className="animate-spin" /> : <Eraser size={15} />}
      {clearing ? tr("Clearing…") : tr("Clear cache")}
      <span className={cn("rounded-sm px-1.5 py-0.5 text-xs tabular-nums", size >= MUCH_BYTES ? "bg-warning/15 text-warning" : "bg-muted text-muted-foreground")}>{sizeText(size)}</span>
    </button>
  );
}
