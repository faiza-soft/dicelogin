"use client";

import { useEffect, useSyncExternalStore } from "react";
import { LANG_TAGS, getLang } from "./lang";

const noop = () => () => {};

/**
 * The pages are built in English ahead of time; in another language the text differs, so the
 * app shows only once it runs in the window (no mismatch while React takes over the page).
 */
export default function LangGate({ children }: { children: React.ReactNode }) {
  const ready = useSyncExternalStore(noop, () => true, () => false);
  useEffect(() => {
    document.documentElement.lang = LANG_TAGS[getLang()];
    void window.dicelogin?.app?.setLang?.(getLang());
  }, []);
  return ready ? <>{children}</> : null;
}
