"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, ApiError, setWorkspace } from "@/lib/api";
import type { PlatformRole } from "@/lib/roles";

export type SessionUser = { id: string; email: string; role: PlatformRole; twoFactorEnabled?: boolean; createdAt?: string };

type AuthState = {
  user: SessionUser | null;
  /** true until the first /auth/me answer */
  loading: boolean;
  reload: () => Promise<SessionUser | null>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

/**
 * "Signed in on this browser" — only a hint, the cookies decide. Without it a public page (home, pricing, blog…)
 * doesn't ask the server who's signed in: a visitor who never signed in would get two 401s (me, then refresh)
 * on every page. The account and admin pages always ask (and set it), so a session from before still works there.
 */
const HINT = "dicelogin.signed-in";
const hint = {
  get: () => {
    try {
      return localStorage.getItem(HINT) === "1";
    } catch {
      return true;
    }
  },
  set: (on: boolean) => {
    try {
      if (on) localStorage.setItem(HINT, "1");
      else localStorage.removeItem(HINT);
    } catch {
      /* no storage */
    }
  },
};
const PRIVATE_PAGES = /^\/(account|admin)(\/|$)/;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      const { user } = await api<{ user: SessionUser }>("/auth/me", { noWorkspace: true });
      hint.set(true);
      setUser(user);
      return user;
    } catch (err) {
      // signed out (not a network hiccup): public pages stop asking
      if (err instanceof ApiError && err.status === 401) hint.set(false);
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await api("/auth/logout", { method: "POST", noWorkspace: true });
    } catch {
      /* cookies are cleared anyway */
    }
    hint.set(false);
    setWorkspace(null);
    setUser(null);
  }, []);

  useEffect(() => {
    // a public page in a browser that never signed in: nobody to ask about
    if (!hint.get() && !PRIVATE_PAGES.test(window.location.pathname)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- first session check on load
      setLoading(false);
      return;
    }
    void reload();
  }, [reload]);

  return <AuthContext.Provider value={{ user, loading, reload, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
};
