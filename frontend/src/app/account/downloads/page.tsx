import Link from "next/link";
import PageHeader from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { getLatestRelease } from "@/lib/release";
import DownloadChooser from "@/features/site/DownloadChooser";
import { chooserWords } from "@/i18n/pages/download";

export default async function DownloadsPage() {
  const latest = await getLatestRelease();
  return (
    <div className="space-y-6">
      <PageHeader title="Downloads" description="Get the DiceLogin app for your computer." />
      <Panel>
        <DownloadChooser downloads={latest.downloads} version={latest.version} variant="list" t={chooserWords("en")} />
        <p className="mt-4 border-t border-border pt-4 text-xs text-muted-foreground">On Windows and Linux the app updates itself. On a Mac, download the new version here when the app says one is out.</p>
      </Panel>
      <p className="text-sm text-muted-foreground">
        New to DiceLogin? Read{" "}
        <Link href="/docs/getting-started" className="font-medium text-primary hover:underline">
          Getting started
        </Link>{" "}
        or see the{" "}
        <Link href="/changelog" className="font-medium text-primary hover:underline">
          changelog
        </Link>
        .
      </p>
    </div>
  );
}
