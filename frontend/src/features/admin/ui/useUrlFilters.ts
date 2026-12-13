"use client";

import { useState } from "react";

/**
 * A list's filters kept in the address (?status=open&q=…), so a link or Back shows the same list.
 * Values equal to their default stay out of the address. Admin pages only render in the browser (after
 * sign-in), so the address can be read straight away. Changing a filter replaces the history entry (no new
 * Back step) and drops ?page, so the list starts from page 1.
 */
export function useUrlFilters<T extends Record<string, string>>(defaults: T): [T, (patch: Partial<T>) => void] {
  const [values, setValues] = useState<T>(() => {
    if (typeof window === "undefined") return defaults;
    const params = new URLSearchParams(window.location.search);
    const read = { ...defaults };
    for (const k of Object.keys(defaults) as (keyof T & string)[]) {
      const v = params.get(k);
      if (v !== null) read[k] = v as T[typeof k];
    }
    return read;
  });

  const update = (patch: Partial<T>) => {
    const next = { ...values, ...patch };
    setValues(next);
    const url = new URL(window.location.href);
    for (const k of Object.keys(defaults)) {
      const v = next[k];
      if (v === defaults[k] || v === undefined) url.searchParams.delete(k);
      else url.searchParams.set(k, v);
    }
    url.searchParams.delete("page");
    window.history.replaceState(window.history.state, "", url);
  };

  return [values, update];
}
