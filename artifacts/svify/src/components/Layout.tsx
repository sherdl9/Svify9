import { ReactNode, useState, useRef } from "react";
import Sidebar from "./Sidebar";
import RightSidebar from "./RightSidebar";
import Player from "./Player";
import MobileBottomNav from "./MobileBottomNav";
import MiniPlayer from "./MiniPlayer";
import FullScreenPlayer from "./FullScreenPlayer";
import MobileDrawer from "./MobileDrawer";
import MobileCreateSheet from "./MobileCreateSheet";
import MobileCreateNameScreen from "./MobileCreateNameScreen";
import DragDropProvider from "./DragDropProvider";
import FriendActivityPanel from "./FriendActivityPanel";
import NotificationsPanel from "./NotificationsPanel";
import JamSync from "./JamSync";
import { useAuthStore } from "@/store/useAuthStore";
import { usePanelStore } from "@/store/usePanelStore";
import { useFriendRequests } from "@/hooks/useSocial";
import { useRecentTracker } from "@/hooks/useRecentTracker";
import { Bell, Users } from "lucide-react";
import { cn } from "@/lib/utils";

export default function Layout({ children }: { children: ReactNode }) {
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mobileNotifOpen, setMobileNotifOpen] = useState(false);
  const mobileBellRef = useRef<HTMLButtonElement>(null);
  const { user, profile } = useAuthStore();
  const { friendsOpen, closeFriends, toggleFriends } = usePanelStore();
  const { requests } = useFriendRequests(true);
  useRecentTracker();

  return (
    <DragDropProvider>
    <div className="flex flex-col h-screen bg-background text-foreground overflow-hidden">
      {/* Jam state sync + user registration — mounted once */}
      <JamSync />

      {/* Desktop: three-column layout */}
      <div className="flex flex-1 overflow-hidden p-2 gap-2 pb-0 md:flex hidden">
        <Sidebar />
        <main className="flex-1 overflow-y-auto bg-card rounded-xl border border-border relative flex flex-col">
          {children}
        </main>
        <RightSidebar />
      </div>

      {/* Mobile: single column */}
      <div className="flex md:hidden flex-1 flex-col overflow-hidden">
        {/* Mobile top header bar */}
        <div className="flex items-center justify-between px-4 pt-4 pb-2 flex-shrink-0 bg-background">
          {/* Avatar — opens drawer */}
          <button
            onClick={() => setDrawerOpen(true)}
            className="w-9 h-9 rounded-full overflow-hidden flex-shrink-0 hover:ring-2 hover:ring-white/20 transition"
            aria-label="Open menu"
          >
            {profile?.avatarUrl ? (
              <img src={profile.avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full bg-primary flex items-center justify-center">
                <span className="text-black font-bold text-sm">
                  {(profile?.displayName || user?.displayName || "S").charAt(0).toUpperCase()}
                </span>
              </div>
            )}
          </button>

          <div className="flex items-center gap-2">
            {/* Friends */}
            <button
              onClick={() => { toggleFriends(); setMobileNotifOpen(false); }}
              className={cn(
                "w-9 h-9 rounded-full bg-white/10 flex items-center justify-center transition",
                friendsOpen ? "text-foreground ring-2 ring-white/20" : "text-muted-foreground hover:text-foreground"
              )}
              aria-label="Friend Activity"
            >
              <Users className="w-4 h-4" />
            </button>

            {/* Bell / Notifications */}
            <div className="relative">
              <button
                ref={mobileBellRef}
                onClick={() => { setMobileNotifOpen(v => !v); closeFriends(); }}
                className={cn(
                  "w-9 h-9 rounded-full bg-white/10 flex items-center justify-center transition relative",
                  mobileNotifOpen ? "text-foreground ring-2 ring-white/20" : "text-muted-foreground hover:text-foreground"
                )}
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {requests.length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-primary text-black text-[9px] font-bold rounded-full flex items-center justify-center">
                    {requests.length > 9 ? "9+" : requests.length}
                  </span>
                )}
              </button>
              <NotificationsPanel
                open={mobileNotifOpen}
                onClose={() => setMobileNotifOpen(false)}
                anchorRef={mobileBellRef}
              />
            </div>
          </div>
        </div>

        {/* Scrollable content */}
        <main className="flex-1 overflow-y-auto bg-background relative flex flex-col">
          {children}
        </main>
      </div>

      {/* Desktop player bar */}
      <div className="hidden md:block">
        <Player />
      </div>

      {/* Mobile: mini player + bottom nav */}
      <MiniPlayer onExpand={() => setFullscreenOpen(true)} />
      <MobileBottomNav />

      {/* Mobile: full-screen player overlay */}
      {fullscreenOpen && (
        <FullScreenPlayer onClose={() => setFullscreenOpen(false)} />
      )}

      {/* Mobile: left drawer */}
      <MobileDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />

      {/* Mobile: create flow overlays */}
      <MobileCreateSheet />
      <MobileCreateNameScreen />

      {/* Friend Activity Panel — slides in from right on all screen sizes */}
      <FriendActivityPanel open={friendsOpen} onClose={closeFriends} />

      {/* Backdrop for friend panel */}
      {friendsOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40"
          onClick={closeFriends}
        />
      )}
    </div>
    </DragDropProvider>
  );
}
