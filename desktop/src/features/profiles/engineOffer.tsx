"use client";

import toast from "react-hot-toast";
import { Download } from "lucide-react";

/**
 * Opening failed because this computer has no browser for the profile — offer to download the DiceCore
 * engine it needs (official Chrome for Testing build), then open the profile. Returns false when the
 * error is something else.
 */
export const offerEngine = (error: string, reopen: () => void): boolean => {
  const engines = typeof window !== "undefined" ? window.dicelogin?.engines : undefined;
  if (!engines) return false;
  const fixed = /DiceCore (\d+) isn.t downloaded/.exec(error);
  if (!fixed && !/^Google Chrome was not found/.test(error)) return false;

  toast(
    (t) => (
      <div className="flex flex-col gap-2 text-sm">
        <span>{error}</span>
        <button
          className="inline-flex w-fit items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary-hover"
          onClick={() => {
            toast.dismiss(t.id);
            void install(engines, fixed ? Number(fixed[1]) : null, reopen);
          }}
        >
          <Download size={13} /> Download DiceCore{fixed ? ` ${fixed[1]}` : ""} and open
        </button>
      </div>
    ),
    { icon: "🧩", duration: 20000 },
  );
  return true;
};

const install = async (engines: NonNullable<NonNullable<Window["dicelogin"]>["engines"]>, wanted: number | null, reopen: () => void) => {
  const id = toast.loading("Finding the DiceCore version…");
  let major = wanted;
  if (major === null) {
    const list = await engines.list();
    major = list.ok ? (list.data.available.find((a) => a.stable) ?? list.data.available[0])?.major ?? null : null;
    if (major === null) {
      toast.error("Couldn’t reach Google to download DiceCore. Check the internet connection, or try Settings → Browser engines.", { id });
      return;
    }
  }
  const stop = engines.onProgress((p) => {
    if (p.major === major) toast.loading(`${p.stage === "extract" ? "Unpacking" : "Downloading"} DiceCore ${major}… ${Math.round(p.percent)}%`, { id });
  });
  const r = await engines.install(major);
  stop();
  if (!r.ok) {
    toast.error(r.error, { id });
    return;
  }
  toast.success(`DiceCore ${major} is ready — opening the profile`, { id });
  reopen();
};
