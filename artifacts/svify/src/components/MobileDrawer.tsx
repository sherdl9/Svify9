import { useEffect } from "react";
import { useLocation } from "wouter";
import { useAuthStore } from "@/store/useAuthStore";
import {
  BarChart2, Clock, Settings, X, User, ChevronRight, LogOut
} from "lucide-react";

interface MobileDrawerProps {
  open: boolean;
  onClose: () => void;
}

const menuItems = [
  { label: "Listening stats", icon: BarChart2, badge: null, href: "/listening-stats" },
  { label: "Recents", icon: Clock, badge: null, href: "/recents" },
  { label: "Settings and privacy", icon: Settings, badge: null, href: "/profile-setup" },
];

export default function MobileDrawer({ open, onClose }: MobileDrawerProps) {
  const [, navigate] = useLocation();
  const { user, profile, logout } = useAuthStore();

  // Lock scroll when open
  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  const go = (path: string) => {
    navigate(path);
    onClose();
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 z-[150] bg-black/60 transition-opacity duration-300 md:hidden ${open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}`}
        onClick={onClose}
      />

      {/* Drawer panel */}
      <div
        className={`fixed top-0 left-0 bottom-0 z-[160] w-[280px] bg-[#121212] flex flex-col transition-transform duration-300 ease-out md:hidden ${open ? "translate-x-0" : "-translate-x-full"}`}
      >
        {/* User header */}
        <div className="px-5 pt-12 pb-5 border-b border-white/10">
          <div className="flex items-center gap-3 mb-4">
            {profile?.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt="Avatar"
                className="w-14 h-14 rounded-full object-cover flex-shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-full bg-primary flex items-center justify-center flex-shrink-0">
                <User className="w-7 h-7 text-black" />
              </div>
            )}
            <div className="min-w-0">
              <p className="font-bold text-white text-base truncate">
                {profile?.displayName || user?.displayName || "My Account"}
              </p>
              <button
                onClick={() => user?.username && go(`/${user.username}`)}
                className="text-sm text-[#B3B3B3] hover:text-white transition"
              >
                View profile
              </button>
            </div>
          </div>
        </div>

        {/* Menu items */}
        <nav className="flex-1 py-4 overflow-y-auto">
          {menuItems.map(({ label, icon: Icon, badge, href }) => (
            <button
              key={label}
              onClick={() => href ? go(href) : onClose()}
              className="flex items-center gap-4 w-full px-5 py-3.5 text-white hover:bg-white/10 active:bg-white/15 transition"
            >
              <Icon className="w-5 h-5 text-white flex-shrink-0" strokeWidth={1.75} />
              <span className="text-base font-medium flex-1 text-left">{label}</span>
              {badge && (
                <span className="text-xs font-bold text-primary">{badge}</span>
              )}
            </button>
          ))}
        </nav>

        {/* Log out */}
        <div className="border-t border-white/10 px-5 py-4">
          <button
            onClick={() => { logout(); onClose(); }}
            className="flex items-center gap-3 text-sm text-[#B3B3B3] hover:text-white transition"
          >
            <LogOut className="w-4 h-4 flex-shrink-0" />
            Log out
          </button>
        </div>
      </div>
    </>
  );
}
