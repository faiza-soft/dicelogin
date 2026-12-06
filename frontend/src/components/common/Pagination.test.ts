import { describe, expect, it } from "vitest";
import { pageList } from "./Pagination";

describe("pageList", () => {
  it("shows every page when there are few", () => {
    expect(pageList(1, 1)).toEqual([1]);
    expect(pageList(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
  it("keeps the first, the last and the pages around the current one", () => {
    expect(pageList(1, 20)).toEqual([1, 2, "…", 20]);
    expect(pageList(6, 20)).toEqual([1, "…", 5, 6, 7, "…", 20]);
    expect(pageList(20, 20)).toEqual([1, "…", 19, 20]);
    expect(pageList(3, 20)).toEqual([1, 2, 3, 4, "…", 20]);
  });
});
