"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/provider/authProvider";
import AuthLayout from "@/features/auth/components/AuthLayout";

export default function AuthPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  // আগে থেকেই logged in হলে dashboard-এ (আগে proxy.ts করত — static export-এ proxy নেই)
  useEffect(() => {
    if (!loading && user) router.replace("/dashboard");
  }, [user, loading, router]);

  return <AuthLayout />;
}
