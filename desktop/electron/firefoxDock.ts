// DiceFox's own script (an "autoconfig" script installed with the engine, run with Firefox's own rights):
// - macOS: the profile's number as a badge on Firefox's Dock icon (read from the profile's user.js);
// - Android / iOS profiles: every tab opens in Firefox's Responsive Design Mode, so the page is a phone in the
//   middle of the window (its size and touch come from the profile's user.js);
// - the window tools (arrange, synchronizer): a socket on 127.0.0.1 that only DiceLogin can use (its port and
//   secret are in the profile's user.js). Pages can't reach it: the profile sends even 127.0.0.1 to its proxy.
import fs from "fs";
import path from "path";

/** Firefox reads this pref (set in the profile's user.js) and shows it on its Dock icon */
export const FIREFOX_BADGE_PREF = "dicelogin.badge";
/** true: every tab opens as a phone (Responsive Design Mode) */
export const FIREFOX_PHONE_PREF = "dicelogin.phoneView";
/** "port:secret" — the socket DiceLogin uses to arrange the window and run the synchronizer */
export const FIREFOX_CONTROL_PREF = "dicelogin.control";

/**
 * Loaded in each tab (a frame script, with Firefox's rights, apart from the page's own scripts):
 * - in the main window of the synchronizer, notes the person's clicks, scrolling and keys (the same events and
 *   shape as DiceCore's listener), and passes them on;
 * - in the others, does them again as real input (trusted events, like a person's).
 */
export const FIREFOX_FRAME_SCRIPT = `(function () {
  const Cc = Components.classes, Ci = Components.interfaces;
  let on = false;
  let lastMove = 0;
  const mods = (e) => (e.altKey ? 1 : 0) | (e.ctrlKey ? 2 : 0) | (e.metaKey ? 4 : 0) | (e.shiftKey ? 8 : 0);
  const size = () => [content.innerWidth, content.innerHeight];
  const note = (ev) => sendAsyncMessage("dicelogin:ev", ev);
  const add = (type, fn) => addEventListener(type, (e) => { if (on && e.isTrusted) fn(e); }, true);
  for (const type of ["mousedown", "mouseup"]) add(type, (e) => note({ k: type, x: e.clientX, y: e.clientY, b: e.button, c: e.detail || 1, m: mods(e), s: size() }));
  add("mousemove", (e) => { const t = Date.now(); if (t - lastMove < 40) return; lastMove = t; note({ k: "mousemove", x: e.clientX, y: e.clientY, bs: e.buttons, m: mods(e), s: size() }); });
  add("wheel", (e) => note({ k: "wheel", x: e.clientX, y: e.clientY, dx: e.deltaX, dy: e.deltaY, m: mods(e), s: size() }));
  for (const type of ["keydown", "keyup"]) add(type, (e) => note({ k: type, key: e.key, code: e.code, kc: e.keyCode, m: mods(e), loc: e.location }));
  addMessageListener("dicelogin:listen", (m) => { on = m.data === true; });
  try { on = sendSyncMessage("dicelogin:state")[0] === true; } catch (e) {}

  let tip = null;
  const key = (e) => {
    tip = tip || Cc["@mozilla.org/text-input-processor;1"].createInstance(Ci.nsITextInputProcessor);
    if (!tip.beginInputTransactionForTests(content)) return;
    const ev = new content.KeyboardEvent("", { key: e.key, code: e.code, keyCode: e.kc, location: e.loc });
    if (e.k === "keydown") tip.keydown(ev); else tip.keyup(ev);
  };
  // Firefox 13x+ has Window.synthesizeMouseEvent; older ones windowUtils.sendMouseEvent
  const mouse = (u, type, x, y, button, clicks, modifiers, buttons) => {
    if (typeof content.synthesizeMouseEvent === "function") {
      content.synthesizeMouseEvent(type, x, y, { button, buttons, clickCount: clicks, modifiers, inputSource: 1 }, { isDOMEventSynthesized: false, isWidgetEventSynthesized: false, isAsyncEnabled: false });
    } else {
      u.sendMouseEvent(type, x, y, button, clicks, modifiers, false, 0, 1, false, false, buttons);
    }
  };
  addMessageListener("dicelogin:replay", (m) => {
    const u = content.windowUtils;
    const flags = (n) => (n & 1 ? u.MODIFIER_ALT : 0) | (n & 2 ? u.MODIFIER_CONTROL : 0) | (n & 4 ? u.MODIFIER_META : 0) | (n & 8 ? u.MODIFIER_SHIFT : 0);
    const [w, h] = size();
    for (const e of m.data) {
      try {
        if (e.key !== undefined) { key(e); continue; }
        const x = (e.x / Math.max(1, e.s[0])) * w, y = (e.y / Math.max(1, e.s[1])) * h;
        if (e.k === "wheel") u.sendWheelEvent(x, y, e.dx, e.dy, 0, 0, flags(e.m), 0, 0, 0);
        else if (e.k === "mousemove") mouse(u, "mousemove", x, y, 0, 0, flags(e.m), e.bs);
        else mouse(u, e.k, x, y, e.b, e.c, flags(e.m), e.k === "mousedown" ? [1, 4, 2, 8, 16][e.b] || 1 : 0);
      } catch (err) {}
    }
  });
})();`;

