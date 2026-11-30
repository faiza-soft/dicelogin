import Link from "next/link";
import { Download, Monitor } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import { Panel } from "@/components/common/Panel";
import { getLatestRelease } from "@/lib/release";

export default async function DownloadsPage() {
  const latest = await getLatestRelease();
  return (
    <div className="space-y-6">
      <PageHeader title="Downloads" description="Get the DiceLogin app for your computer." />
      <Panel>
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex size-11 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <Monitor size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-foreground">DiceLogin for Windows</p>
            <p className="text-sm text-muted-foreground">Version {latest.version} · Windows 10 / 11, 64-bit · updates itself</p>
          </div>
          {latest.downloadUrl ? (
            <a href={latest.downloadUrl} className="btn-primary">
              <Download size={15} /> Download
            </a>
          ) : (
            <span className="text-sm text-muted-foreground">Download available soon</span>
          )}
        </div>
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
