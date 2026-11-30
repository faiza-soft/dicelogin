import { create } from "zustand";
import api, { WORKSPACE_KEY } from "@/lib/api";

// কোন team-এ কাজ হচ্ছে (workspace), role, কোন কোন team-এ আছি, invitation।
// নির্বাচিত team localStorage-এ — api.ts প্রতিটা request-এ X-DiceLogin-Workspace পাঠায়।

export type WorkspaceRole = "OWNER" | "ADMIN" | "MANAGER" | "MEMBER";

export type TeamContext = {
  workspace: { ownerId: string; ownerEmail: string; role: WorkspaceRole; groupIds: string[] | null };
  workspaces: { ownerId: string; ownerEmail: string; role: WorkspaceRole }[];
  invitations: { id: string; role: WorkspaceRole; invitedAt: string; ownerEmail: string }[];
};

type Store = {
  ctx: TeamContext | null;
  load: () => Promise<void>;
  switchTo: (ownerId: string) => void;
};

export const useWorkspace = create<Store>((set) => ({
  ctx: null,

  load: async () => {
    try {
      const { data } = await api.get("/team/context");
      // বাদ দেওয়া হয়েছে / ভুল id — নিজের workspace-এ ফিরে যাওয়া
      if (data.fallback) {
        try {
          localStorage.removeItem(WORKSPACE_KEY);
        } catch {
          /* storage নেই */
        }
      }
      set({ ctx: { workspace: data.workspace, workspaces: data.workspaces, invitations: data.invitations } });
    } catch {
      /* network — পরে আবার */
    }
  },

  /** অন্য team-এ যাওয়া — সব data নতুন করে লোড হয় */
  switchTo: (ownerId) => {
    try {
      const own = useWorkspace.getState().ctx?.workspaces[0]?.ownerId;
      if (!ownerId || ownerId === own) localStorage.removeItem(WORKSPACE_KEY);
      else localStorage.setItem(WORKSPACE_KEY, ownerId);
    } catch {
      /* storage নেই */
    }
    window.location.assign("/dashboard/");
  },
}));

/** Role অনুযায়ী কী করা যায় — UI লুকানোর জন্য (আসল নিয়ম backend-এ) */
export const permissions = (role: WorkspaceRole | undefined) => ({
  /** Profile তৈরি / edit / delete, proxies */
  edit: role === "OWNER" || role === "ADMIN" || role === "MANAGER",
  /** Groups, trash, members */
  manage: role === "OWNER" || role === "ADMIN",
});

export const useCan = () => permissions(useWorkspace((s) => s.ctx?.workspace.role));
