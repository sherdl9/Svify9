import { ChevronLeft, ChevronRight, Bell, Users, Search, Home, Lock, Music2, Play } from "lucide-react";
import { useLocation, Link } from "wouter";
import { useState, useRef, useEffect } from "react";
import { useAuthStore } from "@/store/useAuthStore";
import { usePanelStore } from "@/store/usePanelStore";
import { usePrivateSessionStore } from "@/store/usePrivateSessionStore";
import { useLocalMusicStore } from "@/store/useLocalMusicStore";
import { usePlayerStore, localSongToPlayable } from "@/store/usePlayerStore";
import ProfileDropdown from "./ProfileDropdown";
import NotificationsPanel from "./NotificationsPanel";
import { useFriendRequests } from "@/hooks/useSocial";
import { cn } from "@/lib/utils";

interface TopBarProps {
  className?: string;
  transparent?: boolean;
}

export default function TopBar({ className = "", transparent = false }: TopBarProps) {
  const [location] = useLocation();
  const [query, setQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownTriggerRef = useRef<HTMLButtonElement>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const { user, profile } = useAuthStore();
  const { friendsOpen, toggleFriends } = usePanelStore();
  const { isPrivate } = usePrivateSessionStore();
  const bellRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const { requests } = useFriendRequests(true);

  const { songs: localSongs } = useLocalMusicStore();
  const { playSong } = usePlayerStore();

  const filtered = query.trim().length > 0
    ? localSongs.filter(s =>
        s.title.toLowerCase().includes(query.toLowerCase()) ||
        s.artistName.toLowerCase().includes(query.toLowerCase()) ||
        s.albumTitle.toLowerCase().includes(query.toLowerCase())
      )
    : [];

  const showResults = query.trim().length > 0;

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setQuery("");
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className={`h-16 px-4 flex items-center relative sticky top-0 z-40 transition-colors duration-300 ${transparent ? 'bg-transparent' : 'bg-card/95 backdrop-blur-sm'} ${className}`}>

      {/* Left: nav arrows only */}
      <div className="flex items-center gap-1.5 flex-shrink-0">
        <button
          className="w-8 h-8 rounded-full bg-black/60 flex items-center justify-center text-muted-foreground hover:text-foreground transition"
          onClick={() => window.history.back()}
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button
          className="w-8 h-8 rounded-full bg-black/60 flex items-center justify-center text-muted-foreground hover:text-foreground transition"
          onClick={() => window.history.forward()}
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Center: home + search (truly centered) */}
      <div className="absolute left-1/2 -translate-x-1/2 flex items-center gap-2">
        <Link href="/" className="w-9 h-9 rounded-full bg-black/60 flex items-center justify-center text-muted-foreground hover:text-foreground transition flex-shrink-0">
          <Home className="w-4 h-4" />
        </Link>

        {/* Search input + dropdown */}
        <div className="relative" ref={searchRef}>
          <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none">
            <Search className="w-4 h-4 text-muted-foreground" />
          </div>
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="What do you want to play?"
            className="bg-white/10 hover:bg-white/15 focus:bg-white/15 border border-transparent focus:border-white/20 w-[320px] rounded-full py-2.5 pl-9 pr-4 text-sm text-foreground transition-all placeholder:text-muted-foreground outline-none"
          />

          {/* Results dropdown */}
          {showResults && (
            <div className="absolute top-[calc(100%+8px)] left-0 w-[380px] bg-[#282828] rounded-xl shadow-2xl border border-white/10 overflow-hidden z-50">
              {filtered.length > 0 ? (
                <>
                  <div className="px-4 py-2 border-b border-white/10">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Local Music</p>
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    {filtered.map(song => (
                      <button
                        key={song.id}
                        className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-white/10 transition text-left group"
                        onClick={() => {
                          playSong(localSongToPlayable(song), localSongs.map(localSongToPlayable));
                          setQuery("");
                        }}
                      >
                        {song.coverDataUrl ? (
                          <img src={song.coverDataUrl} alt={song.title} className="w-10 h-10 rounded object-cover flex-shrink-0" />
                        ) : (
                          <div className="w-10 h-10 rounded bg-white/10 flex items-center justify-center flex-shrink-0">
                            <Music2 className="w-5 h-5 text-muted-foreground" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{song.title}</p>
                          <p className="text-xs text-muted-foreground truncate">{song.artistName}</p>
                        </div>
                        <Play className="w-4 h-4 text-primary opacity-0 group-hover:opacity-100 flex-shrink-0" />
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="px-4 py-6 text-center">
                  <p className="text-sm font-semibold text-foreground">No local songs found</p>
                  <p className="text-xs text-muted-foreground mt-1">Try a different song name or artist</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3 ml-auto flex-shrink-0">
        {/* Private session lock indicator */}
        {isPrivate && (
          <div
            className="hidden md:flex w-8 h-8 rounded-full bg-blue-600 items-center justify-center flex-shrink-0"
            title="Private session active"
          >
            <Lock className="w-4 h-4 text-white" strokeWidth={2.5} />
          </div>
        )}
        {/* Bell / Notifications */}
        <div className="relative">
          <button
            ref={bellRef}
            onClick={() => { setNotifOpen(v => !v); setDropdownOpen(false); }}
            className={cn(
              "w-8 h-8 rounded-full bg-black/60 flex items-center justify-center transition hover:scale-105 relative",
              notifOpen ? "text-foreground ring-2 ring-white/20" : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Bell className="w-4 h-4" />
            {requests.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-primary text-black text-[9px] font-bold rounded-full flex items-center justify-center">
                {requests.length > 9 ? "9+" : requests.length}
              </span>
            )}
          </button>

          <NotificationsPanel
            open={notifOpen}
            onClose={() => setNotifOpen(false)}
            anchorRef={bellRef}
          />
        </div>

        {/* Friends / Friend Activity */}
        <button
          onClick={toggleFriends}
          className={cn(
            "w-8 h-8 rounded-full bg-black/60 flex items-center justify-center transition hover:scale-105",
            friendsOpen ? "text-foreground ring-2 ring-white/20" : "text-muted-foreground hover:text-foreground"
          )}
          title="Friend Activity"
        >
          <Users className="w-4 h-4" />
        </button>

        {/* Profile avatar */}
        <div className="relative">
          <button
            ref={dropdownTriggerRef}
            onClick={() => setDropdownOpen(v => !v)}
            className="relative w-8 h-8 rounded-full overflow-hidden hover:ring-2 hover:ring-white/30 transition flex items-center justify-center flex-shrink-0"
            aria-label="Account menu"
          >
            {profile?.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt="Profile"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-primary flex items-center justify-center">
                <span className="text-black font-bold text-sm">
                  {(profile?.displayName || user?.displayName || "S").charAt(0).toUpperCase()}
                </span>
              </div>
            )}
          </button>

          {dropdownOpen && (
            <ProfileDropdown onClose={() => setDropdownOpen(false)} triggerRef={dropdownTriggerRef} />
          )}
        </div>
      </div>
    </div>
  );
}
