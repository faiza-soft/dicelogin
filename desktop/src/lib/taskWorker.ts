import api from "@/lib/api";
import type { ClaimedTask } from "@/services/automation.service";
import { LaunchError, useRunStore } from "@/store/runStore";

// Task worker — with "Run tasks on this computer" on (Settings), this app takes tasks from DiceLogin
// (bulk runs, schedules, the cloud API) and runs them here, a few at a time, and only while the
// computer has memory to spare. Each task's outcome goes back to DiceLogin.

const KEY = "dicelogin.taskWorker";
const POLL_MS = 10_000;
const LOW_MEMORY = 1.5 * 1024 ** 3;

export type WorkerSettings = { enabled: boolean; maxAtOnce: number };

export const readWorkerSettings = (): WorkerSettings => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<WorkerSettings>;
    return { enabled: s.enabled === true, maxAtOnce: Math.min(Math.max(Number(s.maxAtOnce) || 3, 1), 10) };
  } catch {
    return { enabled: false, maxAtOnce: 3 };
  }
};

export const writeWorkerSettings = (s: WorkerSettings) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* no storage */
  }
  window.dispatchEvent(new Event("dicelogin:task-worker"));
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Values for {{variables}}: the profile, the run's common values, this profile's own values */
const varsFor = (t: ClaimedTask) => ({
  "profile.name": t.profileName,
  "profile.id": t.profileId,
  ...(t.params?.common ?? {}),
  ...(t.params?.vars?.[t.profileId] ?? {}),
});

const running = new Set<string>();

const finish = async (t: ClaimedTask, deviceId: string, body: { status: "done" | "failed"; result?: Record<string, unknown> | null; log?: string; error?: string | null }) => {
  for (let i = 0; i < 3; i++) {
    try {
      await api.post(`/tasks/${t.id}/finish`, { deviceId, ...body });
      return;
    } catch {
      await sleep(3000 * (i + 1));
    }
  }
};

const isCancelled = async (id: string) => {
  try {
    return (await api.get(`/tasks/${id}/cancelled`)).data.cancelled === true;
  } catch {
    return false;
  }
};

const runTask = async (t: ClaimedTask, deviceId: string) => {
  const store = useRunStore.getState();
  const tasks = window.dicelogin?.tasks;
  const params = t.params ?? {};
  const wasOpen = store.run[t.profileId] === "running";
  let openedHere = false;

  const open = async () => {
    if (useRunStore.getState().run[t.profileId] === "running") return;
    await store.openForAutomation(t.profileId, false, undefined, { headless: params.headless === true, source: "schedule" });
    openedHere = true;
  };
  const close = async () => {
    if (useRunStore.getState().run[t.profileId] === "running") await store.stop(t.profileId);
  };

  try {
    if (t.kind === "close") {
      await close();
      return finish(t, deviceId, { status: "done", log: wasOpen ? "closed" : "it wasn't open" });
    }

    await open();

    if (t.kind === "open") {
      if (params.closeAfterMin) {
        // stays open for a while, then closes (Cancel closes it sooner)
        const end = Date.now() + params.closeAfterMin * 60_000;
        while (Date.now() < end && useRunStore.getState().run[t.profileId] === "running") {
          await sleep(Math.min(15_000, end - Date.now()));
          if (await isCancelled(t.id)) break;
        }
        await close();
        return finish(t, deviceId, { status: "done", log: `open for ${params.closeAfterMin} min, then closed` });
      }
      return finish(t, deviceId, { status: "done", log: wasOpen ? "it was already open" : "opened" });
    }

    if (!tasks) throw new Error("This version of DiceLogin can't run flows or scripts.");

    // watch for Cancel while it runs
    const watch = setInterval(() => {
      void isCancelled(t.id).then((c) => c && void tasks.cancel(t.id));
    }, 10_000);
    try {
      if (t.kind === "flow") {
        if (!t.flow) throw new Error("The flow was deleted.");
        const r = await tasks.runFlow({ taskId: t.id, profileId: t.profileId, steps: t.flow.steps, vars: varsFor(t), label: t.profileName });
        if (!r.ok) throw new Error(r.error);
        await finish(t, deviceId, {
          status: r.data.ok ? "done" : "failed",
          result: { ...r.data.outputs, ...(r.data.screenshots.length ? { screenshots: r.data.screenshots.length } : {}) },
          log: r.data.log,
          error: r.data.error,
        });
      } else if (t.kind === "cookies") {
        if (!tasks.runCookies) throw new Error("This version of DiceLogin has no Cookie Robot.");
        const { sites = [], pagesPerSite, minSeconds, maxSeconds } = params;
        const r = await tasks.runCookies({ taskId: t.id, profileId: t.profileId, sites, pagesPerSite, minSeconds, maxSeconds });
        if (!r.ok) throw new Error(r.error);
        const { visited, failed, cookiesBefore, cookiesAfter, log, error } = r.data;
        await finish(t, deviceId, { status: r.data.ok ? "done" : "failed", result: { visited, failed, cookiesBefore, cookiesAfter }, log, error });
      } else {
        const r = await tasks.runScript({
          taskId: t.id,
          profileId: t.profileId,
          profileName: t.profileName,
          scriptName: t.scriptName ?? "",
          vars: varsFor(t),
          timeoutMin: params.timeoutMin,
        });
        if (!r.ok) throw new Error(r.error);
        await finish(t, deviceId, { status: r.data.ok ? "done" : "failed", result: r.data.result, log: r.data.log, error: r.data.error });
      }
    } finally {
      clearInterval(watch);
    }
    // close what the task opened (unless asked to keep it)
    if (openedHere && params.closeWhenDone !== false) await close();
  } catch (err) {
    const message =
      err instanceof LaunchError && err.code === "PIN_REQUIRED"
        ? "The profile has a PIN — open it once in the app (enter the PIN), then tasks can use it for 8 hours."
        : (err as Error).message;
    await finish(t, deviceId, { status: "failed", error: message });
    if (openedHere && params.closeWhenDone !== false) await close().catch(() => undefined);
  }
};

/** Keeps taking tasks while enabled; returns a function that stops it */
export const startTaskWorker = () => {
  let stopped = false;
  const loop = async () => {
    while (!stopped) {
      const settings = readWorkerSettings();
      if (!settings.enabled) return;
      try {
        const room = settings.maxAtOnce - running.size;
        const mem = await window.dicelogin?.resources?.system().catch(() => null);
        const enoughMemory = !mem?.ok || mem.data.freeMemory >= LOW_MEMORY;
        const device = await window.dicelogin?.app?.device?.();
        if (room > 0 && enoughMemory && device) {
          const { data } = await api.post("/tasks/claim", { deviceId: device.id, deviceName: device.name, limit: room, kinds: ["open", "close", "flow", "script", "cookies"] });
          for (const t of data.tasks as ClaimedTask[]) {
            running.add(t.id);
            void runTask(t, device.id).finally(() => running.delete(t.id));
          }
        }
      } catch {
        /* offline or signed out — try again later */
      }
      await sleep(POLL_MS);
    }
  };
  void loop();
  return () => {
    stopped = true;
  };
};

export const workerBusy = () => running.size;
