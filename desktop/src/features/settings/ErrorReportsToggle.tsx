"use client";

import { useState } from "react";
import { errorReportsEnabled, setErrorReportsEnabled } from "@/lib/errorReports";

/** Settings → About: allow sending error reports (off by default) */
export default function ErrorReportsToggle() {
  const [on, setOn] = useState(() => (typeof window !== "undefined" ? errorReportsEnabled() : false));
  return (
    <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-foreground">
      <input
        type="checkbox"
        className="size-4 rounded-sm accent-primary"
        checked={on}
        onChange={(e) => {
          setErrorReportsEnabled(e.target.checked);
          setOn(e.target.checked);
        }}
      />
      Send error reports to DiceLogin
    </label>
  );
}
