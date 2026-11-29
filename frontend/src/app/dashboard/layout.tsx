"use client";

import Header from "@/features/dashboard/components/Header";
import Sidebar from "@/features/dashboard/components/Sidebar";
import Logo from "@/components/brand/Logo";
import { useAuth } from "@/provider/authProvider";
import { useRouter } from "next/navigation";
import { Suspense, useEffect } from "react";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace("/auth");
  }, [user, loading, router]);

  if (loading || !user) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <Logo variant="mark" height={40} className="animate-pulse" priority />
      </div>
    );
  }

  // App shell: Sidebar (240px) | Header (56px) + scrollable content
  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header useSearchParams ব্যবহার করে → Suspense */}
        <Suspense fallback={<div className="h-14 shrink-0 border-b border-border bg-card" />}>
          <Header />
        </Suspense>
        <main className="custom-scrollbar min-h-0 flex-1 overflow-auto p-4">{children}</main>
      </div>
    </div>
  );
}
