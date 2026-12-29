"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AxiosError } from "axios";
import { Loader2, TriangleAlert } from "lucide-react";
import api from "@/lib/api";
import { newProfileMenuItems } from "@/constants/data";
import { useProfileStore, type ApiProfile } from "@/store/createNewProfileStore";
import EmptyState from "@/components/common/EmptyState";
import { btn } from "@/components/common/buttons";
import NewProfilePageFooter from "@/features/dashboard/components/newProfile/NewProfilePageFooter";
import SectionNav from "@/features/dashboard/components/newProfile/NewProfilePageHeader";
import OverviewHeader from "@/features/dashboard/components/newProfile/OverviewHeader";
import OverviewContain from "@/features/dashboard/components/newProfile/OverviewContain";
import IdentitySection from "@/features/dashboard/components/newProfile/IdentitySection";
import BrowserSection from "@/features/dashboard/components/newProfile/BrowserSection";
import NetworkSection from "@/features/dashboard/components/newProfile/NetworkSection";
import AccountsSection from "@/features/dashboard/components/newProfile/AccountsSection";
import PrivacySection from "@/features/dashboard/components/newProfile/PrivacySection";
import TemplateBar from "@/features/profiles/TemplateBar";
import DeviceSection from "@/features/dashboard/components/newProfile/DeviceSection";
import CustomizeSection from "@/features/dashboard/components/newProfile/CustomizeSection";
import ProtectionSection from "@/features/dashboard/components/newProfile/ProtectionSection";
import { tr } from "@/i18n/t";

const SECTION_BODY: Record<string, React.ReactNode> = {
  identity: <IdentitySection />,
  browser: <BrowserSection />,
  network: <NetworkSection />,
  accounts: <AccountsSection />,
  privacy: <PrivacySection />,
  device: <DeviceSection />,
  protection: <ProtectionSection />,
  customize: <CustomizeSection />,
};

/**
 * New / Edit profile — একই form।  /dashboard/new-profiles?edit=<id> হলে edit mode
 * (query param — Electron static export-এ dynamic route লাগে না)।
 */
function ProfileEditor() {
  const editId = useSearchParams().get("edit");
  const loadProfile = useProfileStore((s) => s.loadProfile);
  const reset = useProfileStore((s) => s.reset);
  const [loadState, setLoadState] = useState<"ready" | "loading" | "error">(editId ? "loading" : "ready");
  const [loadError, setLoadError] = useState("");
  const [activeTab, setActiveTab] = useState("identity");
  const scrollRef = useRef<HTMLDivElement>(null);

  // Edit হলে profile লোড; নতুন হলে আগের edit-এর data মুছে ফেলা
  useEffect(() => {
    let alive = true;
    if (!editId) {
      // a new profile: start from this computer's system (unless the form was already being filled in)
      const st = useProfileStore.getState();
      if (st.editingId || (!st.name && !st.userAgent)) reset();
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoadState("loading");
    api
      .get(`/profiles/${editId}`)
      .then(({ data }) => {
        if (!alive) return;
        loadProfile(data.profile as ApiProfile);
        setLoadState("ready");
      })
      .catch((err: AxiosError<{ message?: string }>) => {
        if (!alive) return;
        setLoadError(err.response?.data?.message || tr("Could not load this profile."));
        setLoadState("error");
      });
    return () => {
      alive = false;
    };
  }, [editId, loadProfile, reset]);

  // Scroll-spy: যে section উপরে দেখা যাচ্ছে সেটা nav-এ active
  useEffect(() => {
    const root = scrollRef.current;
    if (!root || loadState !== "ready") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActiveTab(visible[0].target.id);
      },
      { root, rootMargin: "0px 0px -65% 0px", threshold: 0 },
    );
    newProfileMenuItems.forEach((s) => {
      const el = document.getElementById(s.id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [loadState]);

  if (loadState === "loading") {
    return (
      <div className="flex h-full items-center justify-center rounded-lg border border-border bg-card text-muted-foreground">
        <Loader2 size={20} className="animate-spin" />
      </div>
    );
  }
  if (loadState === "error") {
    return (
      <div className="rounded-lg border border-border bg-card">
        <EmptyState
          icon={TriangleAlert}
          title={tr("Profile could not be opened")}
          description={loadError}
          action={
            <Link href="/dashboard/profiles" className={btn.secondary}>
              {tr("Back to profiles")}
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex min-h-0 flex-1">
        {/* Section nav */}
        <aside className="hidden w-52 shrink-0 border-r border-border p-3 min-[1480px]:block">
          <SectionNav activeTab={activeTab} setActiveTab={setActiveTab} />
        </aside>

        {/* Form */}
        <div ref={scrollRef} className="custom-scrollbar min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-5xl space-y-8 p-6">
            <TemplateBar />
            {newProfileMenuItems.map((s) => (
              <section key={s.id} id={s.id} className="scroll-mt-6">
                <header className="mb-5 border-b border-border pb-3">
                  <h2 className="text-base font-semibold text-foreground">{s.label}</h2>
                  <p className="mt-0.5 text-sm text-muted-foreground">{s.description}</p>
                </header>
                {SECTION_BODY[s.id]}
              </section>
            ))}
          </div>
        </div>

        {/* Live summary */}
        <aside className="hidden w-80 shrink-0 flex-col border-l border-border bg-muted/40 p-4 min-[1800px]:flex">
          <OverviewHeader />
          <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto pt-3">
            <OverviewContain />
          </div>
        </aside>
      </div>
      <NewProfilePageFooter />
    </div>
  );
}

export default function NewProfilePage() {
  return (
    <Suspense fallback={null}>
      <ProfileEditor />
    </Suspense>
  );
}
