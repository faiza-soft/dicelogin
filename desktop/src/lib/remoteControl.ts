import toast from "react-hot-toast";
import api, { apiBaseUrl, currentAccessToken, readStoredWorkspace } from "@/lib/api";
import { useRunStore } from "@/store/runStore";
import { parseSse } from "@/lib/sse";
import { tr } from "@/i18n/t";

// Remote control — with "Allow remote control" on (Settings, off by default), this app keeps a stream
// open to DiceLogin and opens / closes profiles when the cloud API asks (POST /api/v1/profiles/:id/launch).
// Commands run with this person's permissions in the team the app is working in.

const KEY = "dicelogin.remoteControl";

export const remoteControlEnabled = () => {
  try {
    return localStorage.getItem(KEY) === "on";
  } catch {
    return false;
  }
};

export const setRemoteControlEnabled = (on: boolean) => {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    /* no storage */
  }
  window.dispatchEvent(new Event("dicelogin:remote-control"));
};

type Command = { id: string; type: "launch" | "stop"; profileId: string; headless?: boolean };

const runCommand = async (cmd: Command) => {
  const store = useRunStore.getState();
  if (cmd.type === "stop") {
    if (store.run[cmd.profileId] === "running") await store.stop(cmd.profileId);
    return;
  }
  if (store.run[cmd.profileId] === "running" || store.run[cmd.profileId] === "starting") return;
  toast(tr("Opening a profile — asked through the DiceLogin API."), { icon: "🛰️" });
  if (cmd.headless) {
    // no window: the same path as the Local API (automation port on this computer)
    await store.openForAutomation(cmd.profileId, false, undefined, { headless: true, source: "remote" }).catch((err) => {
      toast.error((err as Error).message);
    });
  } else {
    await store.open(cmd.profileId, { source: "remote" });
  }
};

/** Keep the stream open while enabled; returns a function that stops it */
export const startRemoteControl = () => {
  let stopped = false;
  let ctrl: AbortController | null = null;
  let delay = 2000;

  const loop = async () => {
    while (!stopped && remoteControlEnabled()) {
      try {
        const device = await window.dicelogin?.app?.device?.();
        if (!device) return;
        // a quick call first, so an expired access token is refreshed
        await api.get("/auth/me");
        const token = currentAccessToken();
        if (!token) throw new Error("not signed in");
        ctrl = new AbortController();
        const ws = readStoredWorkspace();
        const url = `${apiBaseUrl}/devices/stream?deviceId=${encodeURIComponent(device.id)}&deviceName=${encodeURIComponent(device.name)}`;
        const res = await fetch(url, {
          headers: { Authorization: `Bearer ${token}`, "X-DiceLogin-Client": "desktop", ...(ws ? { "X-DiceLogin-Workspace": ws } : {}) },
          signal: ctrl.signal,
        });
        if (!res.ok || !res.body) throw new Error(`stream ${res.status}`);
        delay = 2000;
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf = parseSse(buf + dec.decode(value, { stream: true }), (event, data) => {
            if (event !== "command") return;
            try {
              void runCommand(JSON.parse(data) as Command);
            } catch {
              /* bad command */
            }
          });
        }
      } catch {
        /* offline, signed out, server restarted — try again a bit later */
      }
      if (stopped) return;
      await new Promise((r) => setTimeout(r, delay));
      delay = Math.min(delay * 2, 60_000);
    }
  };
  void loop();

  return () => {
    stopped = true;
    ctrl?.abort();
  };
};
