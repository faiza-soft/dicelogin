"use client";

import { useCallback, useEffect, useState } from "react";
import { api, errorMessage } from "./api";

/** GET a path and keep the result; `reload()` fetches again. `key` changes (e.g. team) refetch. */
export function useApiData<T>(path: string | null, key?: unknown) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!!path);

  const reload = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    try {
      setData(await api<T>(path));
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount / when the path or team changes
    void reload();
  }, [reload, key]);

  return { data, error, loading, reload, setData };
}
