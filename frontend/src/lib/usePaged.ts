"use client";

import { useCallback, useEffect, useState } from "react";
import { api, errorMessage } from "@/lib/api";
import { PER_PAGE_OPTIONS, type PaginationProps } from "@/components/common/Pagination";

type PagedResponse<T> = { items: T[]; total: number; page: number; perPage: number; pages: number };

const perPageKey = (path: string) => `dicelogin-per-page:${path}`;
const readPerPage = (path: string, fallback: number) => {
  if (typeof window === "undefined") return fallback;
  const n = Number(localStorage.getItem(perPageKey(path)));
  return (PER_PAGE_OPTIONS as readonly number[]).includes(n) ? n : fallback;
};
// the page number lives in the address (?page=3), so Back returns to the same page
const readPage = () => {
  if (typeof window === "undefined") return 1;
  const n = Math.floor(Number(new URLSearchParams(window.location.search).get("page")));
  return n >= 1 ? n : 1;
};
const writePage = (page: number) => {
  const url = new URL(window.location.href);
  if (page > 1) url.searchParams.set("page", String(page));
  else url.searchParams.delete("page");
  window.history.replaceState(window.history.state, "", url);
};

/**
 * A page-numbered list from the API (?page & ?perPage → { items, total, pages }).
 * Changing the filters goes back to page 1; the per-page choice is remembered per list.
 */
export function usePaged<T>(
  /** null = don't load (e.g. no access) */
  path: string | null,
  query: Record<string, string | undefined>,
  {
    defaultPerPage = 20,
    inUrl = true,
    workspace = false,
    reloadKey = "",
  }: {
    defaultPerPage?: number;
    /** keep the page in ?page= (one list per screen) */
    inUrl?: boolean;
    /** send the chosen team (lists of a workspace) */
    workspace?: boolean;
    /** load again when this changes (e.g. another team was chosen) */
    reloadKey?: string;
  } = {},
) {
  const key = JSON.stringify(query);
  const [page, setPageState] = useState(() => (inUrl ? readPage() : 1));
  const [perPage, setPerPageState] = useState(() => readPerPage(path ?? "", defaultPerPage));
  const resetKey = `${key}|${reloadKey}`;
  // null until the list can load (access and team known), so that first load keeps ?page=
  const [lastKey, setLastKey] = useState<string | null>(path ? resetKey : null);
  const [data, setData] = useState<PagedResponse<T> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // new filters → first page
  if (path && lastKey === null) setLastKey(resetKey);
  else if (path && resetKey !== lastKey) {
    setLastKey(resetKey);
    setPageState(1);
  }

  const load = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    try {
      const res = await api<PagedResponse<T>>(path, {
        query: { ...(JSON.parse(key) as Record<string, string>), page: String(page), perPage: String(perPage) },
        noWorkspace: !workspace,
      });
      // past the end (e.g. the last item on the last page was removed): go to the last page
      if (res.items.length === 0 && res.total > 0 && page > res.pages) {
        setPageState(res.pages);
        return;
      }
      setData(res);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reloadKey only triggers a reload
  }, [path, key, page, perPage, workspace, reloadKey]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load when the page, size or filters change
    void load();
  }, [load]);

  useEffect(() => {
    if (inUrl) writePage(page);
  }, [inUrl, page]);

  const setPage = (p: number) => {
    setPageState(p);
    if (inUrl) window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const setPerPage = (n: number) => {
    localStorage.setItem(perPageKey(path ?? ""), String(n));
    setPerPageState(n);
    setPageState(1);
  };

  const pager: PaginationProps = {
    page: data?.page ?? page,
    pages: data?.pages ?? 1,
    total: data?.total ?? 0,
    perPage,
    onPage: setPage,
    onPerPage: setPerPage,
    busy: loading && !!data,
  };

  return { items: data?.items ?? [], total: data?.total ?? 0, loading: loading && !data, error, reload: load, pager };
}
