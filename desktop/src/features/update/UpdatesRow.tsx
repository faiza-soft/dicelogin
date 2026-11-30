"use client";

import { useState } from "react";
import { CircleCheck, Loader2, RefreshCw, TriangleAlert } from "lucide-react";
import { btn } from "@/components/common/buttons";
import { useUpdateStatus } from "./useUpdateStatus";

/** Settings → About: version ও update */
export default function UpdatesRow() {
  const status = useUpdateStatus();
  const [busy, setBusy] = useState(false);

  if (!status) return <p className="text-sm text-muted-foreground">Updates are available in the desktop app.</p>;

  const check = async () => {
    setBusy(true);
    try {
      await window.dicelogin?.update?.check();
    } finally {
      setBusy(false);
    }
  };

  let line: React.ReactNode;
  switch (status.state) {
    case "disabled":
      line = <span className="text-muted-foreground">Automatic updates aren&apos;t set up for this build.</span>;
      break;
    case "checking":
      line = (
        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
          <Loader2 size={14} className="animate-spin" /> Checking for updates…
        </span>
      );
      break;
    case "downloading":
      line = (
        <span className="inline-flex items-center gap-1.5 text-foreground">
          <Loader2 size={14} className="animate-spin text-primary" /> Downloading {status.next}… {status.percent}%
        </span>
      );
      break;
    case "ready":
      line = (
        <span className="inline-flex items-center gap-1.5 text-foreground">
          <CircleCheck size={14} className="text-success" /> {status.next} is ready — it installs when you restart.
        </span>
      );
      break;
    case "error":
      line = (
        <span className="inline-flex items-center gap-1.5 text-foreground">
          <TriangleAlert size={14} className="text-warning" /> {status.message}
        </span>
      );
      break;
    default:
      line = (
        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
          <CircleCheck size={14} className="text-success" /> You have the latest version
          {status.checkedAt ? ` · checked ${new Date(status.checkedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : ""}
        </span>
      );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm">
        <span className="font-medium text-foreground">DiceLogin {status.version}</span>
      </p>
      <p className="text-sm">{line}</p>
      <div className="flex flex-wrap gap-2">
        {status.state === "ready" ? (
          <button onClick={() => void window.dicelogin?.update?.install()} className={btn.primary}>
            Restart to update
          </button>
        ) : (
          <button
            onClick={check}
            disabled={busy || status.state === "disabled" || status.state === "checking" || status.state === "downloading"}
            className={btn.secondary}
          >
            <RefreshCw size={15} className={busy ? "animate-spin" : undefined} /> Check for updates
          </button>
        )}
      </div>
    </div>
  );
}
