"use client";

import { useEffect } from "react";
import api from "@/lib/api";
import { useRunStore } from "@/store/runStore";

type ProfileRow = {
  id: string;
  name: string;
  browserType: string;
  os: string;
  tags: string[];
  group: { id: string; name: string } | null;
  proxy: { type: string; host: string | null; port: number | null } | null;
  lock: { deviceName: string; userEmail?: string } | null;
};

/**
 * Local API-র অনুরোধ এই window করে — এখানে user login করা, এখনকার team ও তার permission।
 * Dashboard-এ (login থাকলে) চালু; বন্ধ হলে main জানে যে কেউ নেই।
 */
export function useLocalApiBridge(enabled: boolean) {
  const openForAutomation = useRunStore((s) => s.openForAutomation);

  useEffect(() => {
    const bridge = window.dicelogin?.localApi;
    if (!bridge || !enabled) return;

    // Error contextBridge পার হলে শুধু message থাকে (status / code হারায়) — তাই সাধারণ object হিসেবে ফেরত
    const stop = bridge.serve(async (op, args) => {
      try {
        return await run(op, args);
      } catch (err) {
        const e = err as { status?: number; code?: string; message?: string };
        return { __error: { status: e.status ?? 400, code: e.code ?? "FAILED", message: e.message ?? "The request failed." } };
      }
    });

    const run = async (op: string, args: Record<string, unknown>) => {
      switch (op) {
        case "profiles": {
          const { data } = await api.get("/profiles");
          const group = typeof args.group === "string" ? args.group.toLowerCase() : "";
          const q = typeof args.q === "string" ? args.q.toLowerCase() : "";
          const running = useRunStore.getState().run;
          return (data.profiles as ProfileRow[])
            .filter((p) => !group || p.group?.id === group || p.group?.name.toLowerCase() === group)
            .filter((p) => !q || `${p.name} ${p.tags.join(" ")}`.toLowerCase().includes(q))
            .map((p) => ({
              profile_id: p.id,
              name: p.name,
              browser: p.browserType === "firefox" ? "DiceFox" : "DiceCore",
              os: p.os,
              group: p.group?.name ?? null,
              tags: p.tags,
              proxy: p.proxy?.host ? `${p.proxy.type}://${p.proxy.host}:${p.proxy.port}` : null,
              running_here: running[p.id] === "running",
              open_on: p.lock ? p.lock.deviceName : null,
            }));
        }
        case "start":
          return openForAutomation(String(args.profileId), args.force === true, typeof args.pin === "string" ? args.pin : undefined);
        default:
          throw Object.assign(new Error(`Unknown operation ${op}`), { status: 404, code: "NOT_FOUND" });
      }
    };
    bridge.setReady(true);
    return () => {
      bridge.setReady(false);
      stop();
    };
  }, [enabled, openForAutomation]);
}
