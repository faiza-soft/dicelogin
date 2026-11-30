"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/provider/authProvider";
import { homeFor, safeNext } from "@/lib/site";

/** Sign-in pages: an already signed-in user goes straight on; returns what to call after signing in */
export function useAfterSignIn() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, loading, reload } = useAuth();
  const next = safeNext(params.get("next"));

  useEffect(() => {
    if (!loading && user) router.replace(next ?? homeFor(user.role));
  }, [loading, user, next, router]);

  return async () => {
    const u = await reload();
    router.replace(next ?? homeFor(u?.role));
  };
}
