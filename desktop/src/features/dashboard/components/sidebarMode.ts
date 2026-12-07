import { useSyncExternalStore } from "react";

/**
 * The sidebar is narrow (icons only) when the window is under 1280px, unless the person chose
 * otherwise with the button at its foot. Everything is CSS: the <aside> carries data-mode and is
 * `group/side`; these classes hide or reshape parts in the narrow state.
 */
export type SidebarMode = "auto" | "wide" | "narrow";

/** hidden while the sidebar is narrow */
export const hideNarrow = "group-data-[mode=narrow]/side:hidden max-xl:group-data-[mode=auto]/side:hidden";
/** shown only while the sidebar is narrow */
export const onlyNarrow = "hidden group-data-[mode=narrow]/side:flex max-xl:group-data-[mode=auto]/side:flex";
/** centre the icon while the sidebar is narrow */
export const centerNarrow =
  "group-data-[mode=narrow]/side:justify-center group-data-[mode=narrow]/side:px-0 max-xl:group-data-[mode=auto]/side:justify-center max-xl:group-data-[mode=auto]/side:px-0";

const KEY = "dicelogin.sidebar";
const listeners = new Set<() => void>();

const read = (): SidebarMode => {
  try {
    const v = localStorage.getItem(KEY);
    return v === "wide" || v === "narrow" ? v : "auto";
  } catch {
    return "auto";
  }
};

export const setSidebarMode = (mode: SidebarMode) => {
  try {
    localStorage.setItem(KEY, mode);
  } catch {
    /* storage unavailable */
  }
  listeners.forEach((l) => l());
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useSidebarMode = () => useSyncExternalStore(subscribe, read, () => "auto" as SidebarMode);
