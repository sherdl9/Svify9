import { Link, useLocation } from "wouter";
import { Home, Search, Library, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMobileCreateStore } from "@/store/useMobileCreateStore";

export default function MobileBottomNav() {
  const [location] = useLocation();
  const { openSheet } = useMobileCreateStore();

  const navTabs = [
    { label: "Home", icon: Home, href: "/" },
    { label: "Search", icon: Search, href: "/search" },
    { label: "Library", icon: Library, href: "/library" },
  ];

  return (
    <nav className="flex md:hidden items-center justify-around bg-[#0a0a0a] border-t border-white/10 px-1 pt-2 pb-safe h-[68px] flex-shrink-0">
      {navTabs.map(({ label, icon: Icon, href }) => {
        const active = location === href || (href !== "/" && location.startsWith(href));
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex flex-col items-center gap-1 px-4 py-1 rounded-md transition-colors min-w-0",
              active ? "text-foreground" : "text-muted-foreground"
            )}
          >
            <Icon className={cn("w-6 h-6 flex-shrink-0", active && "fill-current")} strokeWidth={active ? 2.5 : 1.5} />
            <span className={cn("text-[10px] font-medium truncate", active ? "text-foreground" : "text-muted-foreground")}>
              {label}
            </span>
          </Link>
        );
      })}

      {/* Create button */}
      <button
        onClick={openSheet}
        className="flex flex-col items-center gap-1 px-4 py-1 rounded-md transition-colors min-w-0 text-muted-foreground hover:text-foreground active:text-foreground"
      >
        <div className="w-6 h-6 flex items-center justify-center">
          <Plus className="w-6 h-6 flex-shrink-0" strokeWidth={1.5} />
        </div>
        <span className="text-[10px] font-medium truncate">Create</span>
      </button>

    </nav>
  );
}
