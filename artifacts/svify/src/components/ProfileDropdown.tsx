import { useEffect, useRef, RefObject } from "react";
import { useLocation } from "wouter";
import { useAuthStore } from "@/store/useAuthStore";
import { usePrivateSessionStore } from "@/store/usePrivateSessionStore";
import { LogOut, Check, Lock, BarChart2, Clock, User, Settings } from "lucide-react";

interface ProfileDropdownProps {
  onClose: () => void;
  triggerRef?: RefObject<HTMLElement>;
}

export default function ProfileDropdown({ onClose, triggerRef }: ProfileDropdownProps) {
  const [, navigate] = useLocation();
  const { user, profile, logout } = useAuthStore();
  const { isPrivate, toggle: togglePrivate } = usePrivateSessionStore();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (triggerRef?.current?.contains(e.target as Node)) return;
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose, triggerRef]);

  const go = (path: string) => {
    navigate(path);
    onClose();
  };

  return (
    <div
      ref={ref}
      className="absolute top-full right-0 mt-1 w-[220px] bg-[#282828] rounded-md shadow-2xl py-1 z-[200] border border-white/5"
    >
      {/* Top links */}
      <div className="py-1 border-b border-white/10">
        <button
          onClick={() => go("/listening-stats")}
          className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-white hover:bg-white/10 transition"
        >
          <BarChart2 className="w-3.5 h-3.5 text-[#B3B3B3]" />
          Listening stats
        </button>
        <button
          onClick={() => go("/recents")}
          className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-white hover:bg-white/10 transition"
        >
          <Clock className="w-3.5 h-3.5 text-[#B3B3B3]" />
          Recents
        </button>
        <button
          onClick={() => user?.username && go(`/${user.username}`)}
          className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-white hover:bg-white/10 transition"
        >
          <User className="w-3.5 h-3.5 text-[#B3B3B3]" />
          Profile
        </button>
        <button
          onClick={togglePrivate}
          className="flex items-center justify-between w-full px-4 py-2.5 text-sm text-white hover:bg-white/10 transition"
        >
          <span className="flex items-center gap-2">
            <Lock className={`w-3.5 h-3.5 ${isPrivate ? "text-[#1DB954]" : "text-[#B3B3B3]"}`} />
            Private session
          </span>
          {isPrivate && <Check className="w-3.5 h-3.5 text-[#1DB954]" />}
        </button>
        <button
          onClick={() => go("/profile-setup")}
          className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-white hover:bg-white/10 transition"
        >
          <Settings className="w-3.5 h-3.5 text-[#B3B3B3]" />
          Settings
        </button>
      </div>

      <div className="py-1 border-b border-white/10">
        <button
          onClick={() => { logout(); onClose(); }}
          className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-white hover:bg-white/10 transition"
        >
          <LogOut className="w-3.5 h-3.5 text-[#B3B3B3]" />
          Log out
        </button>
      </div>

    </div>
  );
}
