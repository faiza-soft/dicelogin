import { CONTENT_KINDS, readFiles } from "@/lib/content";

// The built-in Markdown files (frontend/content), for Admin → Content: it lists them next to the
// pages written there, and "Edit" starts a copy from the file. The same text is public on the site.
export const dynamic = "force-static";

export function GET() {
  return Response.json(Object.fromEntries(CONTENT_KINDS.map((k) => [k, readFiles(k)])));
}
