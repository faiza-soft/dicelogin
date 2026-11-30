"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/provider/authProvider";
import { isStaff } from "@/lib/roles";

export function FullPageSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <Loader2 className="animate-spin text-muted-foreground" size={22} />
    </div>
  );
}

/** Signed-in only; `staff` = DiceLogin staff only. The backend checks again on every request. */
export default function RequireAuth({ staff, children }: { staff?: boolean; children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const allowed = !!user && (!staff || isStaff(user.role));

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    else if (staff && !isStaff(user.role)) router.replace("/account");
  }, [loading, user, staff, pathname, router]);

  if (!allowed) return <FullPageSpinner />;
  return <>{children}</>;
}
