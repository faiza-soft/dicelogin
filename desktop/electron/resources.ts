// CPU and memory of each open profile: its browser process and all the processes it started
// (tabs, GPU, network…). One Windows process query per sample; CPU is the change since the last sample.
import { execFile } from "child_process";
import { listProcessesPosix } from "./platform";
import { ipcMain } from "electron";
import os from "os";
import { runningPids } from "./launcher";
import { isTrustedSender } from "./origins";

export type Proc = { pid: number; parent: number; memory: number; cpu100ns: number };

// one line per process: "pid parent privateBytes cpuTime(100ns)"
const QUERY =
  "$ErrorActionPreference='SilentlyContinue';" +
  "Get-CimInstance Win32_Process -Filter \"Name='chrome.exe' OR Name='firefox.exe'\" | " +
  "ForEach-Object { '{0} {1} {2} {3}' -f $_.ProcessId, $_.ParentProcessId, $_.PrivatePageCount, ([int64]$_.KernelModeTime + [int64]$_.UserModeTime) }";

export const parseProcessLines = (out: string): Proc[] =>
  out
    .split(/\r?\n/)
    .map((l) => l.trim().split(/\s+/).map(Number))
    .filter((n) => n.length === 4 && n.every(Number.isFinite))
    .map(([pid, parent, memory, cpu100ns]) => ({ pid, parent, memory, cpu100ns }));

/** All Chrome / Firefox processes on this computer (Windows) */
export const listBrowserProcesses = () =>
  new Promise<Proc[]>((resolve) => {
    if (process.platform !== "win32") return void listProcessesPosix().then(resolve);
    execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", QUERY],
      { windowsHide: true, timeout: 15000, maxBuffer: 8 * 1024 * 1024 },
      (err, out) => resolve(err ? [] : parseProcessLines(out)),
    );
  });

/** The process and everything under it */
export const treeOf = (root: number, procs: Proc[]) => {
  const children = new Map<number, Proc[]>();
  for (const p of procs) children.set(p.parent, [...(children.get(p.parent) ?? []), p]);
  const self = procs.find((p) => p.pid === root);
  const out: Proc[] = self ? [self] : [];
  const seen = new Set<number>([root]);
  const queue = [root];
  while (queue.length) {
    for (const c of children.get(queue.shift()!) ?? []) {
      if (seen.has(c.pid)) continue;
      seen.add(c.pid);
      out.push(c);
      queue.push(c.pid);
    }
  }
  return out;
};

/** CPU % of the whole computer from the change in CPU time between two samples */
export const cpuPercent = (tree: Proc[], prevCpu: Map<number, number> | null, wallMs: number, cores: number) => {
  if (!prevCpu || wallMs <= 0) return null;
  let delta = 0;
  for (const p of tree) {
    const before = prevCpu.get(p.pid);
    // a process that started since the last sample: all of its time so far
    delta += before === undefined ? p.cpu100ns : Math.max(0, p.cpu100ns - before);
  }
  return Math.min(100, Math.round((delta / 10_000 / wallMs / cores) * 1000) / 10);
};

let last: { at: number; cpu: Map<number, number> } | null = null;

/** CPU % and memory per open profile */
export const sampleResources = async () => {
  const roots = runningPids();
  const procs = roots.length ? await listBrowserProcesses() : [];
  const now = Date.now();
  const cores = os.cpus().length || 1;
  const prev = last;
  const profiles: Record<string, { cpu: number | null; memory: number; processes: number }> = {};
  for (const { id, pid } of roots) {
    const tree = treeOf(pid, procs);
    profiles[id] = {
      cpu: cpuPercent(tree, prev?.cpu ?? null, prev ? now - prev.at : 0, cores),
      memory: tree.reduce((n, p) => n + p.memory, 0),
      processes: tree.length,
    };
  }
  last = { at: now, cpu: new Map(procs.map((p) => [p.pid, p.cpu100ns])) };
  return { profiles, system: { freeMemory: os.freemem(), totalMemory: os.totalmem(), cores } };
};

export function registerResourcesIpc() {
  ipcMain.handle("resources:sample", async (event) => {
    if (!isTrustedSender(event)) return { ok: false, error: "Not allowed." };
    try {
      return { ok: true, data: await sampleResources() };
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  });
  ipcMain.handle("resources:system", (event) => {
    if (!isTrustedSender(event)) return { ok: false, error: "Not allowed." };
    return { ok: true, data: { freeMemory: os.freemem(), totalMemory: os.totalmem(), cores: os.cpus().length } };
  });
}
