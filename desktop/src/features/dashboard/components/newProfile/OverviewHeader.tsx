"use client";

import { RefreshCw } from "lucide-react";
import { useProfileStore } from "@/store/createNewProfileStore";
import { tr } from "@/i18n/t";

const OverviewHeader = () => {
  const regenerateUserAgent = useProfileStore((s) => s.regenerateUserAgent);

  return (
    <div className="flex items-center justify-between border-b border-border pb-3">
      <h3 className="text-sm font-semibold text-foreground">{tr("Summary")}</h3>
      <button
        type="button"
        onClick={regenerateUserAgent}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
        title={tr("Generate a new user-agent for the selected browser and system")}
      >
        <RefreshCw size={13} />
        {tr("New user-agent")}
      </button>
    </div>
  );
};

export default OverviewHeader;
