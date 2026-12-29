"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { FlowStep } from "@/services/automation.service";
import { cn } from "@/lib/utils";
import { tr } from "@/i18n/t";

type StepType = FlowStep["type"];

export const STEP_LABEL: Record<StepType, string> = {
  goto: tr("Open page"),
  waitFor: tr("Wait for element"),
  click: tr("Click"),
  type: tr("Type text"),
  press: tr("Press key"),
  scroll: tr("Scroll"),
  wait: tr("Wait (random)"),
  screenshot: tr("Screenshot"),
  extract: tr("Read text"),
  ifExists: tr("If element exists"),
  repeat: tr("Repeat"),
  stop: tr("Stop"),
};

const KEYS = ["Enter", "Tab", "Escape", "Backspace", "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "PageDown", "PageUp", "Home", "End", "Space"];

export const newStep = (type: StepType): FlowStep => {
  switch (type) {
    case "goto":
      return { type, url: "https://" };
    case "waitFor":
      return { type, selector: "", timeoutMs: 15000 };
    case "click":
      return { type, selector: "" };
    case "type":
      return { type, selector: "", text: "", clear: true };
    case "press":
      return { type, key: "Enter" };
    case "scroll":
      return { type, pixels: 600 };
    case "wait":
      return { type, minMs: 1000, maxMs: 3000 };
    case "screenshot":
      return { type, name: "page" };
    case "extract":
      return { type, selector: "", saveAs: "value" };
    case "ifExists":
      return { type, selector: "", then: [], else: [] };
    case "repeat":
      return { type, times: 2, steps: [newStep("wait")] };
    case "stop":
      return { type, message: "" };
  }
};

const field = "h-8 rounded-md border border-input bg-card px-2 text-xs outline-none focus:border-foreground/40";
const mono = `${field} font-mono`;

function Fields({ step, onChange }: { step: FlowStep; onChange: (s: FlowStep) => void }) {
  const set = (patch: Partial<FlowStep>) => onChange({ ...step, ...patch } as FlowStep);
  const sel = (s: { selector: string }) => (
    <input className={cn(mono, "min-w-0 flex-1")} placeholder={tr("CSS selector, e.g. #login or button[type=submit]")} value={s.selector} onChange={(e) => set({ selector: e.target.value } as Partial<FlowStep>)} />
  );
  switch (step.type) {
    case "goto":
      return <input className={cn(mono, "min-w-0 flex-1")} value={step.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://… (can use {{variables}})" />;
    case "waitFor":
      return (
        <>
          {sel(step)}
          <input type="number" className={cn(field, "w-20")} min={1} max={120} value={Math.round(step.timeoutMs / 1000)} onChange={(e) => set({ timeoutMs: Number(e.target.value) * 1000 })} aria-label={tr("Seconds")} />
          <span className="text-xs text-muted-foreground">s</span>
        </>
      );
    case "click":
    case "ifExists":
      return sel(step);
    case "type":
      return (
        <>
          {sel(step)}
          <input className={cn(field, "min-w-0 flex-1")} value={step.text} onChange={(e) => set({ text: e.target.value })} placeholder={tr("Text — {{profile.name}}, {{email}}…")} />
          <label className="flex items-center gap-1 text-xs text-muted-foreground">
            <input type="checkbox" className="size-3.5 accent-primary" checked={step.clear} onChange={(e) => set({ clear: e.target.checked })} /> {tr("clear first")}
          </label>
        </>
      );
    case "press":
      return (
        <select className={field} value={step.key} onChange={(e) => set({ key: e.target.value })} aria-label={tr("Key")}>
          {KEYS.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      );
    case "scroll":
      return (
        <>
          <input type="number" className={cn(field, "w-24")} value={step.pixels} onChange={(e) => set({ pixels: Number(e.target.value) })} aria-label={tr("Pixels")} />
          <span className="text-xs text-muted-foreground">{tr("px (negative = up), or to")}</span>
          <input className={cn(mono, "min-w-0 flex-1")} placeholder={tr("selector (optional)")} value={step.selector ?? ""} onChange={(e) => set({ selector: e.target.value || undefined })} />
        </>
      );
    case "wait":
      return (
        <>
          <input type="number" className={cn(field, "w-20")} min={0} step={0.5} value={step.minMs / 1000} onChange={(e) => set({ minMs: Math.round(Number(e.target.value) * 1000) })} aria-label={tr("From seconds")} />
          <span className="text-xs text-muted-foreground">{tr("to")}</span>
          <input type="number" className={cn(field, "w-20")} min={0} step={0.5} value={step.maxMs / 1000} onChange={(e) => set({ maxMs: Math.round(Number(e.target.value) * 1000) })} aria-label={tr("To seconds")} />
          <span className="text-xs text-muted-foreground">{tr("seconds")}</span>
        </>
      );
    case "screenshot":
      return <input className={cn(field, "min-w-0 flex-1")} value={step.name} onChange={(e) => set({ name: e.target.value })} placeholder={tr("File name")} />;
    case "extract":
      return (
        <>
          {sel(step)}
          <span className="text-xs text-muted-foreground">{tr("save as")}</span>
          <input className={cn(mono, "w-28")} value={step.saveAs} onChange={(e) => set({ saveAs: e.target.value })} aria-label={tr("Variable name")} />
          <input className={cn(mono, "w-24")} value={step.attribute ?? ""} onChange={(e) => set({ attribute: e.target.value || undefined })} placeholder="attribute" />
        </>
      );
    case "repeat":
      return (
        <>
          <input type="number" className={cn(field, "w-20")} min={1} max={100} value={step.times} onChange={(e) => set({ times: Number(e.target.value) })} aria-label={tr("Times")} />
          <span className="text-xs text-muted-foreground">{tr("times ({{i}} is 1, 2, 3…)")}</span>
        </>
      );
    case "stop":
      return <input className={cn(field, "min-w-0 flex-1")} value={step.message} onChange={(e) => set({ message: e.target.value })} placeholder={tr("Message (optional)")} />;
  }
}

function AddStep({ onAdd }: { onAdd: (s: FlowStep) => void }) {
  return (
    <div className="flex items-center gap-1.5">
      <Plus size={13} className="text-subtle-foreground" />
      <select className={cn(field, "text-muted-foreground")} value="" onChange={(e) => e.target.value && onAdd(newStep(e.target.value as StepType))} aria-label={tr("Add a step")}>
        <option value="">{tr("Add a step…")}</option>
        {(Object.keys(STEP_LABEL) as StepType[]).map((t) => (
          <option key={t} value={t}>
            {STEP_LABEL[t]}
          </option>
        ))}
      </select>
    </div>
  );
}

/** The step list (nested lists for "If" and "Repeat") */
export default function StepsEditor({ steps, onChange, depth = 0 }: { steps: FlowStep[]; onChange: (s: FlowStep[]) => void; depth?: number }) {
  const update = (i: number, s: FlowStep) => onChange(steps.map((x, j) => (j === i ? s : x)));
  const move = (i: number, d: -1 | 1) => {
    const next = [...steps];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  return (
    <div className={cn("space-y-1.5", depth > 0 && "border-l-2 border-border pl-3")}>
      {steps.map((s, i) => (
        <div key={i} className="rounded-md border border-border bg-card p-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-5 text-right text-xs tabular-nums text-subtle-foreground">{i + 1}</span>
            <span className="w-32 shrink-0 text-xs font-medium text-foreground">{STEP_LABEL[s.type]}</span>
            <Fields step={s} onChange={(n) => update(i, n)} />
            <div className="ml-auto flex items-center">
              <button type="button" aria-label={tr("Move up")} disabled={i === 0} onClick={() => move(i, -1)} className="rounded p-1 text-muted-foreground hover:bg-accent disabled:opacity-30">
                <ArrowUp size={13} />
              </button>
              <button type="button" aria-label={tr("Move down")} disabled={i === steps.length - 1} onClick={() => move(i, 1)} className="rounded p-1 text-muted-foreground hover:bg-accent disabled:opacity-30">
                <ArrowDown size={13} />
              </button>
              <button type="button" aria-label={tr("Delete step")} onClick={() => onChange(steps.filter((_, j) => j !== i))} className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-destructive">
                <Trash2 size={13} />
              </button>
            </div>
          </div>
          {s.type === "ifExists" && (
            <div className="mt-2 space-y-2 pl-7">
              <p className="text-xs font-medium text-muted-foreground">{tr("Then")}</p>
              <StepsEditor steps={s.then} depth={depth + 1} onChange={(then) => update(i, { ...s, then })} />
              <p className="text-xs font-medium text-muted-foreground">{tr("Otherwise")}</p>
              <StepsEditor steps={s.else} depth={depth + 1} onChange={(els) => update(i, { ...s, else: els })} />
            </div>
          )}
          {s.type === "repeat" && (
            <div className="mt-2 pl-7">
              <StepsEditor steps={s.steps} depth={depth + 1} onChange={(inner) => update(i, { ...s, steps: inner })} />
            </div>
          )}
        </div>
      ))}
      {depth < 3 && <AddStep onAdd={(s) => onChange([...steps, s])} />}
    </div>
  );
}
