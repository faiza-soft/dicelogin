"use client";

import Link from "next/link";
import { Lock } from "lucide-react";

/** Shown instead of a page the current role can't open */
export default function NoAccess({ text = "Your role in this team can't open this page." }: { text?: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-border bg-card px-6 py-16 text-center">
      <span className="flex size-11 items-center justify-center rounded-xl bg-muted text-muted-foreground">
        <Lock size={20} />
      </span>
      <h2 className="mt-4 text-base font-semibold text-foreground">No access</h2>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{text}</p>
      <Link href="/account" className="btn-secondary mt-5">
        Back to overview
      </Link>
    </div>
  );
}
