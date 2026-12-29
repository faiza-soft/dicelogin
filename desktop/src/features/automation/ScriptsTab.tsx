"use client";

import Pagination from "@/components/common/Pagination";
import { useClientPage } from "@/lib/useClientPage";

import { useCallback, useEffect, useState } from "react";
import { FileCode2, FolderOpen, Loader2, RefreshCw } from "lucide-react";
import EmptyState from "@/components/common/EmptyState";
import { btn } from "@/components/common/buttons";
import { tr } from "@/i18n/t";

type Script = { name: string; size: number; modifiedAt: string };

/** Scripts live only in a folder on this computer — nothing is uploaded */
export default function ScriptsTab() {
  const tasks = typeof window !== "undefined" ? window.dicelogin?.tasks : undefined;
  const [data, setData] = useState<{ dir: string; scripts: Script[] } | null>(null);
  const { pageItems, pager } = useClientPage(data?.scripts ?? [], "scripts");

  const load = useCallback(async () => {
    const r = await window.dicelogin?.tasks?.listScripts();
    if (r?.ok) setData(r.data);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  if (!tasks) return <p className="text-sm text-muted-foreground">{tr("Scripts run in the DiceLogin desktop app.")}</p>;
  if (!data) return <Loader2 size={18} className="mx-auto my-10 animate-spin text-muted-foreground" />;

  return (
    <div className="space-y-3">
      <div className="space-y-1 text-sm text-muted-foreground">
        <p>
          {tr("Your own Node.js scripts (Puppeteer, Playwright…) in a folder on this computer. They're never uploaded, so a script runs only on a computer where you put it.")}
        </p>
        <p>
          {tr("A script gets the open profile in")} <code className="font-mono text-xs">{tr("DICELOGIN_WS_ENDPOINT")}</code> {tr("and its details in")} <code className="font-mono text-xs">{tr("DICELOGIN_PROFILE")}</code>{tr(". It can read and write only this folder, can't start other programs, and stops at its time limit (10 minutes unless the run says otherwise). Print")}{" "}
          <code className="font-mono text-xs">{tr("DICELOGIN_RESULT {...}")}</code> {tr("to report a result.")}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button className={btn.secondary} onClick={() => void tasks.openScriptsFolder()}>
          <FolderOpen size={14} /> {tr("Open the scripts folder")}
        </button>
        <button className={btn.ghost} onClick={() => void load()}>
          <RefreshCw size={14} /> {tr("Refresh")}
        </button>
        <code className="truncate font-mono text-xs text-subtle-foreground">{data.dir}</code>
      </div>
      {!data.scripts.length ? (
        <EmptyState icon={FileCode2} title={tr("No scripts")} description={tr("Put .js files in the scripts folder. example.js shows how.")} />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <ul className="divide-y divide-border">
          {pageItems.map((s) => (
            <li key={s.name} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <FileCode2 size={15} className="text-muted-foreground" />
              <span className="flex-1 font-mono text-xs text-foreground">{s.name}</span>
              <span className="text-xs text-muted-foreground">
                {tr("{value} KB · {value2}", { value: (s.size / 1024).toFixed(1), value2: new Date(s.modifiedAt).toLocaleString() })}
              </span>
            </li>
          ))}
          </ul>
          <Pagination {...pager} />
        </div>
      )}
    </div>
  );
}
