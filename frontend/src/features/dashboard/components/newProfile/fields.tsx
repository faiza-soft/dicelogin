"use client";

import { forwardRef } from "react";
import { cn } from "@/lib/utils";

// New profile form primitives — DESIGN_SYSTEM.md §8 (label-left grid, neutral focus)

export const inputClass =
  "h-9 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground outline-none transition-colors placeholder:text-subtle-foreground focus:border-foreground/40 focus:ring-3 focus:ring-foreground/[0.06] disabled:opacity-60";

/** এক লাইনের field: বাঁয়ে label (+hint), ডানে control */
export function FormRow({
  label,
  hint,
  htmlFor,
  children,
}: {
  label: string;
  hint?: string;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-2 py-3 sm:grid-cols-[200px_1fr] sm:gap-6">
      <div className="sm:pt-2">
        <label htmlFor={htmlFor} className="text-sm font-medium text-foreground">
          {label}
        </label>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </div>
      <div className="min-w-0 max-w-2xl">{children}</div>
    </div>
  );
}

export const TextInput = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function TextInput({ className, ...rest }, ref) {
    return <input ref={ref} className={cn(inputClass, className)} {...rest} />;
  },
);

export function Select({
  value,
  onChange,
  options,
  className,
  ...rest
}: Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "onChange"> & {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={cn(inputClass, "pr-8", className)} {...rest}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** Value-ভিত্তিক segmented control (icon সহ) */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; icon?: React.ReactNode }[];
  ariaLabel: string;
}) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="inline-flex flex-wrap gap-0.5 rounded-md bg-muted p-1">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-sm px-3 text-sm font-medium transition-colors",
              active ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.icon}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** বড় option card (title + description) — WebRTC ইত্যাদির জন্য */
export function ChoiceCards<T extends string>({
  value,
  onChange,
  options,
  name,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; title: string; description: string; badge?: string }[];
  name: string;
}) {
  return (
    <div className="grid gap-2">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <label
            key={o.value}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
              active ? "border-primary bg-primary-soft/50" : "border-border hover:bg-accent/60",
            )}
          >
            <input
              type="radio"
              name={name}
              checked={active}
              onChange={() => onChange(o.value)}
              className="mt-0.5 size-4 accent-primary"
            />
            <span className="min-w-0">
              <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                {o.title}
                {o.badge && (
                  <span className="rounded-sm bg-primary-soft px-1.5 py-0.5 text-[10px] font-medium text-primary">{o.badge}</span>
                )}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{o.description}</span>
            </span>
          </label>
        );
      })}
    </div>
  );
}
