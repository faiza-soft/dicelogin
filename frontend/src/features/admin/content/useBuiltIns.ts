"use client";

import { useEffect, useState } from "react";
import type { BuiltIns } from "./types";

/** The built-in Markdown files shipped with the website */
export function useBuiltIns() {
  const [data, setData] = useState<BuiltIns | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/builtin-content")
      .then((r) => (r.ok ? (r.json() as Promise<BuiltIns>) : null))
      .then((d) => live && setData(d ?? { blog: [], docs: [], changelog: [], legal: [] }))
      .catch(() => live && setData({ blog: [], docs: [], changelog: [], legal: [] }));
    return () => {
      live = false;
    };
  }, []);
  return data;
}
