// Extra protection (experimental, per profile; the app's form turns it on for new DiceCore profiles).
// DiceCore: one script put into every page, frame and worker before any site code runs
// (Page.addScriptToEvaluateOnNewDocument / Runtime.evaluate on paused workers — see geo.ts).
// Rules: values come from the profile's seed (the same every visit, different per profile);
// the same drawing gives the same result; wrapped functions still look native (name, length, toString).
// DiceFox: Firefox's own fingerprinting protection (prefs).

export type ProtectionSettings = {
  enabled: boolean;
  seed: string;
  /** how pixels and sound are changed. 1: anywhere · 2: never where a site knows the right value (flat colour,
   * silence). A profile keeps the one it started with, so its values don't change after an update */
  noise: 1 | 2;
  canvas: boolean;
  webglImage: boolean;
  audio: boolean;
  clientRects: boolean;
  webgl: "real" | "masked";
  webgpu: "auto" | "real" | "hide";
  deviceMemory: number | null;
  battery: "real" | "desktop";
  mediaDevices: { audioinput: number; audiooutput: number; videoinput: number } | null;
  network: "real" | "masked";
  voices: "real" | "os";
};

const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const pick = <T extends string>(v: unknown, allowed: readonly T[], d: T): T => (allowed.includes(v as T) ? (v as T) : d);

/** The stored settings, checked again (they come from the window) */
export const readProtection = (raw: unknown): ProtectionSettings | null => {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.enabled !== true || typeof r.seed !== "string" || !/^[0-9a-f]{16,64}$/.test(r.seed)) return null;
  const md = r.mediaDevices as Record<string, unknown> | null | undefined;
  const count = (v: unknown) => Math.min(Math.max(Math.round(Number(v) || 0), 0), 4);
  return {
    enabled: true,
    seed: r.seed,
    noise: r.noise === 2 ? 2 : 1,
    canvas: bool(r.canvas, true),
    webglImage: bool(r.webglImage, true),
    audio: bool(r.audio, true),
    clientRects: bool(r.clientRects, true),
    webgl: pick(r.webgl, ["real", "masked"] as const, "real"),
    webgpu: pick(r.webgpu, ["auto", "real", "hide"] as const, "auto"),
    deviceMemory: [0.5, 1, 2, 4, 8].includes(Number(r.deviceMemory)) ? Number(r.deviceMemory) : null,
    battery: pick(r.battery, ["real", "desktop"] as const, "real"),
    mediaDevices: md && typeof md === "object" ? { audioinput: count(md.audioinput), audiooutput: count(md.audiooutput), videoinput: count(md.videoinput) } : null,
    network: pick(r.network, ["real", "masked"] as const, "real"),
    voices: pick(r.voices, ["real", "os"] as const, "os"),
  };
};

/** 32-bit number from the seed (FNV-1a) */
export const seedNumber = (seed: string, salt = "") => {
  let h = 0x811c9dc5;
  for (const ch of seed + salt) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
};

// Common graphics cards as Chrome reports them (ANGLE strings), per operating system
const GPUS: Record<string, { vendor: string; renderer: string }[]> = {
  windows: [
    { vendor: "Google Inc. (NVIDIA)", renderer: "ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 SUPER Direct3D11 vs_5_0 ps_5_0, D3D11)" },
    { vendor: "Google Inc. (NVIDIA)", renderer: "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)" },
    { vendor: "Google Inc. (Intel)", renderer: "ANGLE (Intel, Intel(R) UHD Graphics 630 Direct3D11 vs_5_0 ps_5_0, D3D11)" },
    { vendor: "Google Inc. (Intel)", renderer: "ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)" },
    { vendor: "Google Inc. (AMD)", renderer: "ANGLE (AMD, AMD Radeon RX 580 2048SP Direct3D11 vs_5_0 ps_5_0, D3D11)" },
  ],
  mac: [
    { vendor: "Google Inc. (Apple)", renderer: "ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)" },
    { vendor: "Google Inc. (Apple)", renderer: "ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)" },
    { vendor: "Google Inc. (Intel Inc.)", renderer: "ANGLE (Intel Inc., Intel(R) Iris(TM) Plus Graphics 655, OpenGL 4.1)" },
  ],
  linux: [
    { vendor: "Google Inc. (Intel)", renderer: "ANGLE (Intel, Mesa Intel(R) UHD Graphics 620 (KBL GT2), OpenGL 4.6)" },
    { vendor: "Google Inc. (NVIDIA Corporation)", renderer: "ANGLE (NVIDIA Corporation, NVIDIA GeForce GTX 1050/PCIe/SSE2, OpenGL 4.5.0)" },
  ],
  android: [
    { vendor: "Google Inc. (Qualcomm)", renderer: "ANGLE (Qualcomm, Adreno (TM) 650, OpenGL ES 3.2)" },
    { vendor: "Google Inc. (ARM)", renderer: "ANGLE (ARM, Mali-G78, OpenGL ES 3.2)" },
  ],
  ios: [{ vendor: "Apple Inc.", renderer: "Apple GPU" }],
};

