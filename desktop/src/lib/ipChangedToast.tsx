"use client";

import toast from "react-hot-toast";
import { tr } from "@/i18n/t";

/** A running profile's proxy now exits from a different IP — offer to close the profile */
export const showIpChanged = (opts: { name: string; from: string; to: string; onClose: () => void }) =>
  toast(
    (t) => (
      <div className="space-y-2 text-sm">
        <p>
          <span className="font-medium">{opts.name}</span>{tr(": the proxy’s IP changed from")} <span className="font-mono">{opts.from}</span> {tr("to")}{" "}
          <span className="font-mono">{opts.to}</span>{tr(". Sites may notice the switch.")}
        </p>
        <div className="flex gap-2">
          <button
            onClick={() => {
              toast.dismiss(t.id);
              opts.onClose();
            }}
            className="rounded-md bg-destructive px-2.5 py-1 text-xs font-medium text-white hover:opacity-90"
          >
            {tr("Close profile")}
          </button>
          <button onClick={() => toast.dismiss(t.id)} className="rounded-md border border-border px-2.5 py-1 text-xs font-medium hover:bg-accent">
            {tr("Keep open")}
          </button>
        </div>
      </div>
    ),
    { icon: "⚠️", duration: 30000 },
  );
