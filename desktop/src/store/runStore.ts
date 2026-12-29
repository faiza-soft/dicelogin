import { create } from "zustand";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import api from "@/lib/api";
import { syncAfterClose, syncBeforeOpen } from "@/lib/cloudSync";
import { offerEngine } from "@/features/profiles/engineOffer";
import { showIpChanged } from "@/lib/ipChangedToast";
import { PinCancelled, rememberUnlock } from "@/store/pinStore";
import { reportClientError } from "@/lib/errorReports";
import { tr } from "@/i18n/t";

export type RunState = "idle" | "starting" | "running" | "stopping";

/** অন্য PC-তে খোলা profile খুলতে গেলে — "Open anyway?" dialog */
export type RunConflict = { id: string; deviceName: string; userEmail?: string; startedAt: string };

const desktop = () => (typeof window !== "undefined" ? window.dicelogin?.browser : undefined);

/** Local API-র জন্য — HTTP status / code সহ error */
export class LaunchError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

type RunStore = {
  run: Record<string, RunState>;
  /** bytes through each open profile's proxy (desktop app) */
  traffic: Record<string, number>;
  /** CPU % and memory of each open profile (desktop app) */
  resources: Record<string, { cpu: number | null; memory: number; processes: number }>;
  /** open profiles without a window */
  headless: Record<string, boolean>;
  conflict: RunConflict | null;
  open: (id: string, opts?: { force?: boolean; name?: string; source?: LaunchSource; retry?: () => void }) => Promise<void>;
  /** a temporary profile: made, opened, and deleted for good when its browser closes */
  openQuick: (input: QuickInput) => Promise<void>;
  /** Local API: toast / dialog ছাড়া; automation ঠিকানা ফেরত দেয়, ব্যর্থ হলে LaunchError */
  openForAutomation: (
    id: string,
    force: boolean,
    pin?: string,
    opts?: { headless?: boolean; source?: LaunchSource },
  ) => Promise<{ wsEndpoint: string; debugPort: number; protocol: string }>;
  stop: (id: string) => Promise<void>;
  clearConflict: () => void;
};

const message = (err: unknown, fallback: string) =>
  (err as AxiosError<{ message?: string }>).response?.data?.message || fallback;

const HEARTBEAT_MS = 30_000;
const TRAFFIC_MS = 5_000;
const RESOURCES_MS = 5_000;
/** below this much free memory, opening another profile shows a warning */
const LOW_MEMORY = 1.5 * 1024 ** 3;

const warnIfLowMemory = async () => {
  const r = await window.dicelogin?.resources?.system().catch(() => null);
  if (!r?.ok || r.data.freeMemory >= LOW_MEMORY) return;
  const free = (r.data.freeMemory / 1024 ** 3).toFixed(1);
  toast(tr("This computer has only {free} GB of memory free. Close some profiles or apps if it gets slow.", { free }), { icon: "⚠️", duration: 8000 });
};
const EXIT_IP_MS = 120_000;

// quick (temporary) profiles made here in this session: deleted once their browser closes
const quickIds = new Set<string>();
let makingQuick = false;

/** The profile list listens to this and loads again */
export const PROFILES_CHANGED = "dicelogin:profiles-changed";
const profilesChanged = () => window.dispatchEvent(new Event(PROFILES_CHANGED));

const discardQuick = async (which: { ids: string[] } | { keep: string[] }) => {
  const device = await getDevice();
  if (!device) return 0;
  const { data } = await api.post("/profiles/quick/discard", { deviceId: device.deviceId, ...which });
  return data.deleted as number;
};

/** Quick profiles of this computer that aren't open any more (the app or the computer stopped suddenly) */
export const cleanUpQuick = async () => {
  if (makingQuick || !desktop()) return;
  const running = await desktop()?.running();
  if (!running?.ok || makingQuick) return;
  const keep = new Set([...running.data, ...quickIds, ...Object.entries(useRunStore.getState().run).flatMap(([id, s]) => (s === "idle" ? [] : [id]))]);
  if (await discardQuick({ keep: [...keep].slice(0, 500) }).catch(() => 0)) profilesChanged();
};

export type QuickInput = { browserType: "chromium" | "firefox"; os: string; savedProxyId: string | null; url: string | null };

export type LaunchSource = "app" | "local-api" | "cloud-api" | "remote" | "schedule";

// how each open profile was opened, and when (for the launch log)
const openedAt = new Map<string, { at: number; source: LaunchSource; headless: boolean }>();

