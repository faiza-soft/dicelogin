import { describe, expect, it } from "vitest";
import { applyOrder } from "./contentOrder";

const posts = [
  { slug: "a", date: "2026-01-01" },
  { slug: "b", date: "2026-03-01" },
  { slug: "c", date: "2026-02-01" },
];
const slugs = (list: { slug: string }[]) => list.map((p) => p.slug);

describe("applyOrder", () => {
  it("no saved order = newest first", () => {
    expect(slugs(applyOrder(posts, []))).toEqual(["b", "c", "a"]);
  });
  it("keeps the saved order", () => {
    expect(slugs(applyOrder(posts, ["a", "c", "b"]))).toEqual(["a", "c", "b"]);
  });
  it("puts posts added since then on top and skips removed ones", () => {
    expect(slugs(applyOrder(posts, ["gone", "c", "a"]))).toEqual(["b", "c", "a"]);
  });
});
