import { z } from "zod";

// Flow steps — what the no-code builder makes and the desktop app runs with DevTools.
// Text fields may use {{variables}}: {{profile.name}}, {{profile.id}} and the run's own variables.
// Deliberately small: no CAPTCHA solving, no "account farming" templates; only sites the user types in.

const selector = z.string().trim().min(1, "Enter a CSS selector").max(500);
const text = z.string().max(5000);
const ms = (max: number) => z.number().int().min(0).max(max);

type Step =
  | { type: "goto"; url: string }
  | { type: "waitFor"; selector: string; timeoutMs: number }
  | { type: "click"; selector: string }
  | { type: "type"; selector: string; text: string; clear: boolean }
  | { type: "press"; key: string }
  | { type: "scroll"; selector?: string; pixels: number }
  | { type: "wait"; minMs: number; maxMs: number }
  | { type: "screenshot"; name: string }
  | { type: "extract"; selector: string; saveAs: string; attribute?: string }
  | { type: "ifExists"; selector: string; then: Step[]; else: Step[] }
  | { type: "repeat"; times: number; steps: Step[] }
  | { type: "stop"; message: string };

const KEYS = ["Enter", "Tab", "Escape", "Backspace", "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "PageDown", "PageUp", "Home", "End", "Space"] as const;

export const stepSchema: z.ZodType<Step> = z.lazy(() =>
  z.discriminatedUnion("type", [
    z.object({
      type: z.literal("goto"),
      url: z
        .string()
        .trim()
        .max(2000)
        .refine((u) => /^https?:\/\//i.test(u) || u.startsWith("{{"), "Use an address starting with https://"),
    }),
    z.object({ type: z.literal("waitFor"), selector, timeoutMs: ms(120_000).default(15_000) }),
    z.object({ type: z.literal("click"), selector }),
    z.object({ type: z.literal("type"), selector, text, clear: z.boolean().default(false) }),
    z.object({ type: z.literal("press"), key: z.enum(KEYS) }),
    z.object({ type: z.literal("scroll"), selector: selector.optional(), pixels: z.number().int().min(-20_000).max(20_000).default(600) }),
    z
      .object({ type: z.literal("wait"), minMs: ms(600_000).default(1000), maxMs: ms(600_000).default(3000) })
      .refine((s) => s.maxMs >= s.minMs, "The longest wait must be at least the shortest"),
    z.object({ type: z.literal("screenshot"), name: z.string().trim().min(1).max(80).regex(/^[\w .-]+$/, "Letters, numbers, spaces, . - _") }),
    z.object({
      type: z.literal("extract"),
      selector,
      saveAs: z.string().trim().min(1).max(40).regex(/^[a-zA-Z_][\w]*$/, "A name like price or order_id"),
      attribute: z.string().trim().max(60).optional(),
    }),
    z.object({ type: z.literal("ifExists"), selector, then: z.array(stepSchema).max(100).default([]), else: z.array(stepSchema).max(100).default([]) }),
    z.object({ type: z.literal("repeat"), times: z.number().int().min(1).max(100), steps: z.array(stepSchema).min(1).max(100) }),
    z.object({ type: z.literal("stop"), message: z.string().max(300).default("") }),
  ]) as unknown as z.ZodType<Step>,
);

export const flowStepsSchema = z.array(stepSchema).min(1, "Add at least one step").max(300);

/** All steps, nested ones included — to cap the total size */
export const countSteps = (steps: Step[]): number =>
  steps.reduce(
    (n, s) => n + 1 + (s.type === "ifExists" ? countSteps(s.then) + countSteps(s.else) : s.type === "repeat" ? countSteps(s.steps) : 0),
    0,
  );

export type FlowStep = Step;
