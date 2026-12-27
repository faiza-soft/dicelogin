// The window tools' connection to an open DiceFox profile: dicelogin.cfg (in the engine) listens on
// 127.0.0.1:<port> when the profile's user.js has dicelogin.control = "<port>:<secret>". The first line sent is
// the secret, then one JSON message per line each way.
import crypto from "crypto";
import net from "net";

export type ControlTab = { href: string; title: string; v: boolean; s: [number, number] };
type Reply = { t: "ok" | "err"; id: number; m?: string; tabs?: ControlTab[] };
type Incoming = Reply | { t: "ev"; tab: number; e: unknown };

export const newControlSecret = () => crypto.randomBytes(18).toString("base64url");

export class FirefoxControl {
  private sock: net.Socket | null = null;
  private connecting: Promise<net.Socket> | null = null;
  private buf = "";
  private next = 0;
  private waiting = new Map<number, { resolve: (r: Reply) => void; reject: (e: Error) => void; timer: NodeJS.Timeout }>();
  private listeners = new Set<(tab: number, e: unknown) => void>();
  closed = false;

  constructor(
    readonly port: number,
    private readonly secret: string,
  ) {}

  /** Firefox may still be starting: try for a while */
  private connect() {
    if (this.sock && !this.sock.destroyed) return Promise.resolve(this.sock);
    if (this.connecting) return this.connecting;
    this.connecting = (async () => {
      const until = Date.now() + 20_000;
      for (;;) {
        if (this.closed) throw new Error("The profile was closed.");
        const s = await new Promise<net.Socket | null>((resolve) => {
          const c = net.connect(this.port, "127.0.0.1");
          c.once("connect", () => resolve(c));
          c.once("error", () => resolve(null));
        });
        if (s) {
          s.setNoDelay(true);
          s.write(`${this.secret}\n`);
          s.on("data", (d) => this.onData(d));
          s.on("error", () => undefined);
          s.on("close", () => {
            if (this.sock === s) this.sock = null;
            for (const w of this.waiting.values()) {
              clearTimeout(w.timer);
              w.reject(new Error("The profile's window closed."));
            }
            this.waiting.clear();
          });
          this.sock = s;
          return s;
        }
        if (Date.now() > until) throw new Error("This DiceFox window doesn't answer. Close it and open it again.");
        await new Promise((r) => setTimeout(r, 400));
      }
    })().finally(() => {
      this.connecting = null;
    });
    return this.connecting;
  }

  private onData(d: Buffer) {
    this.buf += d.toString("utf8");
    let nl: number;
    while ((nl = this.buf.indexOf("\n")) >= 0) {
      const line = this.buf.slice(0, nl);
      this.buf = this.buf.slice(nl + 1);
      let msg: Incoming;
      try {
        msg = JSON.parse(line) as Incoming;
      } catch {
        continue;
      }
      if (msg.t === "ev") {
        for (const fn of this.listeners) fn(msg.tab, msg.e);
        continue;
      }
      const w = this.waiting.get(msg.id);
      if (!w) continue;
      this.waiting.delete(msg.id);
      clearTimeout(w.timer);
      if (msg.t === "ok") w.resolve(msg);
      else w.reject(new Error(msg.m || "DiceFox couldn't do that."));
    }
  }

  async request(msg: Record<string, unknown>, timeout = 5000): Promise<Reply> {
    const s = await this.connect();
    const id = ++this.next;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        reject(new Error("DiceFox didn't answer in time."));
      }, timeout);
      this.waiting.set(id, { resolve, reject, timer });
      s.write(`${JSON.stringify({ ...msg, id })}\n`);
    });
  }

  /** input noted in the window while listening */
  onEvent(fn: (tab: number, e: unknown) => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  close() {
    this.closed = true;
    this.sock?.destroy();
    this.sock = null;
  }
}
