"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, ChevronRight, LogOut, Settings } from "lucide-react";
import { logout } from "@/services/auth.service";
import { useAuth } from "@/provider/authProvider";
import { pageTitles } from "@/constants/data";
import ThemeToggle from "@/components/theme/ThemeToggle";
import { cn } from "@/lib/utils";

const trailFromPath = (path: string): string[] => {
  if (pageTitles[path]) return pageTitles[path];
  const last = path.split("/").filter(Boolean).pop();
  if (!last || last === "dashboard") return ["Dashboard"];
  return [last.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ")];
};

export default function Header() {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  // trailingSlash: true (static export) — "/dashboard/profiles/" → "/dashboard/profiles"
  const pathname = usePathname().replace(/\/+$/, "") || "/";
  const searchParams = useSearchParams();
  const editing = pathname === "/dashboard/new-profiles" && searchParams.has("edit");
  const { user, setUser } = useAuth();
  const router = useRouter();

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setIsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setIsOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      console.error("Logout failed", error);
    } finally {
      // server-এ ব্যর্থ হলেও local state পরিষ্কার করে login-এ পাঠানো হয়
      setUser(null);
      router.replace("/auth");
    }
  };

  const initial = user?.email?.charAt(0).toUpperCase() || "U";

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-border bg-card px-6">
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
        {(editing ? ["Browser", "Profiles", "Edit profile"] : trailFromPath(pathname)).map((part, i, all) => (
          <span key={part} className="flex items-center gap-1.5">
            {i > 0 && <ChevronRight size={14} className="text-subtle-foreground" />}
            <span className={cn("truncate", i === all.length - 1 ? "font-medium text-foreground" : "text-muted-foreground")}>
              {part}
            </span>
          </span>
        ))}
      </nav>

      <div className="relative" ref={menuRef}>
        <button
          type="button"
          onClick={() => setIsOpen((o) => !o)}
          aria-haspopup="menu"
          aria-expanded={isOpen}
          className="flex h-9 items-center gap-2.5 rounded-md px-2 transition-colors hover:bg-accent"
        >
          <span className="flex size-7 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary">
            {initial}
          </span>
          <span className="hidden max-w-40 truncate text-sm font-medium sm:block">{user?.email || "User"}</span>
          <ChevronDown
            size={16}
            className={cn("text-muted-foreground transition-transform", isOpen && "rotate-180")}
          />
        </button>

        {isOpen && (
          <div
            role="menu"
            className="absolute right-0 z-50 mt-2 w-64 rounded-lg border border-border bg-popover p-1.5 text-popover-foreground shadow-lg"
          >
            <div className="px-2.5 py-2">
              <p className="truncate text-sm font-medium">{user?.email}</p>
              <p className="text-xs capitalize text-muted-foreground">{user?.role?.toLowerCase() || "member"}</p>
            </div>
            <div className="my-1 h-px bg-border" />
            <div className="px-2.5 py-2">
              <p className="mb-2 text-xs font-medium text-muted-foreground">Theme</p>
              <ThemeToggle className="w-full justify-between" />
            </div>
            <div className="my-1 h-px bg-border" />
            <MenuItem
              icon={<Settings size={16} />}
              label="Settings"
              onClick={() => {
                setIsOpen(false);
                router.push("/dashboard/settings");
              }}
            />
            <MenuItem icon={<LogOut size={16} />} label="Log out" onClick={handleLogout} />
          </div>
        )}
      </div>
    </header>
  );
}

function MenuItem({
  icon,
  label,
  onClick,
  disabled,
}: {
  icon: React.ReactNode;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      disabled={disabled}
      className="flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors hover:bg-accent disabled:pointer-events-none disabled:text-subtle-foreground"
    >
      <span className="text-muted-foreground">{icon}</span>
      {label}
    </button>
  );
}
