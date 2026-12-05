"use client";

import { useEffect } from "react";

const STORE = "dl-code-lang";

/** Shows the tab with `key` in every code group that has one; the others keep their tab */
function choose(key: string) {
  document.querySelectorAll<HTMLElement>("[data-code-group]").forEach((group) => {
    const tabs = group.querySelectorAll<HTMLElement>('[role="tab"]');
    if (![...tabs].some((t) => t.dataset.key === key)) return;
    tabs.forEach((t) => {
      const on = t.dataset.key === key;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
    });
    group.querySelectorAll<HTMLElement>('[role="tabpanel"]').forEach((p) => {
      p.hidden = p.dataset.key !== key;
    });
  });
}

/**
 * Makes the code blocks in rendered Markdown work: the language tabs (one choice switches every block on
 * the page and is remembered for the next page) and the copy buttons. The blocks themselves are plain HTML
 * from lib/markdown, so this only listens for clicks and keys.
 */
export default function CodeBlocks() {
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORE);
      if (saved) choose(saved);
    } catch {}

    const onClick = async (e: MouseEvent) => {
      const target = e.target as HTMLElement;

      const tab = target.closest<HTMLElement>('[data-code-group] [role="tab"]');
      if (tab?.dataset.key) {
        // keep the clicked block where it is on the screen when other blocks above it change height
        const top = tab.getBoundingClientRect().top;
        choose(tab.dataset.key);
        window.scrollBy(0, tab.getBoundingClientRect().top - top);
        try {
          localStorage.setItem(STORE, tab.dataset.key);
        } catch {}
        return;
      }

      const copy = target.closest<HTMLButtonElement>("[data-copy]");
      if (copy) {
        const block = copy.closest(".code-block");
        const pre = block?.querySelector<HTMLElement>(".code-panel:not([hidden]) pre, :scope > pre");
        if (!pre) return;
        try {
          await navigator.clipboard.writeText(pre.innerText.replace(/\n$/, ""));
          copy.classList.add("copied");
          copy.setAttribute("aria-label", "Copied");
          setTimeout(() => {
            copy.classList.remove("copied");
            copy.setAttribute("aria-label", "Copy code");
          }, 1500);
        } catch {}
      }
    };

    // arrow keys move between tabs (WAI-ARIA tabs pattern)
    const onKey = (e: KeyboardEvent) => {
      const tab = (e.target as HTMLElement).closest<HTMLElement>('[data-code-group] [role="tab"]');
      if (!tab || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
      const tabs = [...tab.parentElement!.querySelectorAll<HTMLElement>('[role="tab"]')];
      const i = tabs.indexOf(tab);
      const next =
        e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
      e.preventDefault();
      tabs[next].focus();
      tabs[next].click();
    };

    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return null;
}
