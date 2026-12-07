"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Loader2 } from "lucide-react";
import { ErrorNote, Panel } from "@/components/common/Panel";
import { useAuth } from "@/provider/authProvider";
import { api, errorMessage } from "@/lib/api";
import { useApiData } from "@/lib/useApiData";

/** Admin → Settings: must staff use two-step sign-in? Only a super admin changes it. */
export default function StaffSecurityPanel() {
  const { user } = useAuth();
  const { data, error, reload } = useApiData<{ security: { staffTwoFactor: boolean } }>("/admin/system/security");
  const [busy, setBusy] = useState(false);
  const isSuper = user?.role === "SUPER_ADMIN";
  const on = !!data?.security.staffTwoFactor;

  const toggle = async () => {
    setBusy(true);
    try {
      await api("/admin/system/security", { method: "PUT", body: { staffTwoFactor: !on }, noWorkspace: true });
      toast.success(on ? "Two-step sign-in is now optional for staff." : "Staff now need two-step sign-in to open the admin area.");
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel
      title="Security"
      description="Two-step sign-in protects the admin area if a staff password leaks. Recommended once your team is set up."
    >
      {error ? (
        <ErrorNote message={error} onRetry={reload} />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-foreground">Require two-step sign-in for staff</p>
            <p className="text-xs text-muted-foreground">
              {on ? "On — staff without it can't open the admin area." : "Off — each staff member chooses in Account → Security."}
              {!isSuper && " Only a super admin can change this."}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label="Require two-step sign-in for staff"
            disabled={!isSuper || busy || !data}
            onClick={() => void toggle()}
            className={`tap relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-60 ${on ? "bg-primary" : "bg-muted-foreground/30"}`}
          >
            {busy ? (
              <Loader2 size={12} className="mx-auto animate-spin text-white" />
            ) : (
              <span className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-5" : "translate-x-0.5"}`} />
            )}
          </button>
        </div>
      )}
    </Panel>
  );
}
