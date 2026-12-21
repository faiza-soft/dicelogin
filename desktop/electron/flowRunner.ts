// Runs a no-code flow in an open DiceCore profile, through the profile's own DevTools pipe
// (no network port). Clicks and typing are real input events at the element's position, with small
// random delays, the way a person would. One new tab per run, so the profile's other tabs stay as they were.
import fs from "fs";
import path from "path";
import type { CdpPipe } from "./cdpPipe";

export type Step =
  | { type: "goto"; url: string }
  | { type: "waitFor"; selector: string; timeoutMs: number }
  | { type: "click"; selector: string }
  | { type: "type"; selector: string; text: string; clear: boolean }
  | { type: "press"; key: string }
  | { type: "scroll"; selector?: string; pixels: number }
  | { type: "wait"; minMs: number; maxMs: number }
  | { type: "screenshot"; name: string }
  | { type: "extract"; selector: string; saveAs: string; attribute?: string }
  | { type: "ifExists"; selector: string; then: Step[]; else: Step[] }
  | { type: "repeat"; times: number; steps: Step[] }
  | { type: "stop"; message: string };

export type FlowResult = { ok: boolean; outputs: Record<string, string>; screenshots: string[]; log: string; error: string | null; stoppedAt?: number };

class FlowStop extends Error {}
class FlowCancelled extends Error {}

const rand = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** {{name}} → value; unknown names stay as they are */
export const fill = (text: string, vars: Record<string, string>) => text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (m, k: string) => (k in vars ? vars[k] : m));

const KEY: Record<string, { code: string; vk: number; text?: string }> = {
  Enter: { code: "Enter", vk: 13, text: "\r" },
  Tab: { code: "Tab", vk: 9 },
  Escape: { code: "Escape", vk: 27 },
  Backspace: { code: "Backspace", vk: 8 },
  ArrowDown: { code: "ArrowDown", vk: 40 },
  ArrowUp: { code: "ArrowUp", vk: 38 },
  ArrowLeft: { code: "ArrowLeft", vk: 37 },
  ArrowRight: { code: "ArrowRight", vk: 39 },
  PageDown: { code: "PageDown", vk: 34 },
  PageUp: { code: "PageUp", vk: 33 },
  Home: { code: "Home", vk: 36 },
  End: { code: "End", vk: 35 },
  Space: { code: "Space", vk: 32, text: " " },
};

const safeName = (s: string) => s.replace(/[^\w .-]+/g, "_").slice(0, 80) || "shot";

