import { useState, useRef, useEffect } from "react";
import {
  ChevronDown, MoreHorizontal, Shuffle, SkipBack, Play, Pause,
  SkipForward, Repeat, Repeat1, Cast, Share2, Heart, X,
  ListMusic, Mic2, Timer, CheckCircle2, PlusCircle, MinusCircle
} from "lucide-react";
import { usePlayerStore } from "@/store/usePlayerStore";
import { audioEngine } from "@/lib/audioEngine";
import { formatDuration } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { useGetPlaylists, useAddSongToPlaylist } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useLocation } from "wouter";
import DevicePickerPopover from "./DevicePickerPopover";

interface FullScreenPlayerProps {
  onClose: () => void;
}

// ── Sleep Timer singleton ────────────────────────────────────────────────────
const sleepTimer = {
  timeoutId: null as ReturnType<typeof setTimeout> | null,
  endTime: null as number | null,
  endTrackOff: null as (() => void) | null,
  isEndOfTrack: false,

  set(type: "end-of-track" | number) {
    this.clear();
    if (type === "end-of-track") {
      this.isEndOfTrack = true;
      const off = audioEngine.on("ended", () => {
        const { isPlaying, togglePlayPause } = usePlayerStore.getState();
        if (isPlaying) togglePlayPause();
        this.clear();
      });
      this.endTrackOff = off;
    } else {
      this.endTime = Date.now() + type;
      this.isEndOfTrack = false;
      this.timeoutId = setTimeout(() => {
        const { isPlaying, togglePlayPause } = usePlayerStore.getState();
        if (isPlaying) togglePlayPause();
        this.clear();
      }, type);
    }
  },

  clear() {
    if (this.timeoutId !== null) { clearTimeout(this.timeoutId); this.timeoutId = null; }
    if (this.endTrackOff) { this.endTrackOff(); this.endTrackOff = null; }
    this.endTime = null;
    this.isEndOfTrack = false;
  },

  get isActive() { return this.timeoutId !== null || this.endTrackOff !== null; },
  get remainingMs() { return this.endTime ? Math.max(0, this.endTime - Date.now()) : null; },
};

