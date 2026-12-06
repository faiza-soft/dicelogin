"use client";

import { useState } from "react";
import { PER_PAGE_OPTIONS, type PaginationProps } from "@/components/common/Pagination";

/**
 * Pages over a list that's already loaded (short lists the API sends whole).
 * The per-page choice is remembered under `name`.
 */
export function useClientPage<T>(items: T[], name: string, defaultPerPage = 20) {
  const storeKey = `dicelogin-per-page:${name}`;
  const [page, setPage] = useState(1);
  const [perPage, setPerPageState] = useState(() => {
    if (typeof window === "undefined") return defaultPerPage;
    const n = Number(localStorage.getItem(storeKey));
    return (PER_PAGE_OPTIONS as readonly number[]).includes(n) ? n : defaultPerPage;
  });
  const pages = Math.max(1, Math.ceil(items.length / perPage));
  const current = Math.min(page, pages);

  const pager: PaginationProps = {
    page: current,
    pages,
    total: items.length,
    perPage,
    onPage: setPage,
    onPerPage: (n) => {
      localStorage.setItem(storeKey, String(n));
      setPerPageState(n);
      setPage(1);
    },
  };
  return { pageItems: items.slice((current - 1) * perPage, current * perPage), pager, setPage };
}
