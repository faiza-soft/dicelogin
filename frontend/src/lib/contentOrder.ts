// Blog order set in Admin → Content → Reorder: posts in the saved list keep that order; posts not
// in it (new since the last reorder) come first, newest first. No saved list = newest first.

type Dated = { slug: string; date?: string };

const newestFirst = (a: Dated, b: Dated) => (b.date ?? "").localeCompare(a.date ?? "");

export function applyOrder<T extends Dated>(items: T[], order: string[]): T[] {
  const place = new Map(order.map((slug, i) => [slug, i]));
  const fresh = items.filter((e) => !place.has(e.slug)).sort(newestFirst);
  const placed = items.filter((e) => place.has(e.slug)).sort((a, b) => place.get(a.slug)! - place.get(b.slug)!);
  return [...fresh, ...placed];
}
