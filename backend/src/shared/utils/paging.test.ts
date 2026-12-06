import { describe, expect, it } from "vitest";
import { pageArgs, paged, pagingFrom } from "./paging.js";

describe("paging", () => {
  it("reads page and perPage, falling back on odd values", () => {
    expect(pagingFrom({})).toEqual({ page: 1, perPage: 20 });
    expect(pagingFrom({ page: "3", perPage: "50" })).toEqual({ page: 3, perPage: 50 });
    expect(pagingFrom({ page: "-1", perPage: "7" })).toEqual({ page: 1, perPage: 20 });
    expect(pagingFrom({ page: "abc", perPage: "1000" }, 50)).toEqual({ page: 1, perPage: 50 });
  });
  it("turns a page into skip/take and counts the pages", () => {
    expect(pageArgs({ page: 3, perPage: 20 })).toEqual({ skip: 40, take: 20 });
    expect(paged([1], 41, { page: 3, perPage: 20 })).toEqual({ items: [1], total: 41, page: 3, perPage: 20, pages: 3 });
    expect(paged([], 0, { page: 1, perPage: 20 }).pages).toBe(1);
  });
});
