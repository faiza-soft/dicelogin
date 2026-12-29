"use client";

import toast from "react-hot-toast";
import { RotateCcw } from "lucide-react";
import { tr } from "@/i18n/t";

/**
 * DiceLogin downloads a profile's browser engine by itself when it opens. If that download failed
 * (no internet, server busy) the message gets a "Try again" button. Returns false for other errors.
 */
export const offerEngine = (error: string, reopen: () => void): boolean => {
  if (!/^Couldn.t download Dice(Core|Fox)/.test(error)) return false;
  toast(
    (t) => (
      <div className="flex flex-col gap-2 text-sm">
        <span>{error}</span>
        <button
          className="inline-flex w-fit items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary-hover"
          onClick={() => {
            toast.dismiss(t.id);
            reopen();
          }}
        >
          <RotateCcw size={13} /> {tr("Try again")}
        </button>
      </div>
    ),
    { icon: "🧩", duration: 20000 },
  );
  return true;
};
