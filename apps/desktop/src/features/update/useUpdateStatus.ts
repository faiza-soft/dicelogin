"use client";

import { useEffect, useState } from "react";

/** Desktop app-এর update অবস্থা (web-এ null) — Electron থেকে live */
export function useUpdateStatus() {
  const [status, setStatus] = useState<DiceLoginUpdateStatus | null>(null);

  useEffect(() => {
    const api = window.dicelogin?.update;
    if (!api) return;
    void api.status().then((s) => s && setStatus(s));
    return api.onStatus(setStatus);
  }, []);

  return status;
}