/** Activity log + webhooks (profile.opened / closed / launch.failed / proxy.ip_changed) — never blocks */
const reportLaunch = (
  id: string,
  body: { source: LaunchSource; result: "opened" | "closed" | "failed" | "ip_changed"; error?: string; durationMs?: number; headless?: boolean; fromIp?: string; toIp?: string },
) => {
  void getDevice().then((device) =>
    api.post(`/profiles/${id}/launch-events`, { ...body, deviceName: device?.deviceName }, { pinPrompt: false }).catch(() => undefined),
  );
};

// open profiles: name (for messages) and the IP their proxy exited from when they opened
const openNames = new Map<string, string>();
const firstExitIp = new Map<string, string>();

// এই PC-র id ও নাম — Electron থেকে একবার
let deviceInfo: Promise<{ deviceId: string; deviceName: string } | null> | null = null;
const getDevice = () => {
  deviceInfo ??= (async () => {
    const d = await window.dicelogin?.app?.device?.();
    return d ? { deviceId: d.id, deviceName: d.name } : null;
  })();
  return deviceInfo;
};

const unlock = async (id: string) => {
  const device = await getDevice();
  if (device) await api.post(`/profiles/${id}/unlock`, device).catch(() => undefined);
};

/**
 * কোন profile-এর browser চলছে — Profiles ও Overview দুটোই এটা ব্যবহার করে।
 * Desktop app: browser এই PC-তে চলে (Electron launcher); state Electron থেকে আসে, তাই
 * user নিজে browser বন্ধ করলেও এখানে আপডেট হয়। খোলার আগে backend-এ lock নেয় (অন্য PC-তে
 * খোলা থাকলে জানায়), খোলা থাকলে heartbeat পাঠায়, বন্ধ হলে ছাড়ে।
 * সাধারণ browser-এ: পুরনো server launcher।
 */
