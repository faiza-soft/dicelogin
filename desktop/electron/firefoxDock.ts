// DiceFox's own script (an "autoconfig" script installed with the engine, run with Firefox's own rights):
// - macOS: the profile's number as a badge on Firefox's Dock icon (read from the profile's user.js);
// - Android / iOS profiles: every tab opens in Firefox's Responsive Design Mode, so the page is a phone in the
//   middle of the window (its size and touch come from the profile's user.js).
import fs from "fs";
import path from "path";

/** Firefox reads this pref (set in the profile's user.js) and shows it on its Dock icon */
export const FIREFOX_BADGE_PREF = "dicelogin.badge";
/** true: every tab opens as a phone (Responsive Design Mode) */
export const FIREFOX_PHONE_PREF = "dicelogin.phoneView";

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
} catch (e) {}
`;

export const FIREFOX_AUTOCONFIG_PREFS = `// DiceLogin: run dicelogin.cfg (the profile's number on the Dock icon, phone profiles as a phone)
pref("general.config.filename", "dicelogin.cfg");
pref("general.config.obscure_value", 0);
pref("general.config.sandbox_enabled", false);
`;

/** Put the script in a DiceFox engine (next to firefox.exe; macOS: Firefox.app/Contents/Resources); false if it can't be written */
export const installFirefoxScript = (resources: string) => {
  try {
    const cfg = path.join(resources, "dicelogin.cfg");
    if (fs.existsSync(cfg) && fs.readFileSync(cfg, "utf-8") === FIREFOX_AUTOCONFIG) return true;
    fs.mkdirSync(path.join(resources, "defaults", "pref"), { recursive: true });
    fs.writeFileSync(path.join(resources, "defaults", "pref", "dicelogin-autoconfig.js"), FIREFOX_AUTOCONFIG_PREFS, "utf-8");
    fs.writeFileSync(cfg, FIREFOX_AUTOCONFIG, "utf-8");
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
    return fs.readFileSync(path.join(firefoxScriptDir(exe), "dicelogin.cfg"), "utf-8") === FIREFOX_AUTOCONFIG;
  } catch {
    return false;
  }
};
