import type { Metadata } from "next";
import DownloadPage from "@/features/site/pages/DownloadPage";
import { pageMetadata } from "@/i18n/config";
import { DOWNLOAD_PAGE } from "@/i18n/pages/download";

export const revalidate = 300;

export const metadata: Metadata = pageMetadata("en", "/download", DOWNLOAD_PAGE.en.title, DOWNLOAD_PAGE.en.description);

export default function Download() {
  return <DownloadPage lang="en" />;
}
