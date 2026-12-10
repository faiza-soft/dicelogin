// macOS DiceFox: the profile's number as a badge on Firefox's Dock icon. Only Firefox's own code can
// reach the Dock, so the engine gets a small "autoconfig" script (installed with it) that reads the
// number from the profile's user.js.
import fs from "fs";
import path from "path";

/** Firefox reads this pref (set in the profile's user.js) and shows it on its Dock icon */
export const FIREFOX_BADGE_PREF = "dicelogin.badge";

/**
 * Firefox runs an "autoconfig" script with the browser's own rights; this one only puts the profile's
 * number on the Dock icon (macOS), and notes that it did (tests read the note).
 */
export const FIREFOX_AUTOCONFIG = `// DiceLogin: the profile's number on the Dock icon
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
} catch (e) {}
`;

export const FIREFOX_AUTOCONFIG_PREFS = `// DiceLogin: run dicelogin.cfg (the profile's number on the Dock icon)
pref("general.config.filename", "dicelogin.cfg");
pref("general.config.obscure_value", 0);
pref("general.config.sandbox_enabled", false);
`;

/** Put the Dock-badge script in a macOS Firefox (Firefox.app/Contents/Resources); false if it can't be written */
export const installFirefoxDockScript = (resources: string) => {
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
