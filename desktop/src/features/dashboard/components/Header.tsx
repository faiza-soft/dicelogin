"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, ChevronRight, LogOut, Settings } from "lucide-react";
import { logout } from "@/services/auth.service";
import { useAuth } from "@/provider/authProvider";
import { pageTitles } from "@/constants/data";
import ThemeToggle from "@/components/theme/ThemeToggle";
import ClearCacheButton from "@/features/settings/ClearCacheButton";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { tr } from "@/i18n/t";

const trailFromPath = (path: string): string[] => {
  if (pageTitles[path]) return pageTitles[path];
  const last = path.split("/").filter(Boolean).pop();
  if (!last || last === "dashboard") return [tr("Overview")];
  return [last.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ")];
};

export default function Header() {
  // trailingSlash: true (static export) — "/dashboard/profiles/" → "/dashboard/profiles"
  const pathname = usePathname().replace(/\/+$/, "") || "/";
  const searchParams = useSearchParams();
  const editing = pathname === "/dashboard/new-profiles" && searchParams.has("edit");
  const { user, setUser } = useAuth();
  const router = useRouter();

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
      <nav aria-label={tr("Breadcrumb")} className="flex min-w-0 items-center gap-1.5 text-sm">
        {(editing ? [tr("Browser"), tr("Profiles"), tr("Edit profile")] : trailFromPath(pathname)).map((part, i, all) => (
          <span key={part} className="flex items-center gap-1.5">
            {i > 0 && <ChevronRight size={14} className="text-subtle-foreground" />}
            <span className={cn("truncate", i === all.length - 1 ? "font-medium text-foreground" : "text-muted-foreground")}>
              {part}
            </span>
          </span>
        ))}
      </nav>

      <div className="flex shrink-0 items-center gap-3">
        <ClearCacheButton />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="group flex h-9 items-center gap-2.5 rounded-md px-2 transition-colors hover:bg-accent data-[state=open]:bg-accent"
            >
              <span className="flex size-7 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary">
                {initial}
              </span>
              <span className="hidden max-w-40 truncate text-sm font-medium sm:block">{user?.email || tr("User")}</span>
              <ChevronDown size={16} className="text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64 p-1.5">
            <div className="px-2.5 py-2">
              <p className="truncate text-sm font-medium">{user?.email}</p>
              <p className="text-xs capitalize text-muted-foreground">{user?.role?.toLowerCase() || tr("member")}</p>
            </div>
            <DropdownMenuSeparator />
            <div className="px-2.5 py-2">
              <p className="mb-2 text-xs font-medium text-muted-foreground">{tr("Theme")}</p>
              <ThemeToggle className="w-full justify-between" />
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => router.push("/dashboard/settings")}>
              <Settings size={16} /> {tr("Settings")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={handleLogout}>
              <LogOut size={16} /> {tr("Log out")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
