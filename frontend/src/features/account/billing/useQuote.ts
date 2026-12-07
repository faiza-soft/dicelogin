"use client";

import { useEffect, useState } from "react";
import { api, errorMessage } from "@/lib/api";
import type { Quote } from "./types";

/**
 * What the server says a choice costs (it adds the time left in the current period when that applies).
 * Asks again a moment after the choice stops changing; `body` null = nothing to ask.
 */
export function useQuote(body: Record<string, unknown> | null) {
  const key = body ? JSON.stringify(body) : "";
  const [state, setState] = useState<{ key: string; quote: Quote | null; error: string | null }>({ key: "", quote: null, error: null });

  useEffect(() => {
    if (!key) return;
    let live = true;
    const t = setTimeout(() => {
      api<Quote>("/billing/quote", { method: "POST", body: JSON.parse(key), noWorkspace: true })
        .then((quote) => live && setState({ key, quote, error: null }))
        .catch((err) => live && setState({ key, quote: null, error: errorMessage(err) }));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [key]);

  const current = state.key === key && !!key;
  return { quote: current ? state.quote : null, error: current ? state.error : null, loading: !!key && !current };
}
