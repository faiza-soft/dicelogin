import { revalidateTag } from "next/cache";
import { SITE_DATA_TAG } from "@/lib/siteData";

// The admin area calls this after saving content, settings, plans or releases: the website's cached
// copy of that data expires now instead of within a minute. It only makes the next page view fetch
// the public data again, so it needs no sign-in — but at most once a second.
let last = 0;

export function POST() {
  const now = Date.now();
  if (now - last < 1000) return Response.json({ ok: true, skipped: true });
  last = now;
  revalidateTag(SITE_DATA_TAG, { expire: 0 });
  return Response.json({ ok: true });
}
