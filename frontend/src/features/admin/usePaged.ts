"use client";

import { useCallback, useEffect, useState } from "react";
import { api, errorMessage } from "@/lib/api";

/** Cursor-paged list ({ items, nextCursor }) that reloads when the query changes */
export function usePaged<T>(path: string, query: Record<string, string | undefined>) {
  const [items, setItems] = useState<T[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify(query);

  const load = useCallback(
    async (after?: string) => {
      if (after) setMore(true);
      else setLoading(true);
      try {
        const res = await api<{ items: T[]; nextCursor: string | null }>(path, {
          query: { ...(JSON.parse(key) as Record<string, string>), cursor: after },
          noWorkspace: true,
        });
        setItems((prev) => (after ? [...prev, ...res.items] : res.items));
        setCursor(res.nextCursor);
        setError(null);
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        setLoading(false);
        setMore(false);
      }
    },
    [path, key],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reload when the filters change
    void load();
  }, [load]);

  return { items, loading, more, error, hasMore: !!cursor, loadMore: () => cursor && load(cursor), reload: () => load() };
}
