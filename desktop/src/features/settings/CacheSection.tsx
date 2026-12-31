"use client";

import { useCallback, useEffect, useState } from "react";
import { Eraser, Loader2 } from "lucide-react";
import { btn } from "@/components/common/buttons";
import { CACHE_CLEARED, clearCacheOf, sizeText } from "@/features/profiles/clearCache";
import { tr } from "@/i18n/t";

/** Settings → Browser → Cache: how much space profiles take here, and a button that empties their cache */
export default function CacheSection() {
  const api = typeof window !== "undefined" ? window.dicelogin?.storage : undefined;
  const [usage, setUsage] = useState<{ total: number; cache: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [clearing, setClearing] = useState(false);

  const load = useCallback(async () => {
    const r = await api?.usage();
    if (r?.ok) setUsage(r.data);
    setFailed(!r?.ok);
  }, [api]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load
    void load();
    const again = () => void load();
    window.addEventListener(CACHE_CLEARED, again);
    return () => window.removeEventListener(CACHE_CLEARED, again);
  }, [load]);

  if (!api) return <p className="text-sm text-muted-foreground">{tr("Available in the DiceLogin desktop app.")}</p>;

  const clear = async () => {
    setClearing(true);
    try {
      await clearCacheOf(null);
    } finally {
      setClearing(false);
    }
  };

  return (
    <>
      <p className="mb-2 text-sm text-muted-foreground" role="status">
        {usage
          ? tr("Profiles use {total} on this computer; {cache} of it is cache.", { total: sizeText(usage.total), cache: sizeText(usage.cache) })
          : failed
            ? tr("The size couldn't be read.")
            : tr("Measuring…")}
      </p>
      <button onClick={() => void clear()} disabled={clearing} className={btn.secondary}>
        {clearing ? <Loader2 size={15} className="animate-spin" /> : <Eraser size={15} />}
        {clearing ? tr("Clearing…") : tr("Clear cache of all profiles")}
      </button>
    </>
  );
}
