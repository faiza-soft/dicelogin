"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * − value + for a number that moves in steps (packs of profiles, one member at a time). The number can be
 * typed too; it snaps to the nearest step within min…max when the field loses focus.
 */
export default function Stepper({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format = (n) => n.toLocaleString("en-US"),
  disabled,
  className,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (n: number) => void;
  format?: (n: number) => string;
  disabled?: boolean;
  className?: string;
}) {
  // what is being typed (only while the field has focus)
  const [draft, setDraft] = useState<string | null>(null);

  const snap = (n: number) => {
    if (!Number.isFinite(n)) return value;
    const stepped = min + Math.round((n - min) / step) * step;
    return Math.min(max, Math.max(min, stepped));
  };
  const commit = () => {
    if (draft === null) return;
    const n = snap(Number(draft.replace(/[^\d]/g, "")));
    setDraft(null);
    if (n !== value) onChange(n);
  };

  const btn =
    "grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40 pointer-coarse:size-11";
  return (
    <div className={cn("flex items-center gap-1 rounded-lg border border-input bg-card p-1", disabled && "opacity-60", className)}>
      <button type="button" className={btn} aria-label={`Fewer ${label.toLowerCase()}`} disabled={disabled || value <= min} onClick={() => onChange(Math.max(min, value - step))}>
        <Minus size={16} />
      </button>
      <input
        inputMode="numeric"
        aria-label={label}
        disabled={disabled}
        value={draft ?? format(value)}
        onFocus={(e) => {
          setDraft(String(value));
          requestAnimationFrame(() => e.target.select());
        }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            const n = snap(Number((draft ?? String(value)).replace(/[^\d]/g, "")) + (e.key === "ArrowUp" ? step : -step));
            setDraft(String(n));
            onChange(n);
          }
        }}
        className="h-9 min-w-0 flex-1 bg-transparent text-center text-sm font-semibold tabular-nums text-foreground outline-none pointer-coarse:h-11"
      />
      <button type="button" className={btn} aria-label={`More ${label.toLowerCase()}`} disabled={disabled || value >= max} onClick={() => onChange(Math.min(max, value + step))}>
        <Plus size={16} />
      </button>
    </div>
  );
}
