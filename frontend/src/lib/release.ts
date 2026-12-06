import "server-only";
import { APP_VERSION, DOWNLOAD_URL } from "@/content/site";
import { API_URL } from "./api";
import { SITE_DATA_TAG } from "./siteData";

export type LatestRelease = { version: string; downloadUrl: string; notes: string; publishedAt: string | null };

/** Latest desktop release from the backend (staff add releases in Admin → Releases); env values if none */
export async function getLatestRelease(): Promise<LatestRelease> {
  const fallback = { version: APP_VERSION, downloadUrl: DOWNLOAD_URL, notes: "", publishedAt: null };
  try {
    const res = await fetch(`${API_URL.replace(/\/$/, "")}/public/status?audience=web`, { next: { revalidate: 300, tags: [SITE_DATA_TAG] } });
    if (!res.ok) return fallback;
    const { latest } = (await res.json()) as { latest: LatestRelease | null };
    return latest ? { ...latest, downloadUrl: latest.downloadUrl || DOWNLOAD_URL } : fallback;
  } catch {
    return fallback;
  }
}
