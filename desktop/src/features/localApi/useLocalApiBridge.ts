"use client";

import { useEffect } from "react";
import { AxiosError } from "axios";
import api from "@/lib/api";
import { useRunStore } from "@/store/runStore";
import { tr } from "@/i18n/t";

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
        return { __error: { status: e.status ?? 400, code: e.code ?? "FAILED", message: e.message ?? tr("The request failed.") } };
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
          return openForAutomation(String(args.profileId), args.force === true, typeof args.pin === "string" ? args.pin : undefined, {
            headless: args.headless === true,
          });
        // create / change / delete — the main process only passes on its own list of routes
        case "api": {
          const method = String(args.method);
          const path = String(args.path);
          if (!["GET", "POST", "PATCH", "DELETE"].includes(method) || !/^\/(profiles|groups|proxies)(\/|$)/.test(path)) {
            throw Object.assign(new Error("Not allowed."), { status: 403, code: "FORBIDDEN" });
          }
          try {
            const { data } = await api.request({ method, url: path, data: args.body, pinPrompt: false });
            const rest = { ...(data as Record<string, unknown>) };
            delete rest.success;
            return rest;
          } catch (err) {
            const e = err as AxiosError<{ message?: string; error?: { code?: string } }>;
            if (!e.response) throw err;
            throw Object.assign(new Error(e.response.data?.message ?? "The request failed."), {
              status: e.response.status,
              code: e.response.data?.error?.code ?? "API_ERROR",
            });
          }
        }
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
