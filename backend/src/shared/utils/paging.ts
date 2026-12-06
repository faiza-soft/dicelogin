// Page-numbered lists: ?page=2&perPage=50 → { items, total, page, perPage, pages }.
// The website and the desktop app show "21–40 of 1,240", a per-page choice and page numbers.

export const PER_PAGE = [10, 20, 50, 100] as const;
export const DEFAULT_PER_PAGE = 20;

export type Paging = { page: number; perPage: number };

/** Reads ?page and ?perPage; anything odd falls back to page 1 and the default size */
export const pagingFrom = (query: Record<string, unknown>, fallback: number = DEFAULT_PER_PAGE): Paging => {
  const perPage = Number(query.perPage);
  const page = Math.floor(Number(query.page));
  return {
    perPage: (PER_PAGE as readonly number[]).includes(perPage) ? perPage : fallback,
    page: Number.isFinite(page) && page >= 1 && page <= 100_000 ? page : 1,
  };
};

/** skip / take for Prisma */
export const pageArgs = (p: Paging) => ({ skip: (p.page - 1) * p.perPage, take: p.perPage });

export const paged = <T>(items: T[], total: number, p: Paging) => ({
  items,
  total,
  page: p.page,
  perPage: p.perPage,
  pages: Math.max(1, Math.ceil(total / p.perPage)),
});
export type Paged<T> = ReturnType<typeof paged<T>>;
