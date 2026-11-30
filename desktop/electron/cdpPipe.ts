// Chrome DevTools Protocol — "--remote-debugging-pipe" দিয়ে (কোনো network port খোলে না)।
// Chrome fd 3 থেকে command পড়ে, fd 4-এ উত্তর লেখে; প্রতিটা message "\0" দিয়ে শেষ।
import type { ChildProcess } from "child_process";
import type { Readable, Writable } from "stream";

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void; timer: NodeJS.Timeout };
export type CdpEvent = { method: string; params: Record<string, unknown>; sessionId?: string };

export class CdpPipe {
  private nextId = 1;
  private pending = new Map<number, Pending>();
  private buffer = "";
  private closed = false;
  private readonly out: Writable;
  private listeners = new Set<(e: CdpEvent) => void>();

  constructor(proc: ChildProcess) {
    const out = proc.stdio[3] as Writable | null;
    const inp = proc.stdio[4] as Readable | null;
    if (!out || !inp) throw new Error("Chrome did not open the DevTools pipe.");
    this.out = out;
    out.on("error", () => this.fail(new Error("DevTools pipe closed.")));
    inp.setEncoding("utf8");
    inp.on("data", (chunk: string) => this.onData(chunk));
    inp.on("close", () => this.fail(new Error("DevTools pipe closed.")));
    inp.on("error", () => this.fail(new Error("DevTools pipe closed.")));
  }

  /** Events (e.g. Target.attachedToTarget); returns an unsubscribe function */
  onEvent(fn: (e: CdpEvent) => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  get isClosed() {
    return this.closed;
  }

  /** sessionId = a page / iframe attached with flatten (otherwise the browser itself) */
  send<T = unknown>(method: string, params: Record<string, unknown> = {}, timeoutMs = 15000, sessionId?: string): Promise<T> {
    if (this.closed) return Promise.reject(new Error("DevTools pipe closed."));
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Chrome did not answer ${method}.`));
      }, timeoutMs);
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject, timer });
      this.out.write(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }) + "\0");
    });
  }

  private onData(chunk: string) {
    this.buffer += chunk;
    let end: number;
    while ((end = this.buffer.indexOf("\0")) !== -1) {
      const raw = this.buffer.slice(0, end);
      this.buffer = this.buffer.slice(end + 1);
      let msg: {
        id?: number;
        method?: string;
        params?: Record<string, unknown>;
        sessionId?: string;
        result?: unknown;
        error?: { message?: string };
      };
      try {
        msg = JSON.parse(raw);
      } catch {
        continue;
      }
      if (typeof msg.id !== "number") {
        if (msg.method) {
          const event: CdpEvent = { method: msg.method, params: msg.params ?? {}, sessionId: msg.sessionId };
          for (const fn of this.listeners) {
            try {
              fn(event);
            } catch {
              /* a listener must not break the pipe */
            }
          }
        }
        continue;
      }
      const p = this.pending.get(msg.id);
      if (!p) continue;
      this.pending.delete(msg.id);
      clearTimeout(p.timer);
      if (msg.error) p.reject(new Error(msg.error.message || "Chrome returned an error."));
      else p.resolve(msg.result);
    }
  }

  private fail(err: Error) {
    if (this.closed) return;
    this.closed = true;
    for (const [, p] of this.pending) {
      clearTimeout(p.timer);
      p.reject(err);
    }
    this.pending.clear();
  }
}
