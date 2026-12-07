// Interface size steps and keys — plain logic (no Electron), so unit tests can load it.
export const ZOOM_STEPS = [0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2] as const;

export const nearestZoom = (z: number) => ZOOM_STEPS.reduce((best, s) => (Math.abs(s - z) < Math.abs(best - z) ? s : best), 1 as number);

/** The next step up or down from `z` (stays at the ends) */
export const stepZoom = (z: number, dir: 1 | -1) => {
  const i = ZOOM_STEPS.indexOf(nearestZoom(z) as (typeof ZOOM_STEPS)[number]);
  return ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, Math.max(0, i + dir))];
};

type KeyInput = { type: string; control: boolean; meta: boolean; alt: boolean; key: string };

/** Which zoom key was pressed, if any: 1 bigger, -1 smaller, 0 back to 100% */
export const zoomKey = (input: KeyInput): 1 | -1 | 0 | null => {
  if (input.type !== "keyDown" || !(input.control || input.meta) || input.alt) return null;
  if (input.key === "=" || input.key === "+") return 1;
  if (input.key === "-" || input.key === "_") return -1;
  if (input.key === "0") return 0;
  return null;
};