export const useRunStore = create<RunStore>((set, get) => {
  const setState = (id: string, state: RunState) => set((s) => ({ run: { ...s.run, [id]: state } }));

  const api_ = desktop();
  if (api_) {
    // শুরুতে চালু থাকা profile আর পরের পরিবর্তনগুলো
    void api_.running().then((r) => {
      if (r.ok) set((s) => ({ run: { ...s.run, ...Object.fromEntries(r.data.map((id) => [id, "running" as RunState])) } }));
    });
    api_.onStatus(({ id, state }) => {
      setState(id, state === "running" ? "running" : "idle");
      // save the profile back to the cloud first, then free it for other computers
      if (state === "stopped") {
        firstExitIp.delete(id);
        const o = openedAt.get(id);
        openedAt.delete(id);
        set((s) => {
          const headless = { ...s.headless };
          delete headless[id];
          return { headless };
        });
        if (o) reportLaunch(id, { source: o.source, result: "closed", durationMs: Date.now() - o.at, headless: o.headless });
        void syncAfterClose(id)
          .then(() => unlock(id))
          .finally(() => {
            if (!quickIds.has(id)) return;
            void discardQuick({ ids: [id] })
              .catch(() => undefined) // offline: cleanUpQuick or the server does it later
              .finally(() => {
                quickIds.delete(id);
                profilesChanged();
              });
          });
      }
    });

    // Heartbeat — খোলা profile-গুলো এই PC-তে আছে জানানো; অন্য PC কেড়ে নিলে জানানো
    setInterval(async () => {
      const ids = Object.entries(get().run)
        .filter(([, s]) => s === "running")
        .map(([id]) => id);
      if (!ids.length) return;
      const device = await getDevice();
      if (!device) return;
      try {
        const { data } = await api.post("/profiles/locks/heartbeat", { ...device, profileIds: ids });
        if (data.lost?.length) {
          toast(
            data.lost.length === 1
              ? tr("A profile open here was opened on another computer.")
              : tr("{count} profiles open here were opened on another computer.", { count: data.lost.length }),
            { icon: "⚠️", duration: 8000 },
          );
        }
      } catch {
        /* network — পরের বার আবার */
      }
    }, HEARTBEAT_MS);

    const resourcesApi = window.dicelogin?.resources;
    if (resourcesApi) {
      // CPU / memory while profiles are open (only when the app window is visible)
      setInterval(async () => {
        if (!Object.values(get().run).includes("running")) {
          if (Object.keys(get().resources).length) set({ resources: {} });
          return;
        }
        if (document.visibilityState !== "visible") return;
        const r = await resourcesApi.sample().catch(() => null);
        if (r?.ok) set({ resources: r.data.profiles });
      }, RESOURCES_MS);
    }

    const proxyApi = window.dicelogin?.proxy;
    if (proxyApi) {
      // data used through each open profile's proxy
      setInterval(async () => {
        if (!Object.values(get().run).includes("running")) {
          if (Object.keys(get().traffic).length) set({ traffic: {} });
          return;
        }
        const r = await proxyApi.traffic().catch(() => null);
        if (r?.ok) set({ traffic: r.data });
      }, TRAFFIC_MS);

      // a rotating / dropped proxy that comes back on another IP — warn while the profile is open
      setInterval(async () => {
        const ids = Object.entries(get().run)
          .filter(([, st]) => st === "running")
          .map(([id]) => id);
        for (const id of ids) {
          const r = await proxyApi.exitIp(id).catch(() => null);
          if (!r?.ok || !r.data?.ip) continue;
          const before = firstExitIp.get(id);
          if (!before) firstExitIp.set(id, r.data.ip);
          else if (before !== r.data.ip) {
            firstExitIp.set(id, r.data.ip);
            reportLaunch(id, { source: openedAt.get(id)?.source ?? "app", result: "ip_changed", fromIp: before, toIp: r.data.ip });
            showIpChanged({ name: openNames.get(id) ?? "A profile", from: before, to: r.data.ip, onClose: () => void get().stop(id) });
          }
        }
      }, EXIT_IP_MS);
    }
  }

  return {
    run: {},
    headless: {},
    traffic: {},
    resources: {},
    conflict: null,
    clearConflict: () => set({ conflict: null }),

    openForAutomation: async (id, force, pin, opts) => {
      const source: LaunchSource = opts?.source ?? "local-api";
      const headless = opts?.headless === true;
      const local = desktop();
      if (!local) throw new LaunchError(400, "DESKTOP_ONLY", "Profiles open only in the desktop app.");
      const device = await getDevice();
      setState(id, "starting");
      try {
        if (device) {
          try {
            await api.post(`/profiles/${id}/lock`, { ...device, force });
          } catch (err) {
            const e = err as AxiosError<{
              message?: string;
              error?: { code?: string; details?: { deviceName?: string; userEmail?: string } };
            }>;
            if (e.response?.status === 409 && e.response.data?.error?.code === "PROFILE_LOCKED") {
              const d = e.response.data.error.details ?? {};
              throw new LaunchError(
                409,
                "OPEN_ON_ANOTHER_COMPUTER",
                `This profile is open on ${d.deviceName ?? "another computer"}${d.userEmail ? ` (${d.userEmail})` : ""}. Send "force": true to open it here anyway.`,
              );
            }
            if (e.response) throw new LaunchError(e.response.status, "API_ERROR", e.response.data?.message ?? "Request failed.");
            throw err;
          }
        }
        let automation: { wsEndpoint: string; debugPort: number; protocol: string } | null = null;
        try {
          // a profile with a PIN: the caller sends it (nobody may be at the computer to type it)
          if (pin) {
            const { data: unlocked } = await api.post(`/profiles/${id}/pin/verify`, { pin }, { pinPrompt: false });
            if (unlocked.token) rememberUnlock(id, unlocked.token);
          }
          const { data } = await api.get(`/profiles/${id}`, { pinPrompt: false });
          openNames.set(id, data.profile?.name ?? "");
          await syncBeforeOpen(data.profile);
          const result = await local.open(data.profile, { automation: true, headless });
          if (!result.ok) {
            reportLaunch(id, { source, result: "failed", error: result.error, headless });
            throw new LaunchError(422, "LAUNCH_FAILED", result.error);
          }
          automation = result.data.automation;
        } catch (err) {
          void unlock(id);
          const e = err as AxiosError<{ message?: string; error?: { code?: string } }>;
          if (e.response?.status === 423) {
            throw new LaunchError(423, "PIN_REQUIRED", 'This profile is protected with a PIN. Send "pin" in the request body.');
          }
          if (e.response?.data?.error?.code === "WRONG_PIN" || e.response?.data?.error?.code === "PIN_LOCKED") {
            throw new LaunchError(e.response.status, e.response.data.error.code, e.response.data.message ?? "Wrong PIN.");
          }
          if (e.response) throw new LaunchError(e.response.status, "API_ERROR", e.response.data?.message ?? "Request failed.");
          if (err instanceof Error && !(err instanceof LaunchError)) reportClientError("launch", err.message, { via: "local-api" });
          throw err;
        }
        if (!automation) throw new LaunchError(500, "NO_AUTOMATION", "The browser did not open its automation port.");
        setState(id, "running");
        openedAt.set(id, { at: Date.now(), source, headless });
        if (headless) set((s) => ({ headless: { ...s.headless, [id]: true } }));
        reportLaunch(id, { source, result: "opened", headless });
        void api.post(`/profiles/${id}/opened`, device ? { ...device, deviceName: `${device.deviceName} (Local API)` } : undefined).catch(() => {});
        return automation;
      } catch (err) {
        setState(id, "idle");
        throw err;
      }
    },

    open: async (id, opts) => {
      setState(id, "starting");
      const local = desktop();
      try {
        if (local) {
          // ১) lock — অন্য PC-তে খোলা থাকলে 409
          const device = await getDevice();
          if (device) {
            try {
              await api.post(`/profiles/${id}/lock`, { ...device, force: opts?.force === true });
            } catch (err) {
              const e = err as AxiosError<{
                error?: { code?: string; details?: { deviceName?: string; userEmail?: string; startedAt?: string } };
              }>;
              if (e.response?.status === 409 && e.response.data?.error?.code === "PROFILE_LOCKED") {
                const d = e.response.data.error.details ?? {};
                set({
                  conflict: { id, deviceName: d.deviceName ?? tr("another computer"), userEmail: d.userEmail, startedAt: d.startedAt ?? "" },
                });
                setState(id, "idle");
                return;
              }
              throw err;
            }
          }
          // ২) secret সহ profile backend থেকে, launch এই PC-তে
          void warnIfLowMemory();
          try {
            const { data } = await api.get(`/profiles/${id}`, { pinNames: { [id]: opts?.name ?? "" } });
            openNames.set(id, data.profile?.name ?? "");
            await syncBeforeOpen(data.profile);
            const result = await local.open(data.profile);
            if (!result.ok) {
              reportClientError("launch", result.error, { engine: data.profile?.browserType ?? "" });
              reportLaunch(id, { source: opts?.source ?? "app", result: "failed", error: result.error });
              throw new Error(result.error);
            }
            // কিছু extension বসানো না গেলে বা proxy-র location না পেলেও profile খোলে — জানানো
            if (result.data.warnings.length) {
              toast(result.data.warnings.join(" · "), { icon: "⚠️", duration: 9000 });
            }
          } catch (err) {
            void unlock(id); // খোলা গেল না — lock ছেড়ে দেওয়া
            throw err;
          }
          setState(id, "running");
          openedAt.set(id, { at: Date.now(), source: opts?.source ?? "app", headless: false });
          reportLaunch(id, { source: opts?.source ?? "app", result: "opened" });
          void api.post(`/profiles/${id}/opened`, device ?? undefined).catch(() => {}); // "Last opened" — ব্যর্থ হলে launch-এ প্রভাব নেই
          return;
        }
        // Browser এখন শুধু desktop app চালায় (এই PC-তে); web থেকে খোলা যায় না
        setState(id, "idle");
        toast(tr("Open profiles in the DiceLogin desktop app."), { icon: "🖥️" });
        return;
      } catch (err) {
        if (err instanceof PinCancelled) {
          setState(id, "idle");
          return;
        }
        if ((err as AxiosError).response?.status === 409) {
          setState(id, "running"); // already open
          return;
        }
        setState(id, "idle");
        const text = err instanceof AxiosError ? message(err, tr("Could not start the browser.")) : (err as Error).message;
        // no browser for it on this computer: offer to download the DiceCore engine, then open
        if (!offerEngine(text, opts?.retry ?? (() => void get().open(id, opts)))) toast.error(text);
      }
    },

    openQuick: async (input) => {
      if (makingQuick) return;
      const device = await getDevice();
      if (!device) {
        toast(tr("Open profiles in the DiceLogin desktop app."), { icon: "🖥️" });
        return;
      }
      makingQuick = true;
      let id = "";
      try {
        const { data } = await api.post("/profiles/quick", { ...device, ...input });
        id = data.profile.id as string;
        quickIds.add(id);
      } catch (err) {
        toast.error(message(err, tr("Could not make a quick profile.")));
        return;
      } finally {
        makingQuick = false;
      }
      profilesChanged();
      await get().open(id, { name: tr("Quick profile"), retry: () => void get().openQuick(input) });
      if ((get().run[id] ?? "idle") !== "idle") return;
      // it didn't open, so nothing will close and delete it
      await discardQuick({ ids: [id] }).catch(() => undefined);
      await window.dicelogin?.sync?.forget([id]).catch(() => undefined);
      quickIds.delete(id);
      profilesChanged();
    },

    stop: async (id) => {
      setState(id, "stopping");
      const local = desktop();
      try {
        if (local) {
          const result = await local.close(id);
          if (!result.ok) throw new Error(result.error);
          // "stopped" event এলে idle + unlock; না এলেও নিচে idle
        }
      } catch (err) {
        if ((err as AxiosError).response?.status !== 409) {
          toast.error(err instanceof AxiosError ? message(err, tr("Could not stop the browser.")) : (err as Error).message);
        }
      } finally {
        setState(id, "idle");
      }
    },
  };
});
