// DiceLogin's own Chromium (github.com/mahbubul-faizaexpress/dicecore-chromium) changes values inside the browser,
// where a page can't notice it. A build says what it can do in dicelogin-engine.json next to its program:
//   {"switches":["seed","standard-fonts","cores","memory","hide-local-voices"]}
// What the engine does is taken out of the page script (protection.ts); with nothing left there is no script at all.
// Any other Chrome has no such file and works as before.
import fs from "fs";
import path from "path";
import type { Hardware } from "./fingerprint";
import type { ProtectionSettings } from "./protection";

const KNOWN = ["seed", "standard-fonts", "cores", "memory", "hide-local-voices"] as const;
export type EngineSwitch = (typeof KNOWN)[number];

export const engineSwitches = (chromeExe: string): Set<EngineSwitch> => {
  try {
    const info = JSON.parse(fs.readFileSync(path.join(path.dirname(chromeExe), "dicelogin-engine.json"), "utf8")) as { switches?: unknown };
    return new Set(KNOWN.filter((k) => Array.isArray(info.switches) && info.switches.includes(k)));
  } catch {
    return new Set();
  }
};

/** The engine's arguments for this profile, and what is left for the page script and the workers' script */
export const planEngine = (can: Set<EngineSwitch>, p: ProtectionSettings | null, hw: Pick<Hardware, "cores" | "standardFonts">, os: string, host: string) => {
  const args: string[] = [];
  const left = p ? { ...p } : null;
  let workerCores = hw.cores;

  // one seed is for canvas and sound together: with only one of them chosen the script does it
  if (left?.canvas && left.audio && can.has("seed")) {
    args.push(`--dice-seed=${left.seed}`);
    left.canvas = false;
    left.audio = false;
    // a page knows the size of a box it made: a changed one would give the profile away
    left.clientRects = false;
  }
  // fonts the user or Office added are the same in all profiles of a computer
  if ((left || hw.standardFonts) && can.has("standard-fonts") && host === "windows" && os === "windows") args.push("--dice-standard-fonts");
  if (hw.cores && can.has("cores")) {
    args.push(`--dice-cores=${hw.cores}`);
    workerCores = undefined;
  }
  // 0.5 and 1 GB aren't values Chrome reports on a computer any more: the engine doesn't take them
  if (left?.deviceMemory && left.deviceMemory >= 2 && can.has("memory")) {
    args.push(`--dice-memory=${left.deviceMemory}`);
    left.deviceMemory = null;
  }
  if (left?.voices === "os") {
    if (os === host) {
      // nothing to hide; only worth leaving out where that ends the script
      if (can.size) left.voices = "real";
    } else if (can.has("hide-local-voices")) {
      args.push("--dice-hide-local-voices");
      left.voices = "real";
    }
  }
  return { args, protection: left, workerCores };
};
