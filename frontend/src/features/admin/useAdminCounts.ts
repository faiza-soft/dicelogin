"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { api } from "@/lib/api";

/** What waits for this staff member; only the sections their role opens are there */
export type AdminCounts = {
  payments?: number;
  tickets?: number;
  ticketsUnassigned?: number;
  ticketsMine?: number;
  abuse?: number;
  errors24h?: number;
  leads?: number;
};

/**
 * The sidebar badges: asked for when the admin area opens, on every page change (an approved payment
 * leaves the count), every minute while the tab is showing, and when the tab comes back.
 */
export function useAdminCounts(enabled: boolean) {
  const pathname = usePathname();
  const [counts, setCounts] = useState<AdminCounts>({});

  const load = useCallback(async () => {
    if (!enabled || document.visibilityState === "hidden") return;
    try {
      setCounts((await api<{ counts: AdminCounts }>("/admin/counts", { noWorkspace: true })).counts);
    } catch {
      // badges are a hint; the pages show the real lists
    }
  }, [enabled]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on open and on every page change
    void load();
  }, [load, pathname]);

  useEffect(() => {
    const timer = window.setInterval(() => void load(), 60_000);
    const onShow = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [load]);

  return counts;
}
