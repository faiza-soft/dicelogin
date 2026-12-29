"use client";

import { newProfileMenuItems } from "@/constants/data";
import { cn } from "@/lib/utils";
import { tr } from "@/i18n/t";

interface SectionNavProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

/** New profile — বাঁ পাশের vertical section nav (scroll-spy সহ, page থেকে activeTab আসে) */
const NewProfilePageHeader = ({ activeTab, setActiveTab }: SectionNavProps) => {
  const go = (id: string) => {
    setActiveTab(id);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <nav aria-label={tr("Profile sections")} className="space-y-0.5">
      <p className="mb-2 px-3 text-[11px] font-medium uppercase tracking-wider text-subtle-foreground">{tr("Sections")}</p>
      {newProfileMenuItems.map((item, i) => {
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => go(item.id)}
            aria-current={active ? "step" : undefined}
            className={cn(
              "flex h-9 w-full items-center gap-2.5 rounded-md px-3 text-left text-sm transition-colors",
              active ? "bg-primary-soft font-medium text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            <span
              className={cn(
                "flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
              )}
            >
              {i + 1}
            </span>
            {item.label}
          </button>
        );
      })}
    </nav>
  );
};

export default NewProfilePageHeader;