/**
 * Firefox runs an "autoconfig" script with the browser's own rights; this one puts the profile's number on the
 * Dock icon (macOS), and notes that it did (tests read the note), and opens a phone profile's tabs as a phone.
 */
export const FIREFOX_AUTOCONFIG = `// DiceLogin: the profile's number on the Dock icon; phone profiles' tabs as a phone
try {
  const Cc = Components.classes, Ci = Components.interfaces;
  const prefs = Cc["@mozilla.org/preferences-service;1"].getService(Ci.nsIPrefBranch);
  const show = {
    observe() {
      try {
        const n = prefs.getStringPref("${FIREFOX_BADGE_PREF}", "");
        if (!n) return;
        prefs.setStringPref("${FIREFOX_BADGE_PREF}.seen", n);
        Cc["@mozilla.org/widget/macdocksupport;1"].getService(Ci.nsIMacDockSupport).badgeText = n;
        prefs.setStringPref("${FIREFOX_BADGE_PREF}.shown", n);
      } catch (e) {}
    },
  };
  const obs = Cc["@mozilla.org/observer-service;1"].getService(Ci.nsIObserverService);
  obs.addObserver(show, "final-ui-startup");
  obs.addObserver(show, "browser-delayed-startup-finished");

  // Android / iOS: Firefox's Responsive Design Mode on every tab (its size from the devtools.responsive prefs)
  const phone = (win, tab) => {
    try {
      const { require } = ChromeUtils.importESModule("resource://devtools/shared/loader/Loader.sys.mjs");
      require("devtools/client/responsive/manager").openIfNeeded(win, tab, { trigger: "dicelogin" }).catch(() => {});
    } catch (e) {}
  };
  obs.addObserver({
    observe(win) {
      try {
        if (!prefs.getBoolPref("${FIREFOX_PHONE_PREF}", false) || !win.gBrowser) return;
        win.setTimeout(() => { for (const tab of win.gBrowser.tabs) phone(win, tab); }, 300);
        win.gBrowser.tabContainer.addEventListener("TabOpen", (e) => phone(win, e.target));
      } catch (e) {}
    },
  }, "browser-delayed-startup-finished");

  // the window tools: DiceLogin connects to 127.0.0.1:<port>, sends the secret, then one JSON message per line
  const control = prefs.getStringPref("${FIREFOX_CONTROL_PREF}", "");
  if (control) {
    const port = Number(control.split(":")[0]);
    const secret = control.split(":")[1] || "";
    const wm = Cc["@mozilla.org/appshell/window-mediator;1"].getService(Ci.nsIWindowMediator);
    const mm = Cc["@mozilla.org/globalmessagemanager;1"].getService();
    const system = Cc["@mozilla.org/scriptsecuritymanager;1"].getService(Ci.nsIScriptSecurityManager).getSystemPrincipal();
    let out = null;
    let listening = false;
    const send = (obj) => {
      if (!out) return;
      try { const s = unescape(encodeURIComponent(JSON.stringify(obj))) + "\\n"; out.write(s, s.length); } catch (e) { out = null; }
    };
    const browserWin = () => wm.getMostRecentWindow("navigator:browser");
    const tabAt = (win, i) => { const tabs = win && win.gBrowser ? win.gBrowser.tabs : []; return tabs[Math.min(i, tabs.length - 1)]; };
    mm.loadFrameScript("data:application/javascript," + encodeURIComponent(${JSON.stringify(FIREFOX_FRAME_SCRIPT)}), true);
    mm.addMessageListener("dicelogin:state", () => listening);
    mm.addMessageListener("dicelogin:ev", (m) => {
      try {
        // only the front window's tabs (a tab in another window of the profile has no match)
        const win = browserWin();
        const tab = win && win.gBrowser ? win.gBrowser.getTabForBrowser(m.target) : null;
        if (!tab) return;
        send({ t: "ev", tab: Array.prototype.indexOf.call(win.gBrowser.tabs, tab), e: m.data });
      } catch (e) {}
    });
    const handle = (msg) => {
      const win = browserWin();
      try {
        if (msg.t === "bounds") {
          if (!win) throw new Error("no window");
          if (win.windowState !== win.STATE_NORMAL) win.restore();
          win.moveTo(msg.left, msg.top);
          win.resizeTo(msg.width, msg.height);
        } else if (msg.t === "listen") {
          listening = msg.on === true;
          mm.broadcastAsyncMessage("dicelogin:listen", listening);
        } else if (msg.t === "tabs") {
          const tabs = win && win.gBrowser ? Array.from(win.gBrowser.tabs) : [];
          const shown = !!win && win.windowState !== win.STATE_MINIMIZED;
          return send({ t: "ok", id: msg.id, tabs: tabs.map((t) => ({ href: t.linkedBrowser.currentURI.spec, title: t.label, v: shown && t.selected, s: [t.linkedBrowser.clientWidth, t.linkedBrowser.clientHeight] })) });
        } else if (msg.t === "replay") {
          // front: the tab this window shows (what the person sees in the main window happens in what's shown here)
          const tab = msg.front && win && win.gBrowser ? win.gBrowser.selectedTab : tabAt(win, msg.tab);
          if (!tab) throw new Error("no tab");
          if (msg.url) tab.linkedBrowser.fixupAndLoadURIString(msg.url, { triggeringPrincipal: system });
          if (msg.e && msg.e.length) tab.linkedBrowser.messageManager.sendAsyncMessage("dicelogin:replay", msg.e);
        }
        if (msg.id) send({ t: "ok", id: msg.id });
      } catch (e) {
        if (msg.id) send({ t: "err", id: msg.id, m: String(e && e.message || e) });
      }
    };
    const server = Cc["@mozilla.org/network/server-socket;1"].createInstance(Ci.nsIServerSocket);
    server.init(port, true, 4);
    server.asyncListen({
      onSocketAccepted(_server, transport) {
        const input = transport.openInputStream(0, 0, 0);
        const output = transport.openOutputStream(1, 0, 0);
        const reader = Cc["@mozilla.org/scriptableinputstream;1"].createInstance(Ci.nsIScriptableInputStream);
        reader.init(input);
        const pump = Cc["@mozilla.org/network/input-stream-pump;1"].createInstance(Ci.nsIInputStreamPump);
        pump.init(input, 0, 0, false);
        let buf = "";
        let trusted = false;
        pump.asyncRead({
          onStartRequest() {},
          onStopRequest() {
            if (trusted && out === output) { out = null; listening = false; mm.broadcastAsyncMessage("dicelogin:listen", false); }
          },
          onDataAvailable(_req, _stream, _offset, count) {
            buf += reader.read(count);
            let nl;
            while ((nl = buf.indexOf("\\n")) >= 0) {
              const line = decodeURIComponent(escape(buf.slice(0, nl)));
              buf = buf.slice(nl + 1);
              if (!trusted) {
                // the first line is the secret; anything else is closed at once
                if (line !== secret || !secret) { transport.close(0); return; }
                trusted = true;
                out = output;
                continue;
              }
              try { handle(JSON.parse(line)); } catch (e) {}
            }
          },
        });
      },
      onStopListening() {},
    });
  }
} catch (e) {}
`;

