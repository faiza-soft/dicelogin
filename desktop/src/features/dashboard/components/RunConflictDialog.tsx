"use client";

import { MonitorSmartphone } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import { useRunStore } from "@/store/runStore";
import { tr } from "@/i18n/t";

const since = (iso: string) => {
  if (!iso) return "";
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 1) return ` ${tr("just now")}`;
  if (min < 60) return ` ${tr("{n} min ago", { n: min })}`;
  const h = Math.round(min / 60);
  return h < 24 ? ` ${tr("{n} h ago", { n: h })}` : ` ${tr("on {date}", { date: new Date(iso).toLocaleDateString() })}`;
};

/** Profile অন্য PC-তে খোলা — জানানো, চাইলে এখানেও খোলা (সেই PC-র lock কেড়ে নেওয়া) */
export default function RunConflictDialog() {
  const conflict = useRunStore((s) => s.conflict);
  const clear = useRunStore((s) => s.clearConflict);
  const open = useRunStore((s) => s.open);

  return (
    <Dialog open={conflict !== null} onOpenChange={(o) => !o && clear()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <span className="mb-1 flex size-10 items-center justify-center rounded-lg bg-warning/15 text-warning">
            <MonitorSmartphone size={20} />
          </span>
          <DialogTitle>{tr("Open on another computer")}</DialogTitle>
          <DialogDescription>
            {tr("This profile was opened")}
            {conflict?.userEmail ? (
              <>
                {" "}
                {tr("by")} <span className="font-medium text-foreground">{conflict.userEmail}</span>
              </>
            ) : null}{" "}
            {tr("on")} <span className="font-medium text-foreground">{conflict?.deviceName}</span>
            {tr("{since}. Using it in two places at once can make sites see two locations for the same account.", { since: since(conflict?.startedAt ?? "") })}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <button type="button" className={btn.ghost} onClick={clear}>
            {tr("Cancel")}
          </button>
          <button
            type="button"
            className={btn.secondary}
            onClick={() => {
              const id = conflict?.id;
              clear();
              if (id) void open(id, { force: true });
            }}
          >
            {tr("Open here anyway")}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
