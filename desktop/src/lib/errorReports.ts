import api from "@/lib/api";

// Error reports — sent to DiceLogin only when "Send error reports" is on (Settings, off by default).
// Only the error message and app / system versions go out: no profile data, cookies or page addresses.

const KEY = "dicelogin.errorReports";

type Report = { kind: "launch" | "crash"; message: string; details?: Record<string, string | number | boolean | null> };

export const errorReportsEnabled = () => {
  try {
    return localStorage.getItem(KEY) === "on";
  } catch {
    return false;
  }
};

export const setErrorReportsEnabled = (on: boolean) => {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    /* no storage */
  }
};

let queue: Report[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let versions: Promise<{ appVersion: string; os: string }> | null = null;

const appVersions = () => {
  versions ??= (async () => {
    const info = await window.dicelogin?.app?.info?.().catch(() => null);
    const ua = navigator.userAgent;
    return { appVersion: info?.version ?? "", os: /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "other" };
  })();
  return versions;
};

const send = async (reports: Report[], v?: { appVersion: string; os: string }) => {
  if (!reports.length) return;
  const meta = v ?? (await appVersions());
  await api
    .post("/client-errors", { reports: reports.slice(0, 20).map((r) => ({ ...r, message: r.message.slice(0, 2000), ...meta })) })
    .catch(() => undefined); // reporting must never cause another error
};

/** Queue one report (sent a few seconds later, together with others) */
export const reportClientError = (kind: Report["kind"], message: string, details?: Report["details"]) => {
  if (typeof window === "undefined" || !errorReportsEnabled() || !message) return;
  queue.push({ kind, message, details });
  if (timer) return;
  timer = setTimeout(() => {
    const batch = queue;
    queue = [];
    timer = null;
    void send(batch);
  }, 3000);
};

/** App crashes saved by the desktop app since last time: send them (if allowed), always clear them */
export const flushAppErrors = async () => {
  const take = window.dicelogin?.app?.takeErrors;
  if (!take) return;
  const r = await take().catch(() => null);
  if (!r?.ok || !r.data.reports.length || !errorReportsEnabled()) return;
  await send(
    r.data.reports.map((e) => ({ kind: e.kind, message: e.message, details: { ...e.details, at: e.at } })),
    { appVersion: r.data.appVersion, os: r.data.os },
  );
};
