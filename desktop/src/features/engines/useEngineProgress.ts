"use client";

import { useEffect } from "react";
import toast from "react-hot-toast";
import { tr } from "@/i18n/t";
import { bannerDownloads } from "./bannerDownloads";

const NAME = { chromium: "DiceCore", firefox: "DiceFox" } as const;

/**
 * While DiceLogin downloads a browser engine (the first time, for a profile's version, or an update in
 * the background) a small note shows how far it is — nothing for the user to do.
 */
export function useEngineProgress(enabled: boolean) {
  useEffect(() => {
    const engines = enabled && typeof window !== "undefined" ? window.dicelogin?.engines : undefined;
    if (!engines) return;
    return engines.onProgress((p) => {
      if (bannerDownloads.has(`${p.engine}/${p.major}`)) return;
      const id = `engine-${p.engine}-${p.major}`;
      const name = `${NAME[p.engine] ?? "Browser"} ${p.major}`;
      if (p.stage === "failed") {
        // Settings → Browser engines says so, and a profile that needed it shows its own error
        toast.dismiss(id);
      } else if (p.stage === "extract" && p.percent >= 100) {
        toast.success(tr("{name} is ready", { name }), { id, duration: 3000 });
      } else {
        const what = p.stage === "extract" ? "Unpacking" : `Downloading · ${p.percent}%`;
        toast.loading(tr("Preparing {name}… {what}", { name, what }), { id });
      }
    });
  }, [enabled]);
}