export const FIREFOX_AUTOCONFIG_PREFS = `// DiceLogin: run dicelogin.cfg (the profile's number on the Dock icon, phone profiles as a phone)
pref("general.config.filename", "dicelogin.cfg");
pref("general.config.obscure_value", 0);
pref("general.config.sandbox_enabled", false);
`;

/**
 * The script for the engine in `resources`. The stealth DiceFox engine (Camoucat) has its own camoucat.cfg, and
 * only one .cfg file runs, so its settings go in ours, first and in a block of their own.
 */
export const firefoxScriptFor = (resources: string) => {
  let own = "";
  try {
    own = fs.readFileSync(path.join(resources, "camoucat.cfg"), "utf-8");
  } catch {
    return FIREFOX_AUTOCONFIG;
  }
  return `${FIREFOX_AUTOCONFIG}\n// ── The stealth engine's own settings (camoucat.cfg) ──\n{\ntry {\n${own}\n} catch (e) {}\n}\n`;
};

/** Put the script in a DiceFox engine (next to firefox.exe; macOS: Firefox.app/Contents/Resources); false if it can't be written */
export const installFirefoxScript = (resources: string) => {
  try {
    const cfg = path.join(resources, "dicelogin.cfg");
    const script = firefoxScriptFor(resources);
    if (fs.existsSync(cfg) && fs.readFileSync(cfg, "utf-8") === script) return true;
    fs.mkdirSync(path.join(resources, "defaults", "pref"), { recursive: true });
    fs.writeFileSync(path.join(resources, "defaults", "pref", "dicelogin-autoconfig.js"), FIREFOX_AUTOCONFIG_PREFS, "utf-8");
    fs.writeFileSync(cfg, script, "utf-8");
    return true;
  } catch {
    return false;
  }
};

/** The folder the script goes in for this firefox(.exe) */
export const firefoxScriptDir = (exe: string) => (process.platform === "darwin" ? path.join(path.dirname(exe), "..", "Resources") : path.dirname(exe));

/** This Firefox runs the current script (DiceFox engines do; a Firefox chosen in Settings usually doesn't) */
export const hasFirefoxScript = (exe: string) => {
  try {
    return fs.readFileSync(path.join(firefoxScriptDir(exe), "dicelogin.cfg"), "utf-8") === firefoxScriptFor(firefoxScriptDir(exe));
  } catch {
    return false;
  }
};
