// Flow recorder — while on, what the person does in an open DiceCore profile becomes flow steps:
// pages opened, clicks, typing, Enter. Password fields are recorded as {{password}}, never their value.
// Works through the profile's DevTools pipe; the page gets a small listener and a binding to report back.
import type { CdpEvent, CdpPipe } from "./cdpPipe";
import type { Step } from "./flowRunner";
import { isPhoneFrame } from "./geo";

const BINDING = "__diceRecord";

// runs in every page (top frame only) while recording
const RECORDER_JS = `(() => {
  if (window.top !== window || window.__diceRecOn) return;
  window.__diceRecOn = true;
  const send = (s) => { try { window.${BINDING}(JSON.stringify(s)); } catch (e) {} };
  const unique = (s) => { try { return document.querySelectorAll(s).length === 1; } catch (e) { return false; } };
  const sel = (el) => {
    if (!(el instanceof Element)) return null;
    if (el.id && unique("#" + CSS.escape(el.id))) return "#" + CSS.escape(el.id);
    for (const a of ["data-testid", "data-test", "name", "aria-label", "placeholder"]) {
      const v = el.getAttribute(a);
      if (!v) continue;
      const s = el.tagName.toLowerCase() + "[" + a + "=" + JSON.stringify(v) + "]";
      if (unique(s)) return s;
    }
    const parts = [];
    let e = el;
    while (e && e.nodeType === 1 && parts.length < 6) {
      if (e.id && unique("#" + CSS.escape(e.id))) { parts.unshift("#" + CSS.escape(e.id)); break; }
      let p = e.tagName.toLowerCase();
      const same = e.parentElement ? Array.from(e.parentElement.children).filter((c) => c.tagName === e.tagName) : [];
      if (same.length > 1) p += ":nth-of-type(" + (same.indexOf(e) + 1) + ")";
      parts.unshift(p);
      e = e.parentElement;
    }
    return parts.join(" > ");
  };
  addEventListener("click", (ev) => {
    const t = ev.target instanceof Element ? (ev.target.closest("a,button,input,select,textarea,label,[role=button],[onclick]") || ev.target) : null;
    const s = t && sel(t);
    if (s) send({ type: "click", selector: s });
  }, true);
  addEventListener("change", (ev) => {
    const t = ev.target;
    if (!(t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement)) return;
    if (["checkbox", "radio", "submit", "button", "file"].includes(t.type)) return;
    const s = sel(t);
    if (s) send({ type: "type", selector: s, text: t.type === "password" ? "{{password}}" : t.value, clear: true });
  }, true);
  addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && !(ev.target instanceof HTMLTextAreaElement)) send({ type: "press", key: "Enter" });
  }, true);
})();`;

type Session = { sessionId: string; scriptId?: string };

export class FlowRecorder {
  private steps: Step[] = [];
  private sessions = new Map<string, Session>(); // targetId → session
  private off: (() => void) | null = null;
  private lastClickAt = 0;

  constructor(private cdp: CdpPipe) {}

  private push(step: Step) {
    const last = this.steps[this.steps.length - 1];
    // typing into a field right after clicking it: the type step clicks by itself
    if (step.type === "type" && last?.type === "click" && last.selector === step.selector) this.steps.pop();
    // the same field changed twice: keep the last value
    if (step.type === "type" && last?.type === "type" && last.selector === step.selector) this.steps.pop();
    if (step.type === "click") this.lastClickAt = Date.now();
    this.steps.push(step);
  }

  private async attach(targetId: string, url?: string) {
    if (this.sessions.has(targetId)) return;
    const { sessionId } = await this.cdp.send<{ sessionId: string }>("Target.attachToTarget", { targetId, flatten: true });
    const s: Session = { sessionId };
    this.sessions.set(targetId, s);
    await this.cdp.send("Runtime.enable", {}, 10000, sessionId).catch(() => undefined);
    await this.cdp.send("Page.enable", {}, 10000, sessionId).catch(() => undefined);
    await this.cdp.send("Runtime.addBinding", { name: BINDING }, 10000, sessionId).catch(() => undefined);
    const r = await this.cdp
      .send<{ identifier: string }>("Page.addScriptToEvaluateOnNewDocument", { source: RECORDER_JS }, 10000, sessionId)
      .catch(() => null);
    s.scriptId = r?.identifier;
    await this.cdp.send("Runtime.evaluate", { expression: RECORDER_JS }, 10000, sessionId).catch(() => undefined);
    if (url && /^https?:/i.test(url) && !this.steps.length) this.steps.push({ type: "goto", url });
  }

  async start() {
    this.off = this.cdp.onEvent((e: CdpEvent) => void this.onEvent(e));
    await this.cdp.send("Target.setDiscoverTargets", { discover: true }).catch(() => undefined);
    const { targetInfos } = await this.cdp.send<{ targetInfos: { targetId: string; type: string; url: string }[] }>("Target.getTargets");
    for (const t of targetInfos.filter((x) => x.type === "page" && !isPhoneFrame(x.url))) await this.attach(t.targetId, t.url).catch(() => undefined);
  }

  private async onEvent(e: CdpEvent) {
    if (e.method === "Target.targetCreated") {
      const info = e.params.targetInfo as { targetId: string; type: string; url?: string } | undefined;
      if (info?.type === "page" && !isPhoneFrame(info.url)) await this.attach(info.targetId).catch(() => undefined);
      return;
    }
    if (!e.sessionId || ![...this.sessions.values()].some((s) => s.sessionId === e.sessionId)) return;
    if (e.method === "Runtime.bindingCalled" && e.params.name === BINDING) {
      try {
        const step = JSON.parse(String(e.params.payload)) as Step;
        if (["click", "type", "press"].includes(step.type)) this.push(step);
      } catch {
        /* not ours */
      }
      return;
    }
    if (e.method === "Page.frameNavigated") {
      const frame = e.params.frame as { parentId?: string; url?: string } | undefined;
      if (!frame || frame.parentId || !frame.url || !/^https?:/i.test(frame.url)) return;
      // a page that opened because of a click isn't a separate step
      if (Date.now() - this.lastClickAt < 2500) return;
      const last = this.steps[this.steps.length - 1];
      if (last?.type === "goto" && last.url === frame.url) return;
      this.push({ type: "goto", url: frame.url });
    }
  }

  async stop(): Promise<Step[]> {
    this.off?.();
    for (const s of this.sessions.values()) {
      if (s.scriptId) await this.cdp.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: s.scriptId }, 5000, s.sessionId).catch(() => undefined);
      await this.cdp.send("Runtime.evaluate", { expression: "window.__diceRecOn = false" }, 5000, s.sessionId).catch(() => undefined);
      await this.cdp.send("Target.detachFromTarget", { sessionId: s.sessionId }, 5000).catch(() => undefined);
    }
    this.sessions.clear();
    return this.steps;
  }
}
