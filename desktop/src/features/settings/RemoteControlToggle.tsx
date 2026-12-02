"use client";

import { useState } from "react";
import { remoteControlEnabled, setRemoteControlEnabled } from "@/lib/remoteControl";

/** Settings → Automation: let the cloud API open and close profiles on this computer (off by default) */
export default function RemoteControlToggle() {
  const [on, setOn] = useState(() => (typeof window !== "undefined" ? remoteControlEnabled() : false));
  return (
    <label className="inline-flex cursor-pointer items-start gap-2.5 text-sm text-foreground">
      <input
        type="checkbox"
        className="mt-0.5 size-4 rounded-sm accent-primary"
        checked={on}
        onChange={(e) => {
          setRemoteControlEnabled(e.target.checked);
          setOn(e.target.checked);
        }}
      />
      <span>
        Allow remote control
        <span className="mt-0.5 block text-xs text-muted-foreground">
          The cloud API (an API key with the “launch” permission) can open and close profiles on this computer while DiceLogin is open.
          Automation ports stay on this computer.
        </span>
      </span>
    </label>
  );
}
