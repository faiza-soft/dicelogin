"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { tr } from "@/i18n/t";

/** Settings → Appearance → Interface size. Ctrl + / Ctrl − / Ctrl 0 change it too. */
export default function InterfaceSize() {
  const app = typeof window !== "undefined" ? window.dicelogin?.app : undefined;
  const [state, setState] = useState<{ zoom: number; steps: number[] } | null>(null);

  useEffect(() => {
    if (!app?.uiZoom) return;
    let live = true;
    void app.uiZoom().then((s) => live && setState(s));
    const off = app.onUiZoom?.((zoom) => setState((s) => (s ? { ...s, zoom } : s)));
    return () => {
      live = false;
      off?.();
    };
  }, [app]);

  if (!app?.uiZoom) return <p className="text-sm text-muted-foreground">{tr("Use your browser's zoom (Ctrl + / Ctrl −).")}</p>;
  if (!state) return null;

  return (
    <div role="radiogroup" aria-label={tr("Interface size")} className="inline-flex flex-wrap items-center gap-0.5 rounded-md bg-muted p-0.5">
      {state.steps.map((z) => {
        const active = Math.abs(z - state.zoom) < 0.001;
        return (
          <button
            key={z}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => void app.setUiZoom?.(z).then((zoom) => zoom && setState({ ...state, zoom }))}
            className={cn(
              "inline-flex h-7 items-center rounded-sm px-2 text-xs font-medium tabular-nums transition-colors",
              active ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {Math.round(z * 100)}%
          </button>
        );
      })}
    </div>
  );
}
