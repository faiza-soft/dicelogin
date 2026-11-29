"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/provider/authProvider";
import Logo from "@/components/brand/Logo";

// Static export-এ server redirect নেই — login অবস্থা দেখে client-এ পাঠানো
export default function Home() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading) router.replace(user ? "/dashboard" : "/auth");
  }, [user, loading, router]);

  return (
    <div className="flex h-screen items-center justify-center bg-background">
      <Logo variant="mark" height={40} className="animate-pulse" priority />
    </div>
  );
}