// ── Sleep Timer Sheet ────────────────────────────────────────────────────────
function SleepTimerSheet({ onClose }: { onClose: () => void }) {
  const [, forceUpdate] = useState(0);

  // Tick every second to update remaining display
  useEffect(() => {
    if (!sleepTimer.isActive || sleepTimer.isEndOfTrack) return;
    const id = setInterval(() => forceUpdate(n => n + 1), 1000);
    return () => clearInterval(id);
  }, [sleepTimer.isActive]);

  const options = [
    { label: "5 minutes",  ms: 5 * 60_000 },
    { label: "10 minutes", ms: 10 * 60_000 },
    { label: "15 minutes", ms: 15 * 60_000 },
    { label: "30 minutes", ms: 30 * 60_000 },
    { label: "45 minutes", ms: 45 * 60_000 },
    { label: "1 hour",     ms: 60 * 60_000 },
    { label: "End of track", ms: "end-of-track" as const },
  ];

  const remaining = sleepTimer.remainingMs;
  const remainingLabel = remaining !== null
    ? `${Math.floor(remaining / 60000)}:${String(Math.floor((remaining % 60000) / 1000)).padStart(2, "0")}`
    : null;

  return (
    <div className="fixed inset-0 z-[400] md:hidden" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60" />
      <div
        className="absolute bottom-0 left-0 right-0 bg-[#282828] rounded-t-3xl animate-in slide-in-from-bottom duration-200"
        onClick={e => e.stopPropagation()}
      >
        {/* Handle */}
        <div className="w-10 h-1 bg-white/30 rounded-full mx-auto mt-3 mb-1" />

        {/* Title */}
        <p className="text-center text-sm font-semibold text-white/70 py-4 border-b border-white/10">
          Stop audio in
        </p>

        {/* Active timer status */}
        {sleepTimer.isActive && (
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-white/5">
            <span className="text-sm text-primary font-semibold">
              {sleepTimer.isEndOfTrack ? "Stops after this track" : `Stopping in ${remainingLabel}`}
            </span>
            <button
              onClick={() => { sleepTimer.clear(); forceUpdate(n => n + 1); }}
              className="text-xs text-white/60 border border-white/20 rounded-full px-3 py-1 hover:bg-white/10 transition"
            >
              Cancel
            </button>
          </div>
        )}

        {/* Options */}
        <div className="pb-10">
          {options.map(({ label, ms }) => {
            const isActive = sleepTimer.isActive && (
              ms === "end-of-track"
                ? sleepTimer.isEndOfTrack
                : sleepTimer.endTime !== null && Math.abs(sleepTimer.endTime - Date.now() - ms) < 2000
            );
            return (
              <button
                key={label}
                onClick={() => {
                  sleepTimer.set(ms);
                  forceUpdate(n => n + 1);
                  onClose();
                }}
                className={`w-full text-left px-5 py-4 text-base transition active:bg-white/10
                  ${isActive ? "text-primary font-semibold" : "text-white hover:bg-white/5"}`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function SongMenuSheet({ onClose, onOpenSleepTimer }: { onClose: () => void; onOpenSleepTimer: () => void }) {
  const { currentSong } = usePlayerStore();
  const { data: playlists } = useGetPlaylists();
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();
  const [showPlaylists, setShowPlaylists] = useState(false);
  const [added, setAdded] = useState<Set<number>>(new Set());

  const { mutate: addSong } = useAddSongToPlaylist({
    mutation: {
      onSuccess: (_, vars) => {
        setAdded(prev => new Set([...prev, vars.playlistId]));
        queryClient.invalidateQueries({ queryKey: [`/api/playlists/${vars.playlistId}`] });
        toast.success("Added to playlist");
      },
      onError: () => toast.error("Already in that playlist"),
    },
  });

  if (!currentSong) return null;

  const go = (path: string) => {
    onClose();
    navigate(path);
  };

  const menuItems = [
    {
      icon: Share2,
      label: "Share",
      action: () => { navigator.share?.({ title: currentSong.title, text: currentSong.artistName }).catch(() => {}); onClose(); },
    },
    {
      icon: PlusCircle,
      label: "Add to playlist",
      action: () => setShowPlaylists(v => !v),
      chevron: true,
    },
    {
      icon: ListMusic,
      label: "Add to Queue",
      action: () => { toast.success("Added to queue"); onClose(); },
    },
    {
      icon: Timer,
      label: "Sleep timer",
      action: () => { onClose(); onOpenSleepTimer(); },
    },
  ];

  return (
    <div className="fixed inset-0 z-[300] md:hidden" onClick={onClose}>
      <div className="absolute inset-0 bg-black/70" />
      <div
        className="absolute bottom-0 left-0 right-0 bg-[#121212] rounded-t-2xl overflow-hidden animate-in slide-in-from-bottom duration-200"
        onClick={e => e.stopPropagation()}
      >
        {/* Handle */}
        <div className="w-9 h-1 bg-white/20 rounded-full mx-auto mt-3 mb-0" />

        {/* Song info header */}
        <div className="flex items-center gap-3 px-4 py-4 border-b border-white/10">
          <img src={currentSong.coverUrl} alt={currentSong.title} className="w-12 h-12 rounded object-cover flex-shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-foreground truncate">{currentSong.title}</p>
            <p className="text-xs text-muted-foreground truncate">
              {currentSong.artistName} • {currentSong.albumTitle}
            </p>
          </div>
        </div>

        {/* Menu items */}
        <div className="overflow-y-auto max-h-[65vh] pb-8">
          {menuItems.map(({ icon: Icon, label, action, chevron }) => (
            <button
              key={label}
              onClick={action}
              className="w-full flex items-center gap-5 px-5 py-4 hover:bg-white/5 active:bg-white/10 transition text-left"
            >
              <Icon className="w-6 h-6 text-foreground flex-shrink-0" strokeWidth={1.75} />
              <span className="text-base text-foreground flex-1">{label}</span>
              {chevron && (
                <svg className="w-4 h-4 text-muted-foreground flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              )}
            </button>
          ))}

          {/* Add to playlist sub-list */}
          {showPlaylists && (
            <div className="border-t border-white/10 bg-white/5">
              <p className="px-5 py-3 text-xs font-bold text-muted-foreground uppercase tracking-widest">Choose a playlist</p>
              {playlists?.map(pl => (
                <button
                  key={pl.id}
                  onClick={() => { addSong({ playlistId: pl.id, data: { songId: currentSong.id } }); }}
                  className="w-full flex items-center gap-4 px-5 py-3 hover:bg-white/10 transition text-left"
                >
                  <img src={pl.coverUrl} alt={pl.name} className="w-10 h-10 rounded object-cover flex-shrink-0" />
                  <span className="text-sm font-medium text-foreground flex-1 truncate">{pl.name}</span>
                  {added.has(pl.id) && <CheckCircle2 className="w-5 h-5 text-primary flex-shrink-0" />}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function FullScreenPlayer({ onClose }: FullScreenPlayerProps) {
  const {
    currentSong, isPlaying, progress, duration,
    togglePlayPause, nextSong, prevSong, toggleShuffle, isShuffled,
    setProgress, repeatMode, toggleRepeat
  } = usePlayerStore();

  const [menuOpen, setMenuOpen] = useState(false);
  const [showSleepTimer, setShowSleepTimer] = useState(false);
  const [showDevicePicker, setShowDevicePicker] = useState(false);
  const deviceBtnRef = useRef<HTMLButtonElement>(null);
  const seekBarRef = useRef<HTMLDivElement>(null);
  const durationRef = useRef(duration);
  const isLocalRef = useRef(currentSong?.isLocal);

  useEffect(() => { durationRef.current = duration; }, [duration]);
  useEffect(() => { isLocalRef.current = currentSong?.isLocal; }, [currentSong?.isLocal]);

  // Attach non-passive touch listeners so we can preventDefault (stops page scroll while scrubbing)
  useEffect(() => {
    const el = seekBarRef.current;
    if (!el) return;

    const seek = (clientX: number) => {
      const rect = el.getBoundingClientRect();
      const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const newProgress = Math.round(pct * durationRef.current);
      setProgress(newProgress);
      if (isLocalRef.current) audioEngine.seek(newProgress);
    };

    const onTouchStart = (e: TouchEvent) => { e.preventDefault(); seek(e.touches[0].clientX); };
    const onTouchMove  = (e: TouchEvent) => { e.preventDefault(); seek(e.touches[0].clientX); };
    const onClick      = (e: MouseEvent) => seek(e.clientX);

    el.addEventListener("touchstart", onTouchStart, { passive: false });
    el.addEventListener("touchmove",  onTouchMove,  { passive: false });
    el.addEventListener("click",      onClick);

    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove",  onTouchMove);
      el.removeEventListener("click",      onClick);
    };
  }, []);

  if (!currentSong) return null;

  const progressPct = duration > 0 ? (progress / duration) * 100 : 0;
  const timeRemaining = duration - progress;

  return (
    <>
      <div className="fixed inset-0 z-[200] flex flex-col md:hidden overflow-hidden">
        {/* Blurred background from album art */}
        <div className="absolute inset-0">
          <img
            src={currentSong.coverUrl}
            alt=""
            className="w-full h-full object-cover scale-110"
            style={{ filter: "blur(40px) brightness(0.3)" }}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-black/50 to-black/80" />
        </div>

        <div className="relative flex flex-col h-full px-5 safe-area-pt" style={{ paddingTop: "env(safe-area-inset-top, 16px)" }}>

          {/* Top Bar */}
          <div className="flex items-center justify-between py-4 mt-2 flex-shrink-0">
            <button onClick={onClose} className="text-foreground p-2 -ml-2 hover:bg-white/10 rounded-full transition">
              <ChevronDown className="w-6 h-6" />
            </button>
            <div className="text-center min-w-0 flex-1 mx-4">
              <p className="text-[10px] text-white/60 uppercase tracking-widest font-semibold mb-0.5">Playing from playlist</p>
              <p className="text-sm font-bold text-foreground truncate">{currentSong.albumTitle}</p>
            </div>
            <button
              onClick={() => setMenuOpen(true)}
              className="text-foreground p-2 -mr-2 hover:bg-white/10 rounded-full transition"
            >
              <MoreHorizontal className="w-6 h-6" />
            </button>
          </div>

          {/* Album Art */}
          <div className="flex-1 flex items-center justify-center py-4">
            <div className={cn(
              "w-full aspect-square max-w-[320px] rounded-2xl shadow-2xl overflow-hidden transition-transform duration-300",
              isPlaying ? "scale-100" : "scale-90"
            )}>
              <img
                src={currentSong.coverUrl}
                alt={currentSong.title}
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* Song Info + Like/Save */}
          <div className="flex items-center justify-between mb-5 flex-shrink-0">
            <div className="flex-1 min-w-0">
              <h2 className="text-xl font-bold text-foreground truncate">{currentSong.title}</h2>
              <p className="text-base text-white/60 truncate mt-0.5">{currentSong.artistName}</p>
            </div>
            <div className="flex items-center gap-3 ml-4 flex-shrink-0">
              <button className="text-muted-foreground hover:text-foreground transition" title="Remove from this playlist">
                <X className="w-6 h-6" />
              </button>
              <button className="text-primary" title="Saved">
                <CheckCircle2 className="w-6 h-6 fill-primary" />
              </button>
            </div>
          </div>

          {/* Progress bar — large touch target, drag to seek */}
          <div className="mb-2 flex-shrink-0">
            <div
              ref={seekBarRef}
              className="relative h-10 flex items-center cursor-pointer"
              style={{ touchAction: "none" }}
            >
              <div className="w-full h-1.5 bg-white/25 rounded-full relative overflow-visible">
                <div
                  className="h-full bg-white rounded-full relative"
                  style={{ width: `${progressPct}%` }}
                >
                  <div className="absolute right-0 top-1/2 -translate-y-1/2 w-4 h-4 bg-white rounded-full translate-x-1/2 shadow-lg" />
                </div>
              </div>
            </div>
            <div className="flex justify-between text-xs text-white/50 -mt-1 font-mono tabular-nums">
              <span>{formatDuration(progress)}</span>
              <span>-{formatDuration(timeRemaining)}</span>
            </div>
          </div>

          {/* Main Controls */}
          <div className="flex items-center justify-between py-2 flex-shrink-0">
            <button
              onClick={toggleShuffle}
              className={cn("relative p-2", isShuffled ? "text-primary" : "text-white/60 hover:text-white")}
              title="Shuffle"
            >
              <Shuffle className="w-6 h-6" />
              {isShuffled && <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 bg-primary rounded-full" />}
            </button>

            <button onClick={prevSong} className="text-foreground p-2 active:scale-90 transition-transform">
              <SkipBack className="w-8 h-8 fill-current" />
            </button>

            <button
              onClick={togglePlayPause}
              className="w-16 h-16 bg-white text-black rounded-full flex items-center justify-center shadow-xl active:scale-95 transition-transform"
            >
              {isPlaying
                ? <Pause className="w-7 h-7 fill-current" />
                : <Play className="w-7 h-7 fill-current ml-1" />
              }
            </button>

            <button onClick={nextSong} className="text-foreground p-2 active:scale-90 transition-transform">
              <SkipForward className="w-8 h-8 fill-current" />
            </button>

            <button
              onClick={toggleRepeat}
              className={cn("relative p-2", repeatMode !== "off" ? "text-primary" : "text-white/60 hover:text-white")}
              title={repeatMode === "off" ? "Repeat" : repeatMode === "all" ? "Repeat one" : "Repeat off"}
            >
              {repeatMode === "one" ? <Repeat1 className="w-6 h-6" /> : <Repeat className="w-6 h-6" />}
              {repeatMode !== "off" && <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 bg-primary rounded-full" />}
            </button>
          </div>

          {/* Bottom Row */}
          <div className="flex items-center justify-between pb-8 pt-4 flex-shrink-0">
            <div className="relative">
              <button
                ref={deviceBtnRef}
                className={`transition p-2 ${showDevicePicker ? "text-primary" : "text-white/60 hover:text-white"}`}
                title="Connect to device"
                onClick={() => setShowDevicePicker(v => !v)}
              >
                <Cast className="w-6 h-6" />
              </button>
              {showDevicePicker && (
                <DevicePickerPopover
                  onClose={() => setShowDevicePicker(false)}
                  side="left"
                  triggerRef={deviceBtnRef}
                />
              )}
            </div>

            <button className="text-white/60 hover:text-white transition p-2" title="Share">
              <Share2 className="w-6 h-6" />
            </button>
          </div>
        </div>
      </div>

      {/* 3-dots menu bottom sheet */}
      {menuOpen && <SongMenuSheet onClose={() => setMenuOpen(false)} onOpenSleepTimer={() => setShowSleepTimer(true)} />}
      {showSleepTimer && <SleepTimerSheet onClose={() => setShowSleepTimer(false)} />}
    </>
  );
}