export const runFlow = async (
  cdp: CdpPipe,
  steps: Step[],
  opts: { vars: Record<string, string>; screenshotDir: string; isCancelled: () => boolean; label: string; keepTab?: boolean },
): Promise<FlowResult> => {
  const lines: string[] = [];
  const log = (msg: string) => lines.push(`${new Date().toISOString().slice(11, 19)} ${msg}`);
  const outputs: Record<string, string> = {};
  const vars = { ...opts.vars };
  const screenshots: string[] = [];
  let n = 0;

  const { targetId } = await cdp.send<{ targetId: string }>("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send<{ sessionId: string }>("Target.attachToTarget", { targetId, flatten: true });
  const send = <T = unknown>(method: string, params: Record<string, unknown> = {}, timeoutMs = 30000) => cdp.send<T>(method, params, timeoutMs, sessionId);
  await send("Page.enable").catch(() => undefined);
  await send("Page.bringToFront").catch(() => undefined);

  const evaluate = async <T>(expression: string): Promise<T> => {
    const r = await send<{ result?: { value?: T }; exceptionDetails?: { text?: string } }>("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text ?? "Script error");
    return r.result?.value as T;
  };
  const q = (sel: string) => JSON.stringify(sel);

  const exists = (sel: string) => evaluate<boolean>(`(() => { try { return !!document.querySelector(${q(sel)}); } catch { return false; } })()`);

  const waitFor = async (sel: string, timeoutMs: number) => {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      const visible = await evaluate<boolean>(
        `(() => { const e = document.querySelector(${q(sel)}); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; })()`,
      ).catch(() => false);
      if (visible) return;
      if (opts.isCancelled()) throw new FlowCancelled("Cancelled");
      await sleep(250);
    }
    throw new Error(`"${sel}" didn't appear within ${Math.round(timeoutMs / 1000)} s`);
  };

  /** The element's centre (scrolled into view), with a little randomness like a hand */
  const pointOf = async (sel: string) => {
    await waitFor(sel, 10_000);
    const r = await evaluate<{ x: number; y: number; w: number; h: number }>(
      `(() => { const e = document.querySelector(${q(sel)}); e.scrollIntoView({ block: "center", inline: "center" }); const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`,
    );
    await sleep(rand(80, 200));
    return { x: r.x + r.w / 2 + rand(-Math.min(5, r.w / 4), Math.min(5, r.w / 4)), y: r.y + r.h / 2 + rand(-Math.min(3, r.h / 4), Math.min(3, r.h / 4)) };
  };

  const click = async (sel: string) => {
    const { x, y } = await pointOf(sel);
    // a phone profile is tapped (one opened by hand turns mouse clicks into taps, and Chrome doesn't answer ours then)
    if (await evaluate<boolean>("navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches").catch(() => false)) {
      await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      await sleep(rand(40, 110));
      await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      return;
    }
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    await sleep(rand(40, 120));
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
    await sleep(rand(40, 110));
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  };

  const press = async (key: string) => {
    const k = KEY[key];
    if (!k) throw new Error(`Unknown key ${key}`);
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: key === "Space" ? " " : key, code: k.code, windowsVirtualKeyCode: k.vk, text: k.text });
    await sleep(rand(30, 90));
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: key === "Space" ? " " : key, code: k.code, windowsVirtualKeyCode: k.vk });
  };

  const waitLoaded = async (timeoutMs = 60_000) => {
    const end = Date.now() + timeoutMs;
    await sleep(300);
    while (Date.now() < end) {
      const state = await evaluate<string>("document.readyState").catch(() => "loading");
      if (state === "complete") return;
      if (opts.isCancelled()) throw new FlowCancelled("Cancelled");
      await sleep(250);
    }
    log("the page kept loading for 60 s — going on");
  };

  const run = async (list: Step[]): Promise<void> => {
    for (const step of list) {
      if (opts.isCancelled()) throw new FlowCancelled("Cancelled");
      n++;
      switch (step.type) {
        case "goto": {
          const url = fill(step.url, vars);
          if (!/^https?:\/\//i.test(url)) throw new Error(`Not a web address: ${url}`);
          log(`open ${url}`);
          const r = await send<{ errorText?: string }>("Page.navigate", { url }, 60_000);
          if (r.errorText) throw new Error(`Couldn't open ${url}: ${r.errorText}`);
          await waitLoaded();
          break;
        }
        case "waitFor":
          log(`wait for ${step.selector}`);
          await waitFor(step.selector, step.timeoutMs);
          break;
        case "click":
          log(`click ${step.selector}`);
          await click(step.selector);
          await sleep(rand(150, 400));
          break;
        case "type": {
          const text = fill(step.text, vars);
          log(`type into ${step.selector}`);
          await click(step.selector);
          if (step.clear) {
            await evaluate(`(() => { const e = document.querySelector(${q(step.selector)}); if ("value" in e) { e.value = ""; e.dispatchEvent(new Event("input", { bubbles: true })); } })()`);
          }
          for (const ch of text) {
            await send("Input.insertText", { text: ch });
            await sleep(rand(35, 140));
          }
          break;
        }
        case "press":
          log(`press ${step.key}`);
          await press(step.key);
          break;
        case "scroll":
          if (step.selector) {
            log(`scroll to ${step.selector}`);
            await pointOf(step.selector);
          } else {
            log(`scroll ${step.pixels}px`);
            const vp = await evaluate<{ w: number; h: number }>("({ w: innerWidth, h: innerHeight })");
            let left = step.pixels;
            while (left !== 0) {
              const chunk = Math.sign(left) * Math.min(Math.abs(left), rand(80, 160));
              await send("Input.dispatchMouseEvent", { type: "mouseWheel", x: vp.w / 2, y: vp.h / 2, deltaX: 0, deltaY: chunk });
              left -= chunk;
              await sleep(rand(20, 60));
            }
          }
          break;
        case "wait": {
          const ms = rand(step.minMs, Math.max(step.minMs, step.maxMs));
          log(`wait ${(ms / 1000).toFixed(1)} s`);
          const end = Date.now() + ms;
          while (Date.now() < end) {
            if (opts.isCancelled()) throw new FlowCancelled("Cancelled");
            await sleep(Math.min(500, end - Date.now()));
          }
          break;
        }
        case "screenshot": {
          const { data } = await send<{ data: string }>("Page.captureScreenshot", { format: "png" });
          fs.mkdirSync(opts.screenshotDir, { recursive: true });
          const file = path.join(opts.screenshotDir, `${safeName(opts.label)} - ${safeName(step.name)} - ${Date.now()}.png`);
          fs.writeFileSync(file, Buffer.from(data, "base64"));
          screenshots.push(file);
          log(`screenshot ${path.basename(file)}`);
          break;
        }
        case "extract": {
          await waitFor(step.selector, 10_000);
          const value = await evaluate<string>(
            step.attribute
              ? `(document.querySelector(${q(step.selector)}).getAttribute(${q(step.attribute)}) ?? "")`
              : `(document.querySelector(${q(step.selector)}).innerText ?? "").trim()`,
          );
          const v = String(value ?? "").slice(0, 2000);
          vars[step.saveAs] = v;
          outputs[step.saveAs] = v;
          log(`${step.saveAs} = ${v.slice(0, 80)}`);
          break;
        }
        case "ifExists": {
          const yes = await exists(step.selector);
          log(`${step.selector} ${yes ? "is there" : "isn't there"}`);
          await run(yes ? step.then : step.else);
          break;
        }
        case "repeat":
          for (let i = 0; i < step.times; i++) {
            vars.i = String(i + 1);
            await run(step.steps);
          }
          break;
        case "stop":
          throw new FlowStop(fill(step.message, vars) || "Stopped by the flow");
      }
    }
  };

  let error: string | null = null;
  let ok = true;
  try {
    await run(steps);
    log("done");
  } catch (err) {
    if (err instanceof FlowStop) log(`stop: ${err.message}`);
    else {
      ok = false;
      error = err instanceof FlowCancelled ? "Cancelled" : `Step ${n}: ${(err as Error).message}`;
      log(`failed — ${error}`);
    }
  } finally {
    if (!opts.keepTab) await cdp.send("Target.closeTarget", { targetId }).catch(() => undefined);
  }
  return { ok, outputs, screenshots, log: lines.join("\n"), error, ...(ok ? {} : { stoppedAt: n }) };
};
