"use client";

import { useEffect, useState } from "react";
import { AxiosError } from "axios";
import Link from "next/link";
import toast from "react-hot-toast";
import { Loader2, Play } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import { inputClass } from "@/features/dashboard/components/newProfile/fields";
import { listFlows, startRun, type Flow, type RunKind, type RunParams } from "@/services/automation.service";
import CookieRobotFields from "./CookieRobotFields";
import { readLastRobot, robotParams, robotReady, saveLastRobot } from "./cookieSites";
import { readWorkerSettings } from "@/lib/taskWorker";
import { tr, trn } from "@/i18n/t";

/** "key=value" lines → { key: value } */
const parseVars = (text: string) =>
  Object.fromEntries(
    text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.includes("="))
      .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()])
      .filter(([k]) => /^[a-zA-Z_]\w*$/.test(k)),
  );

/** Profiles → Run: a flow, a script, Cookie Robot, or open/close, on the selected profiles */
export default function RunDialog({ profileIds, initialKind = "flow", onClose }: { profileIds: string[]; initialKind?: RunKind; onClose: () => void }) {
  const [kind, setKind] = useState<RunKind>(initialKind);
  const [robot, setRobot] = useState(readLastRobot);
  const [flows, setFlows] = useState<Flow[]>([]);
  const [scripts, setScripts] = useState<string[]>([]);
  const [flowId, setFlowId] = useState("");
  const [scriptName, setScriptName] = useState("");
  const [closeAfter, setCloseAfter] = useState("");
  const [headless, setHeadless] = useState(false);
  const [closeWhenDone, setCloseWhenDone] = useState(true);
  const [vars, setVars] = useState("");
  const [where, setWhere] = useState<"here" | "any">("here");
  const [busy, setBusy] = useState(false);
  const workerOn = typeof window !== "undefined" && readWorkerSettings().enabled;

  useEffect(() => {
    void listFlows()
      .then((f) => {
        setFlows(f);
        if (f[0]) setFlowId((cur) => cur || f[0].id);
      })
      .catch(() => undefined);
    void window.dicelogin?.tasks?.listScripts().then((r) => r?.ok && setScripts(r.data.scripts.map((s) => s.name)));
  }, []);

  const start = async () => {
    setBusy(true);
    try {
      const device = where === "here" ? await window.dicelogin?.app?.device?.() : null;
      const params: RunParams = {
        ...(kind === "open" && closeAfter ? { closeAfterMin: Number(closeAfter) } : {}),
        ...(kind === "flow" || kind === "script" || kind === "cookies" ? { headless, closeWhenDone } : {}),
        ...(kind === "cookies" ? robotParams(robot) : {}),
        ...(kind !== "cookies" && vars.trim() ? { common: parseVars(vars) } : {}),
      };
      if (kind === "cookies") saveLastRobot(robot);
      const run = await startRun({
        kind,
        profileIds,
        flowId: kind === "flow" ? flowId : null,
        scriptName: kind === "script" ? scriptName : null,
        params,
        deviceId: device?.id ?? null,
        deviceName: device?.name,
      });
      toast.success(trn(run._count.tasks, "Started on {n} profile — see Automation → Runs", "Started on {n} profiles — see Automation → Runs"));
      onClose();
    } catch (err) {
      toast.error((err as AxiosError<{ message?: string }>).response?.data?.message || tr("Could not start the run."));
    } finally {
      setBusy(false);
    }
  };

  const ready = kind === "flow" ? !!flowId : kind === "script" ? !!scriptName : kind === "cookies" ? robotReady(robot) : true;

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {trn(profileIds.length, "Run on {n} profile", "Run on {n} profiles")}
          </DialogTitle>
          <DialogDescription>{tr("Profiles open one after another, a few at a time (Settings → Automation), and close when done.")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <select className={inputClass} value={kind} onChange={(e) => setKind(e.target.value as RunKind)} aria-label={tr("What to run")}>
            <option value="flow">{tr("Run a flow")}</option>
            <option value="script">{tr("Run a script")}</option>
            <option value="cookies">{tr("Cookie Robot")}</option>
            <option value="open">{tr("Open the profiles")}</option>
            <option value="close">{tr("Close the profiles")}</option>
          </select>

          {kind === "flow" &&
            (flows.length ? (
              <select className={inputClass} value={flowId} onChange={(e) => setFlowId(e.target.value)} aria-label={tr("Flow")}>
                {flows.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-muted-foreground">
                {tr("No flows yet —")}{" "}
                <Link href="/dashboard/automation" className="text-primary hover:underline">
                  {tr("make one in Automation")}
                </Link>
                .
              </p>
            ))}
          {kind === "script" &&
            (scripts.length ? (
              <select className={inputClass} value={scriptName} onChange={(e) => setScriptName(e.target.value)} aria-label={tr("Script")}>
                <option value="">{tr("Choose a script…")}</option>
                {scripts.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            ) : (
              <p className="text-muted-foreground">{tr("No scripts in this computer's scripts folder (Automation → Scripts).")}</p>
            ))}
          {kind === "cookies" && <CookieRobotFields value={robot} onChange={setRobot} />}
          {kind === "open" && (
            <label className="flex items-center gap-2">
              {tr("Close after")}
              <input type="number" min={1} max={1440} className={`${inputClass} w-24`} value={closeAfter} onChange={(e) => setCloseAfter(e.target.value)} />
              {tr("minutes")} <span className="text-xs text-muted-foreground">{tr("(empty = leave open)")}</span>
            </label>
          )}
          {(kind === "flow" || kind === "script" || kind === "cookies") && (
            <>
              <label className="flex items-center gap-2">
                <input type="checkbox" className="accent-primary" checked={closeWhenDone} onChange={(e) => setCloseWhenDone(e.target.checked)} /> {tr("Close each profile when it's done")}
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" className="accent-primary" checked={headless} onChange={(e) => setHeadless(e.target.checked)} /> {tr("Without a window (headless)")}
              </label>
              {kind !== "cookies" && (
              <label className="block space-y-1">
                <span className="text-muted-foreground">{tr("Values for {{variables}} — one name=value per line")}</span>
                <textarea className={`${inputClass} h-20 py-1.5 font-mono text-xs`} value={vars} onChange={(e) => setVars(e.target.value)} placeholder={tr("search=winter boots\nmax_price=50")} />
              </label>
              )}
            </>
          )}

          <fieldset className="space-y-1">
            <legend className="mb-1 text-muted-foreground">{tr("Where")}</legend>
            <label className="flex items-center gap-2">
              <input type="radio" className="accent-primary" checked={where === "here"} onChange={() => setWhere("here")} /> {tr("On this computer")}
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" className="accent-primary" checked={where === "any"} onChange={() => setWhere("any")} /> {tr("On any computer of the team that runs tasks")}
            </label>
          </fieldset>
          {where === "here" && !workerOn && (
            <p className="rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-xs">
              {tr("“Run tasks on this computer” is off — turn it on in Automation or Settings, or the run waits.")}
            </p>
          )}
        </div>
        <DialogFooter>
          <button className={btn.ghost} onClick={onClose} disabled={busy}>
            {tr("Cancel")}
          </button>
          <button className={btn.primary} onClick={start} disabled={busy || !ready}>
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />} {tr("Start")}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
