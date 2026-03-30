import { useState, useRef } from "react";
import { Play, Pause, Wifi } from "lucide-react";
import { usePlayerStore } from "@/store/usePlayerStore";
import { useJamStore } from "@/store/useJamStore";
import { useJamActions } from "@/hooks/useSocial";
import DevicePickerPopover from "./DevicePickerPopover";

interface MiniPlayerProps {
  onExpand: () => void;
}

export default function MiniPlayer({ onExpand }: MiniPlayerProps) {
  const { currentSong, isPlaying, togglePlayPause, progress, duration } = usePlayerStore();
  const { jam, role, clearJam } = useJamStore();
  const { leaveJam } = useJamActions();
  const [showDevicePicker, setShowDevicePicker] = useState(false);
  const deviceBtnRef = useRef<HTMLButtonElement>(null);

  if (!currentSong) return null;

  const progressPct = duration > 0 ? (progress / duration) * 100 : 0;

  const handleLeaveJam = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!jam) return;
    await leaveJam(jam.id);
    clearJam();
  };

  return (
    <div className="flex md:hidden flex-col flex-shrink-0">
      {/* Jam indicator bar */}
      {jam && (
        <div className="flex items-center gap-2 px-3 py-1.5 bg-primary/10 border-t border-primary/20">
          <div className="w-2 h-2 rounded-full bg-primary animate-pulse flex-shrink-0" />
          <Wifi className="w-3 h-3 text-primary flex-shrink-0" />
          <span className="text-[11px] font-bold text-primary flex-1 truncate">
            {role === "host"
              ? `Your Jam · ${jam.members.length} listener${jam.members.length !== 1 ? "s" : ""}`
              : `Jamming with ${jam.host?.displayName || "someone"}`}
          </span>
          <button
            onClick={handleLeaveJam}
            className="text-[10px] font-bold text-red-400 border border-red-400/30 rounded-full px-2 py-0.5 hover:bg-red-400/10 transition flex-shrink-0"
          >
            {role === "host" ? "End" : "Leave"}
          </button>
        </div>
      )}

      {/* Mini player row */}
      <div
        className="relative flex items-center gap-3 px-3 py-2 bg-[#1a1a1a] border-t border-white/5 cursor-pointer"
        onClick={onExpand}
      >
        <div className="relative flex-shrink-0">
          <img
            src={currentSong.coverUrl}
            alt={currentSong.title}
            className="w-12 h-12 rounded-md object-cover"
          />
        </div>

        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-foreground truncate">{currentSong.title}</p>
          <p className="text-xs text-muted-foreground truncate">{currentSong.artistName}</p>
          <div className="mt-1.5 h-0.5 w-full bg-white/20 rounded-full overflow-hidden">
            <div
              className="h-full bg-white rounded-full transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-3 flex-shrink-0">
          {/* Connect to device button */}
          <div className="relative">
            <button
              ref={deviceBtnRef}
              className={`w-8 h-8 flex items-center justify-center transition ${showDevicePicker ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}
              onClick={(e) => { e.stopPropagation(); setShowDevicePicker(v => !v); }}
              aria-label="Connect to device"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.5">
                <rect x="5" y="2" width="14" height="20" rx="2" />
                <circle cx="12" cy="17" r="1" fill="currentColor" />
              </svg>
            </button>

            {showDevicePicker && (
              <DevicePickerPopover
                onClose={() => setShowDevicePicker(false)}
                side="right"
                triggerRef={deviceBtnRef}
              />
            )}
          </div>

          <button
            className="w-10 h-10 flex items-center justify-center text-foreground"
            onClick={(e) => { e.stopPropagation(); togglePlayPause(); }}
          >
            {isPlaying
              ? <Pause className="w-6 h-6 fill-current" />
              : <Play className="w-6 h-6 fill-current" />
            }
          </button>
        </div>
      </div>
    </div>
  );
}
