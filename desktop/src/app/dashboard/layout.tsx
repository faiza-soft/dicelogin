"use client";

import Header from "@/features/dashboard/components/Header";
import Sidebar from "@/features/dashboard/components/Sidebar";
import RunConflictDialog from "@/features/dashboard/components/RunConflictDialog";
import PinPromptDialog from "@/features/pin/PinPromptDialog";
import UpdateBanner from "@/features/update/UpdateBanner";
import EngineUpdateBanner from "@/features/engines/EngineUpdateBanner";
import LowDiskBanner from "@/features/settings/LowDiskBanner";
import ServiceNotice from "@/features/update/ServiceNotice";
import { useLocalApiBridge } from "@/features/localApi/useLocalApiBridge";
import { useEngineProgress } from "@/features/engines/useEngineProgress";
import { useWorkspace } from "@/store/workspaceStore";
import { startTransferPolling } from "@/store/transferStore";
import { forgetDeleted } from "@/lib/deletedProfiles";
import { flushAppErrors } from "@/lib/errorReports";
import { remoteControlEnabled, startRemoteControl } from "@/lib/remoteControl";
import { readWorkerSettings, startTaskWorker } from "@/lib/taskWorker";
import Logo from "@/components/brand/Logo";
import { useAuth } from "@/provider/authProvider";
import { useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { CloudOff, RefreshCw } from "lucide-react";
import { btn } from "@/components/common/buttons";
import { tr } from "@/i18n/t";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, unreachable, retry } = useAuth();
  const router = useRouter();

  useEffect(() => {
    // Server-এ পৌঁছানো না গেলে login-এ পাঠানো নয় — session হয়তো ঠিকই আছে
    if (!loading && !user && !unreachable) router.replace("/auth");
  }, [user, loading, unreachable, router]);

  // কোন team-এ, কোন role — sidebar ও page-এর বোতাম এটা দেখে
  const loadWorkspace = useWorkspace((s) => s.load);
  // Local API-র অনুরোধ — login থাকলে এই window করে
  useLocalApiBridge(!!user);
  // DiceCore / DiceFox downloads (first start, a profile's version, background updates)
  useEngineProgress(!!user);
  useEffect(() => {
    if (user) void loadWorkspace();
  }, [user, loadWorkspace]);
  // profile transfers: offers waiting for me (badge), profiles waiting to move
  useEffect(() => (user ? startTransferPolling() : undefined), [user]);
  // remote control (cloud API launch / stop) — only while it's on in Settings
  useEffect(() => {
    if (!user || !window.dicelogin) return;
    let stop: (() => void) | null = null;
    const sync = () => {
      stop?.();
      stop = remoteControlEnabled() ? startRemoteControl() : null;
    };
    sync();
    window.addEventListener("dicelogin:remote-control", sync);
    return () => {
      window.removeEventListener("dicelogin:remote-control", sync);
      stop?.();
    };
  }, [user]);
  // automation tasks (bulk runs, schedules, API) — only while "Run tasks on this computer" is on
  useEffect(() => {
    if (!user || !window.dicelogin) return;
    let stop: (() => void) | null = null;
    const sync = () => {
      stop?.();
      stop = readWorkerSettings().enabled ? startTaskWorker() : null;
    };
    sync();
    window.addEventListener("dicelogin:task-worker", sync);
    return () => {
      window.removeEventListener("dicelogin:task-worker", sync);
      stop?.();
    };
  }, [user]);
  // browser data of profiles deleted forever that was still in use then
  useEffect(() => {
    if (user) void forgetDeleted();
  }, [user]);
  // app crashes saved by the desktop app — sent only if error reports are on
  useEffect(() => {
    if (!user) return;
    void flushAppErrors();
    const t = setInterval(() => void flushAppErrors(), 10 * 60_000);
    return () => clearInterval(t);
  }, [user]);

  if (!loading && unreachable) {
    return (
      <div className="flex h-screen items-center justify-center bg-background p-6">
        <div className="max-w-sm text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            <CloudOff size={22} />
          </span>
          <h1 className="mt-4 text-base font-semibold text-foreground">{tr("Can't reach DiceLogin")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {tr("Check your internet connection. If it's working, the DiceLogin server may be busy — try again in a moment.")}
          </p>
          <button onClick={retry} className={`${btn.primary} mt-5`}>
            <RefreshCw size={15} /> {tr("Try again")}
          </button>
        </div>
      </div>
    );
  }

  if (loading || !user) return <Connecting />;

  // App shell: Sidebar (240px) | Header (56px) + scrollable content
  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header useSearchParams ব্যবহার করে → Suspense */}
        <Suspense fallback={<div className="h-14 shrink-0 border-b border-border bg-card" />}>
          <Header />
        </Suspense>
        <UpdateBanner />
        <EngineUpdateBanner />
        <LowDiskBanner />
        <ServiceNotice />
        <main className="custom-scrollbar min-h-0 flex-1 overflow-auto p-4">{children}</main>
      </div>
      <RunConflictDialog />
      <PinPromptDialog />
    </div>
  );
}

/** শুরুতে শুধু logo; একটু দেরি হলে "Connecting…" — দ্রুত load-এ লেখা ঝলকায় না */
function Connecting() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 1500);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="flex h-screen flex-col items-center justify-center gap-3 bg-background">
      <Logo variant="mark" height={40} className="animate-pulse" priority />
      <p className={`text-sm text-muted-foreground transition-opacity ${slow ? "opacity-100" : "opacity-0"}`}>{tr("Connecting…")}</p>
    </div>
  );
}
