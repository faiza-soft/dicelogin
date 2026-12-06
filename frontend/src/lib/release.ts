import "server-only";
import { APP_VERSION, DOWNLOAD_URL } from "@/content/site";
import { API_URL } from "./api";
import { SITE_DATA_TAG } from "./siteData";
import type { Downloads } from "./platforms";

export type LatestRelease = { version: string; downloadUrl: string; downloads: Downloads; notes: string; publishedAt: string | null };

/** Latest desktop release from the backend (the release workflow or Admin → Releases adds them); env values if none */
export async function getLatestRelease(): Promise<LatestRelease> {
  const windowsOnly = (url: string): Downloads => (url ? { windows: url } : {});
  const fallback = { version: APP_VERSION, downloadUrl: DOWNLOAD_URL, downloads: windowsOnly(DOWNLOAD_URL), notes: "", publishedAt: null };
  try {
    const res = await fetch(`${API_URL.replace(/\/$/, "")}/public/status?audience=web`, { next: { revalidate: 300, tags: [SITE_DATA_TAG] } });
    if (!res.ok) return fallback;
    const { latest } = (await res.json()) as { latest: (Omit<LatestRelease, "downloads"> & { downloads?: Downloads }) | null };
    if (!latest) return fallback;
    const windows = latest.downloads?.windows || latest.downloadUrl || DOWNLOAD_URL;
    return { ...latest, downloadUrl: windows, downloads: { ...latest.downloads, ...windowsOnly(windows) } };
  } catch {
    return fallback;
  }
}