export const gpuFor = (os: string, seed: string) => {
  const list = GPUS[os] ?? GPUS.windows;
  return list[seedNumber(seed, "gpu") % list.length];
};

// voices that exist on every system in Chrome (online ones) — and which local ones belong to which OS
const VOICE_OS: Record<string, RegExp> = {
  windows: /^Microsoft /,
  mac: /^(Alex|Samantha|Daniel|Karen|Moira|Tessa|Fiona|Victoria|Fred|Thomas|Anna|Amelie|Yuna|Kyoko|Ting-Ting)\b/,
  linux: /^(espeak|English \(|default)/i,
};

/** The script for this profile (null = nothing to change). `cores` and `platform`: workers only, where
 * DevTools' overrides of them don't reach */
export const protectionScript = (p: ProtectionSettings | null, os: string, cores?: number, platform?: string): string | null => {
  if (!p) return cores || platform ? SCRIPT.replace("__CFG__", JSON.stringify({ seed: 0, voicesForeign: [], cores, platform })) : null;
  const gpu = p.webgl === "masked" ? gpuFor(os, p.seed) : null;
  const hideWebgpu = p.webgpu === "hide" || (p.webgpu === "auto" && p.webgl === "masked");
  const voicesForeign = p.voices === "os" ? Object.entries(VOICE_OS).filter(([k]) => k !== os).map(([, re]) => re.source) : [];
  const cfg = {
    seed: seedNumber(p.seed),
    noise: p.noise,
    canvas: p.canvas,
    webglImage: p.webglImage,
    audio: p.audio,
    rects: p.clientRects,
    gpu,
    hideWebgpu,
    deviceMemory: p.deviceMemory,
    battery: p.battery === "desktop",
    media: p.mediaDevices,
    network: p.network === "masked" ? { effectiveType: "4g", downlink: 10, rtt: 50, saveData: false, type: "ethernet" } : null,
    voicesForeign,
    cores: cores ?? null,
    platform: platform ?? null,
  };
  // nothing chosen: no script at all (its wrapped toString alone would only give the profile away)
  const changes = [cfg.canvas, cfg.webglImage, cfg.audio, cfg.rects, cfg.gpu, cfg.hideWebgpu, cfg.deviceMemory, cfg.battery, cfg.media, cfg.network, cfg.voicesForeign.length, cfg.cores, cfg.platform];
  if (!changes.some(Boolean)) return null;
  return SCRIPT.replace("__CFG__", JSON.stringify(cfg));
};

// Runs in pages, frames and workers. No globals are left behind.
const SCRIPT = String.raw`(() => {
  const C = __CFG__;
  const G = globalThis;
  const FP = Function.prototype;
  const originals = new WeakMap();
  const nativeToString = FP.toString;
  const wrap = (target, handler) => {
    const p = new Proxy(target, handler);
    originals.set(p, target);
    return p;
  };
  // wrapped functions print like the originals: "function toDataURL() { [native code] }"
  const toStringProxy = new Proxy(nativeToString, {
    apply(t, self, args) {
      return Reflect.apply(t, originals.get(self) || self, args);
    },
  });
  originals.set(toStringProxy, nativeToString);
  Object.defineProperty(FP, "toString", { ...Object.getOwnPropertyDescriptor(FP, "toString"), value: toStringProxy });

  const method = (proto, name, make) => {
    if (!proto) return;
    const d = Object.getOwnPropertyDescriptor(proto, name);
    if (!d || typeof d.value !== "function") return;
    Object.defineProperty(proto, name, { ...d, value: wrap(d.value, { apply: make(d.value) }) });
  };
  const getter = (proto, name, value) => {
    if (!proto) return;
    const d = Object.getOwnPropertyDescriptor(proto, name);
    if (!d || !d.get) return;
    Object.defineProperty(proto, name, { ...d, get: wrap(d.get, { apply: (t, self, args) => value(() => Reflect.apply(t, self, args), self) }) });
  };

  // seeded numbers: the same input always gives the same output for this profile
  const mix = (a) => {
    a = Math.imul(a ^ (a >>> 16), 0x45d9f3b);
    a = Math.imul(a ^ (a >>> 16), 0x45d9f3b);
    return (a ^ (a >>> 16)) >>> 0;
  };
  const h = (n) => mix((C.seed ^ Math.imul(n | 0, 0x9e3779b1)) >>> 0);

  // ── canvas / WebGL pixels: flip the lowest bit of one channel in about 1 of 64 drawn pixels ──
  const noisePixels = (data, width, x0, y0) => {
    for (let i = 0, n = data.length / 4; i < n; i++) {
      if (data[i * 4 + 3] === 0) continue;
      const x = x0 + (i % width);
      const y = y0 + ((i / width) | 0);
      const r = h(y * 65537 + x);
      if ((r & 63) === 0) data[i * 4 + ((r >>> 6) % 3)] ^= 1;
    }
  };

  // noise 2: only pixels unlike all four neighbours (the soft edges of text and curves), about 1 of 8. A flat fill
  // or a straight edge keeps its exact colour: a site knows what it painted there. "wide" is the same area with one
  // more pixel on each side, so reading a part gives the same pixels as reading the whole; at the canvas's own
  // border there is nothing to compare with, so those stay as they are.
  const noiseEdges = (data, w, hgt, x0, y0, wide, cw, ch) => {
    const W = w + 2;
    const same = (a, b) => wide[a] === wide[b] && wide[a + 1] === wide[b + 1] && wide[a + 2] === wide[b + 2] && wide[a + 3] === wide[b + 3];
    const whole = data instanceof Uint8ClampedArray;
    for (let j = 0; j < hgt; j++) {
      const y = y0 + j;
      if (y < 1 || y >= ch - 1) continue;
      for (let i = 0; i < w; i++) {
        const x = x0 + i;
        if (x < 1 || x >= cw - 1) continue;
        const r = h(y * 65537 + x);
        if ((r & 7) !== 0) continue;
        const o = ((j + 1) * W + i + 1) * 4;
        if (wide[o + 3] === 0 || same(o, o - 4) || same(o, o + 4) || same(o, o - W * 4) || same(o, o + W * 4)) continue;
        const k = (j * w + i) * 4 + ((r >>> 6) % 3);
        if (whole) data[k] ^= 1;
        else data[k] += 1 / 1024;
      }
    }
  };

  if (C.canvas) {
    const CRC2D = G.CanvasRenderingContext2D && G.CanvasRenderingContext2D.prototype;
    const OCRC2D = G.OffscreenCanvasRenderingContext2D && G.OffscreenCanvasRenderingContext2D.prototype;
    for (const proto of [CRC2D, OCRC2D]) {
      method(proto, "getImageData", (orig) => (t, self, args) => {
        const img = Reflect.apply(t, self, args);
        try {
          if (C.noise === 2) {
            const x = Math.min(args[0] | 0, (args[0] | 0) + (args[2] | 0));
            const y = Math.min(args[1] | 0, (args[1] | 0) + (args[3] | 0));
            const wide = Reflect.apply(t, self, [x - 1, y - 1, img.width + 2, img.height + 2, ...args.slice(4)]);
            noiseEdges(img.data, img.width, img.height, x, y, wide.data, self.canvas.width, self.canvas.height);
          } else noisePixels(img.data, img.width, Math.floor(args[0]) || 0, Math.floor(args[1]) || 0);
        } catch (e) {}
        return img;
      });
    }
    // a noisy copy for exports (the page's own canvas isn't changed). Two ways to make it — a canvas element
    // (pages) and an OffscreenCanvas (workers, convertToBlob) — each tried if the other fails: when no copy
    // can be made the real pixels would go out, so one failing step must not decide that.
    // willReadFrequently keeps the copy in memory: reading it back never depends on the graphics card.
    const makers = {
      element: (w, hgt) => {
        if (typeof document === "undefined") return null;
        const c = document.createElement("canvas");
        c.width = w;
        c.height = hgt;
        return c;
      },
      offscreen: (w, hgt) => (typeof OffscreenCanvas === "function" ? new OffscreenCanvas(w, hgt) : null),
    };
    const noisyCopy = (canvas, order) => {
      const w = canvas.width, hgt = canvas.height;
      if (!w || !hgt || w * hgt > 16777216) return null;
      for (const kind of order) {
        try {
          const copy = makers[kind](w, hgt);
          if (!copy) continue;
          const ctx = copy.getContext("2d", { willReadFrequently: true });
          ctx.drawImage(canvas, 0, 0);
          ctx.putImageData(ctx.getImageData(0, 0, w, hgt), 0, 0); // getImageData is wrapped above: noisy
          return { kind, copy };
        } catch (e) {}
      }
      return null;
    };
    const HCE = G.HTMLCanvasElement && G.HTMLCanvasElement.prototype;
    if (HCE) {
      const toDataURL = HCE.toDataURL;
      const toBlob = HCE.toBlob;
      /** a canvas element holding the noisy copy (an OffscreenCanvas copy is drawn onto one) */
      const asElement = (self) => {
        const made = noisyCopy(self, ["element", "offscreen"]);
        if (!made) return null;
        if (made.kind === "element") return made.copy;
        try {
          const tmp = makers.element(self.width, self.height);
          tmp.getContext("2d").drawImage(made.copy, 0, 0);
          return tmp;
        } catch (e) {
          return null;
        }
      };
      method(HCE, "toDataURL", () => (t, self, args) => Reflect.apply(toDataURL, asElement(self) || self, args));
      method(HCE, "toBlob", () => (t, self, args) => Reflect.apply(toBlob, asElement(self) || self, args));
    }
    const OC = G.OffscreenCanvas && G.OffscreenCanvas.prototype;
    method(OC, "convertToBlob", () => (t, self, args) => {
      const made = noisyCopy(self, ["offscreen"]);
      return Reflect.apply(t, made ? made.copy : self, args);
    });
  }

  if (C.webglImage) {
    for (const ctor of [G.WebGLRenderingContext, G.WebGL2RenderingContext]) {
      method(ctor && ctor.prototype, "readPixels", () => (t, self, args) => {
        const r = Reflect.apply(t, self, args);
        const px = args[6];
        if (px && px.length && args[2] > 0) {
          try {
            noisePixels(px, args[2], args[0] | 0, args[1] | 0);
          } catch (e) {}
        }
        return r;
      });
    }
  }

  if (C.gpu) {
    for (const ctor of [G.WebGLRenderingContext, G.WebGL2RenderingContext]) {
      method(ctor && ctor.prototype, "getParameter", () => (t, self, args) => {
        if (args[0] === 37445) return C.gpu.vendor; // UNMASKED_VENDOR_WEBGL
        if (args[0] === 37446) return C.gpu.renderer; // UNMASKED_RENDERER_WEBGL
        return Reflect.apply(t, self, args);
      });
    }
  }
  if (C.hideWebgpu) {
    for (const proto of [G.Navigator && G.Navigator.prototype, G.WorkerNavigator && G.WorkerNavigator.prototype]) getter(proto, "gpu", () => undefined);
  }

  // ── audio: tiny seeded changes, once per buffer ──
  if (C.audio && G.AudioBuffer) {
    const done = new WeakMap();
    const getChannelData = G.AudioBuffer.prototype.getChannelData;
    const noisy = (buf, ch) => {
      const data = Reflect.apply(getChannelData, buf, [ch]);
      let set = done.get(buf);
      if (!set) done.set(buf, (set = new Set()));
      if (!set.has(ch)) {
        set.add(ch);
        // noise 2: silence and level parts stay exact (also a buffer the page is about to fill itself)
        for (let i = 0; i < data.length; i += 97) if (C.noise !== 2 || (data[i] !== 0 && data[i] !== data[i - 1])) data[i] += ((h(i + ch * 7919) % 1000) - 500) * 1e-10;
      }
      return data;
    };
    method(G.AudioBuffer.prototype, "getChannelData", () => (t, self, args) => noisy(self, args[0] | 0));
    method(G.AudioBuffer.prototype, "copyFromChannel", () => (t, self, args) => {
      noisy(self, args[1] | 0);
      return Reflect.apply(t, self, args);
    });
    const AN = G.AnalyserNode && G.AnalyserNode.prototype;
    method(AN, "getFloatFrequencyData", () => (t, self, args) => {
      const r = Reflect.apply(t, self, args);
      const a = args[0];
      if (a && a.length) for (let i = 0; i < a.length; i += 7) a[i] += ((h(i * 31) % 1000) - 500) * 1e-6;
      return r;
    });
  }

  // ── element sizes: sub-pixel offsets, the same for the same box ──
  if (C.rects && G.DOMRect) {
    const off = (r) => {
      const k = h(Math.round(r.width * 100) * 31 + Math.round(r.height * 100));
      return ((k % 2000) - 1000) * 1e-7;
    };
    const fix = (r) => {
      if (!r || !r.width) return r;
      const d = off(r);
      return new DOMRect(r.x + d, r.y + d, r.width + d, r.height + d);
    };
    for (const proto of [G.Element && G.Element.prototype, G.Range && G.Range.prototype]) {
      method(proto, "getBoundingClientRect", () => (t, self, args) => fix(Reflect.apply(t, self, args)));
      method(proto, "getClientRects", () => (t, self, args) => {
        const list = Reflect.apply(t, self, args);
        return new Proxy(list, {
          get(target, key) {
            if (key === "item") return (i) => fix(target.item(i));
            if (typeof key === "string" && /^\d+$/.test(key)) return fix(target.item(Number(key)));
            if (key === Symbol.iterator) return function* () { for (let i = 0; i < target.length; i++) yield fix(target.item(i)); };
            const v = Reflect.get(target, key, target);
            return typeof v === "function" ? v.bind(target) : v;
          },
        });
      });
    }
  }

  // ── device details ──
  if (C.cores && G.WorkerNavigator) getter(G.WorkerNavigator.prototype, "hardwareConcurrency", () => C.cores);
  if (C.platform && G.WorkerNavigator) getter(G.WorkerNavigator.prototype, "platform", () => C.platform);
  if (C.deviceMemory) {
    for (const proto of [G.Navigator && G.Navigator.prototype, G.WorkerNavigator && G.WorkerNavigator.prototype]) getter(proto, "deviceMemory", () => C.deviceMemory);
  }
  if (C.battery && G.BatteryManager) {
    const B = G.BatteryManager.prototype;
    getter(B, "charging", () => true);
    getter(B, "chargingTime", () => 0);
    getter(B, "dischargingTime", () => Infinity);
    getter(B, "level", () => 1);
  }
  if (C.network && G.NetworkInformation) {
    const N = G.NetworkInformation.prototype;
    for (const k of Object.keys(C.network)) getter(N, k, () => C.network[k]);
  }
  if (C.voicesForeign.length && G.speechSynthesis && G.SpeechSynthesis) {
    const foreign = C.voicesForeign.map((s) => new RegExp(s, "i"));
    method(G.SpeechSynthesis.prototype, "getVoices", () => (t, self, args) => Reflect.apply(t, self, args).filter((v) => !foreign.some((re) => re.test(v.name))));
  }
  if (C.media && G.MediaDevices) {
    method(G.MediaDevices.prototype, "enumerateDevices", () => (t, self, args) =>
      Reflect.apply(t, self, args).then((real) => {
        // after permission is given, labels are real — leave the list alone then
        if (!real.length || real.some((d) => d.label)) return real;
        const out = [];
        const kinds = ["audioinput", "videoinput", "audiooutput"];
        for (let k = 0; k < kinds.length; k++) {
          const kind = kinds[k];
          // before permission Chrome shows one of a kind at most, without its id
          const n = Math.min(C.media[kind], 1);
          for (let i = 0; i < n; i++) {
            const base = real[i % real.length];
            const fields = { deviceId: "", groupId: "", kind, label: "" };
            out.push(new Proxy(base, {
              get(target, key) {
                if (key in fields) return fields[key];
                if (key === "toJSON") return () => ({ ...fields });
                const v = Reflect.get(target, key, target);
                return typeof v === "function" ? v.bind(target) : v;
              },
            }));
          }
        }
        return out;
      }),
    );
  }
})();`;

/** Firefox's own protection (randomized canvas, audio and more) for DiceFox profiles */
export const firefoxProtectionPrefs = (p: ProtectionSettings | null): [string, string | number | boolean][] =>
  p ? [["privacy.fingerprintingProtection", true]] : [];
