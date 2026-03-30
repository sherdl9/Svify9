import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import {
  Play, Pause, SkipBack, SkipForward, Shuffle, Repeat, Repeat1,
  Volume2, Volume1, VolumeX, Mic2, ListMusic, MonitorSpeaker,
  Plus, Wifi, X as XIcon
} from "lucide-react";
import { usePlayerStore } from "@/store/usePlayerStore";
import { useLocalMusicStore } from "@/store/useLocalMusicStore";
import { useJamStore } from "@/store/useJamStore";
import { useJamActions } from "@/hooks/useSocial";
import { audioEngine } from "@/lib/audioEngine";
import { Slider } from "@/components/ui/Slider";
import { formatDuration } from "@/lib/utils";
import { cn } from "@/lib/utils";
import QueuePanel from "./QueuePanel";
import AddToPlaylistPicker from "./AddToPlaylistPicker";
import DevicePickerPopover from "./DevicePickerPopover";

type Panel = "queue" | "lyrics" | "device" | "addPlaylist" | null;

function VolumeIcon({ vol }: { vol: number }) {
  if (vol === 0) return <VolumeX className="w-4 h-4" />;
  if (vol < 50) return <Volume1 className="w-4 h-4" />;
  return <Volume2 className="w-4 h-4" />;
}

export default function Player() {
  const {
    currentSong, isPlaying, volume, progress, duration,
    repeatMode, isShuffled, queue,
    togglePlayPause, setVolume, setProgress, syncProgress, nextSong, prevSong,
    toggleRepeat, toggleShuffle
  } = usePlayerStore();

  const getAudioBlobUrl = useLocalMusicStore(s => s.getAudioBlobUrl);

  const [openPanel, setOpenPanel] = useState<Panel>(null);
  const [prevVolume, setPrevVolume] = useState(80);
  const deviceBtnRef = useRef<HTMLDivElement>(null);
  const loadedLocalId = useRef<string | null>(null);
  const loadedJamUrl = useRef<string | null>(null);
  // Pending seek position to apply after a local song blob loads (session restore)
  const pendingLocalSeekRef = useRef<number>(0);

  // On first mount: if restoring a local song with saved progress, queue the seek
  useEffect(() => {
    const state = usePlayerStore.getState();
    if (state.currentSong?.isLocal && state.progress > 0) {
      pendingLocalSeekRef.current = state.progress;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Audio engine: sync play/pause for local songs and jam-shared audio ──
  const isJamAudio = !currentSong?.isLocal && !!(
    currentSong?.audioUrl?.startsWith("/api/jams/audio/") ||
    currentSong?.audioUrl?.startsWith("/api/jams/queue-audio/")
  );
  useEffect(() => {
    if (!currentSong?.isLocal && !isJamAudio) return;
    if (isPlaying) audioEngine.play(); else audioEngine.pause();
  }, [isPlaying, currentSong?.isLocal, isJamAudio]);

  // ── Audio engine: load local songs and jam-shared audio ─────────────────
  useEffect(() => {
    if (currentSong?.isLocal && currentSong.localSongId) {
      // Local song: load from IndexedDB blob
      if (loadedLocalId.current === currentSong.localSongId) return;
      loadedLocalId.current = currentSong.localSongId;
      loadedJamUrl.current = null;
      getAudioBlobUrl(currentSong.localSongId).then(url => {
        if (!url) return;
        audioEngine.setSrc(url);
        // Seek to restored session position if pending
        if (pendingLocalSeekRef.current > 0) {
          audioEngine.seekWhenReady(pendingLocalSeekRef.current);
          pendingLocalSeekRef.current = 0;
        }
        if (usePlayerStore.getState().isPlaying) audioEngine.play();
      });
    } else if (isJamAudio && currentSong?.audioUrl) {
      // Jam-shared audio: play directly from server URL
      if (loadedJamUrl.current === currentSong.audioUrl) return;
      loadedJamUrl.current = currentSong.audioUrl;
      loadedLocalId.current = null;
      audioEngine.setSrc(currentSong.audioUrl);
      if (usePlayerStore.getState().isPlaying) audioEngine.play();
    } else {
      // Neither local nor jam audio — stop the engine
      if (loadedLocalId.current || loadedJamUrl.current) {
        audioEngine.stop();
        loadedLocalId.current = null;
        loadedJamUrl.current = null;
      }
    }
  }, [currentSong?.id, currentSong?.isLocal, currentSong?.localSongId, currentSong?.audioUrl, isJamAudio, getAudioBlobUrl]);

  // ── Audio engine: listen to timeupdate + ended ───────────────────────────
  useEffect(() => {
    const offTime = audioEngine.on("timeupdate", () => {
      syncProgress(audioEngine.currentTime);
    });
    const offEnded = audioEngine.on("ended", () => {
      const state = usePlayerStore.getState();
      if (state.repeatMode === "one") {
        audioEngine.seek(0);
        audioEngine.play();
      } else {
        // When the host is in a Jam, useJamSync handles queue auto-advance.
        // Calling nextSong() here would push the wrong song to guests.
        const { jamId, role: jamRole } = useJamStore.getState();
        if (jamId && jamRole === "host") return;
        nextSong();
      }
    });
    return () => { offTime(); offEnded(); };
  }, [nextSong, syncProgress]);

  // ── Audio engine: volume sync ─────────────────────────────────────────────
  useEffect(() => { audioEngine.setVolume(volume); }, [volume]);

  // ── Cross-tab device transfer: seek after receiving song ─────────────────
  useEffect(() => {
    const handler = (e: Event) => {
      const { time } = (e as CustomEvent<{ time: number }>).detail;
      if (isFinite(time) && time > 0) {
        setProgress(time);
        audioEngine.seek(time);
      }
    };
    window.addEventListener("svify:seek", handler);
    return () => window.removeEventListener("svify:seek", handler);
  }, [setProgress]);

  // ── Simulated progress for API songs (not local, not jam audio) ─────────
  useEffect(() => {
    if (currentSong?.isLocal || isJamAudio) return;
    let interval: number;
    if (isPlaying && currentSong) {
      interval = window.setInterval(() => {
        usePlayerStore.setState((state) => {
          if (state.progress >= state.duration) {
            if (state.repeatMode === "one") return { progress: 0 };
            // When Jam host, let useJamSync handle advance via its subscriber
            const { jamId, role: jamRole } = useJamStore.getState();
            if (!(jamId && jamRole === "host")) nextSong();
            return state;
          }
          return { progress: state.progress + 1 };
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isPlaying, currentSong, nextSong, isJamAudio]);

  // ── Media Session API: lock screen / OS media controls ───────────────────
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;

    if (!currentSong) {
      navigator.mediaSession.metadata = null;
      return;
    }

    const artwork: MediaImage[] = [];
    if (currentSong.coverUrl) {
      const absUrl = currentSong.coverUrl.startsWith("http")
        ? currentSong.coverUrl
        : new URL(currentSong.coverUrl, window.location.origin).href;
      artwork.push({ src: absUrl, sizes: "512x512", type: "image/jpeg" });
    }

    navigator.mediaSession.metadata = new MediaMetadata({
      title: currentSong.title,
      artist: currentSong.artistName,
      album: currentSong.albumTitle,
      artwork,
    });

    navigator.mediaSession.playbackState = isPlaying ? "playing" : "paused";

    navigator.mediaSession.setActionHandler("play", () => {
      usePlayerStore.getState().togglePlayPause();
    });
    navigator.mediaSession.setActionHandler("pause", () => {
      usePlayerStore.getState().togglePlayPause();
    });
    navigator.mediaSession.setActionHandler("nexttrack", () => {
      usePlayerStore.getState().nextSong();
    });
    navigator.mediaSession.setActionHandler("previoustrack", () => {
      usePlayerStore.getState().prevSong();
    });
    navigator.mediaSession.setActionHandler("seekto", (details) => {
      if (details.seekTime != null) {
        usePlayerStore.getState().setProgress(details.seekTime);
        if (currentSong.isLocal) audioEngine.seek(details.seekTime);
      }
    });
  }, [currentSong, isPlaying]);

  const { jam, role } = useJamStore();
  const { leaveJam } = useJamActions();
  const { clearJam } = useJamStore();

  const togglePanel = (panel: Panel) =>
    setOpenPanel(prev => prev === panel ? null : panel);

  const handleMuteToggle = () => {
    if (volume === 0) setVolume(prevVolume > 0 ? prevVolume : 80);
    else { setPrevVolume(volume); setVolume(0); }
  };

  const handleSeek = (v: number) => {
    setProgress(v);
    if (currentSong?.isLocal || isJamAudio) audioEngine.seek(v);
  };

  if (!currentSong) {
    return (
      <div className="h-[90px] bg-black border-t border-border flex items-center px-4 relative z-50">
        <div className="flex-1" />
        <p className="text-muted-foreground text-xs uppercase tracking-widest font-semibold">No audio selected</p>
        <div className="flex-1" />
      </div>
    );
  }

  const handleLeaveJam = async () => {
    if (!jam) return;
    await leaveJam(jam.id);
    clearJam();
  };

  return (
    <>
      {/* Jam indicator bar */}
      {jam && (
        <div className="bg-primary/10 border-t border-primary/20 px-4 py-1.5 flex items-center gap-2 z-50">
          <div className="w-2 h-2 rounded-full bg-primary animate-pulse flex-shrink-0" />
          <Wifi className="w-3.5 h-3.5 text-primary flex-shrink-0" />
          <span className="text-xs font-bold text-primary">
            {role === "host"
              ? `Your Jam — ${jam.members.length} listener${jam.members.length !== 1 ? "s" : ""}`
              : `Jamming with ${jam.host?.displayName || "someone"}`}
          </span>
          {jam.members.length > 0 && (
            <div className="flex items-center gap-1 ml-1">
              {jam.members.slice(0, 3).map(m => (
                <div
                  key={m.id}
                  title={m.displayName}
                  className="w-5 h-5 rounded-full bg-primary flex items-center justify-center text-black text-[9px] font-bold overflow-hidden flex-shrink-0"
                >
                  {m.avatarUrl
                    ? <img src={m.avatarUrl} alt={m.displayName} className="w-full h-full object-cover" />
                    : m.displayName.charAt(0).toUpperCase()}
                </div>
              ))}
            </div>
          )}
          <div className="flex-1" />
          <button
            onClick={handleLeaveJam}
            className="text-[10px] font-bold text-red-400 hover:text-red-300 border border-red-400/30 rounded-full px-2 py-0.5 hover:bg-red-400/10 transition"
          >
            {role === "host" ? "End Jam" : "Leave Jam"}
          </button>
        </div>
      )}
      <div className="h-[90px] bg-black border-t border-border flex items-center px-4 relative z-50 justify-between select-none">
        {/* Left: Now Playing */}
        <div className="flex items-center gap-3 w-[30%] min-w-[180px]">
          <img
            src={currentSong.coverUrl}
            alt={currentSong.title}
            className="w-14 h-14 rounded shadow-md object-cover flex-shrink-0"
          />
          <div className="flex flex-col min-w-0 flex-1">
            {currentSong.isLocal ? (
              <span className="text-sm text-foreground font-medium truncate">{currentSong.title}</span>
            ) : (
              <Link href={`/album/${currentSong.albumId}`} className="text-sm text-foreground hover:underline font-medium truncate">
                {currentSong.title}
              </Link>
            )}
            {currentSong.isLocal ? (
              <span className="text-xs text-muted-foreground truncate">{currentSong.artistName}</span>
            ) : (
              <Link href={`/artist/${currentSong.artistId}`} className="text-xs text-muted-foreground hover:underline hover:text-foreground truncate">
                {currentSong.artistName}
              </Link>
            )}
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              onClick={() => togglePanel("addPlaylist")}
              className={cn("p-1.5 rounded-full hover:bg-white/10 transition", openPanel === "addPlaylist" ? "text-primary" : "text-muted-foreground hover:text-foreground")}
              title="Add to playlist"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Center: Controls */}
        <div className="flex flex-col items-center max-w-2xl w-[40%] px-4">
          <div className="flex items-center gap-5 mb-2">
            <button
              onClick={toggleShuffle}
              className={cn("relative transition", isShuffled ? "text-primary" : "text-muted-foreground hover:text-foreground")}
              title="Shuffle"
            >
              <Shuffle className="w-4 h-4" />
              {isShuffled && <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-1 h-1 bg-primary rounded-full" />}
            </button>

            <button onClick={prevSong} className="text-muted-foreground hover:text-foreground transition" title="Previous">
              <SkipBack className="w-5 h-5 fill-current" />
            </button>

            <button
              onClick={togglePlayPause}
              className="w-8 h-8 flex items-center justify-center bg-white text-black rounded-full hover:scale-105 hover:bg-gray-200 transition-all shadow-md"
              title={isPlaying ? "Pause" : "Play"}
            >
              {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
            </button>

            <button onClick={nextSong} className="text-muted-foreground hover:text-foreground transition" title="Next">
              <SkipForward className="w-5 h-5 fill-current" />
            </button>

            <button
              onClick={toggleRepeat}
              className={cn("relative transition", repeatMode !== "off" ? "text-primary" : "text-muted-foreground hover:text-foreground")}
              title={repeatMode === "off" ? "Enable repeat" : repeatMode === "all" ? "Enable repeat one" : "Disable repeat"}
            >
              {repeatMode === "one" ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
              {repeatMode !== "off" && <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-1 h-1 bg-primary rounded-full" />}
            </button>
          </div>

          {/* Progress bar */}
          <div className="flex items-center w-full gap-2 text-xs text-muted-foreground font-mono">
            <span className="w-10 text-right tabular-nums">{formatDuration(progress)}</span>
            <Slider value={progress} max={duration} onValueChange={handleSeek} className="flex-1" />
            <span className="w-10 tabular-nums">{formatDuration(duration)}</span>
          </div>
        </div>

        {/* Right: Actions & Volume */}
        <div className="flex items-center justify-end gap-1 w-[30%] min-w-[200px]">
          <button
            onClick={() => togglePanel("lyrics")}
            className={cn("p-2 rounded-full hover:bg-white/10 transition", openPanel === "lyrics" ? "text-primary" : "text-muted-foreground hover:text-foreground")}
            title="Lyrics"
          >
            <Mic2 className="w-4 h-4" />
          </button>

          <button
            onClick={() => togglePanel("queue")}
            className={cn("p-2 rounded-full hover:bg-white/10 transition", openPanel === "queue" ? "text-primary" : "text-muted-foreground hover:text-foreground")}
            title="Queue"
          >
            <ListMusic className="w-4 h-4" />
          </button>

          <div className="relative" ref={deviceBtnRef}>
            <button
              onClick={() => togglePanel("device")}
              className={cn("p-2 rounded-full hover:bg-white/10 transition", openPanel === "device" ? "text-primary" : "text-muted-foreground hover:text-foreground")}
              title="Connect to a device"
            >
              <MonitorSpeaker className="w-4 h-4" />
            </button>
            {openPanel === "device" && (
              <DevicePickerPopover onClose={() => setOpenPanel(null)} triggerRef={deviceBtnRef} />
            )}
          </div>

          <div className="flex items-center gap-1.5 w-28 ml-1">
            <button
              onClick={handleMuteToggle}
              className="p-1 text-muted-foreground hover:text-foreground transition flex-shrink-0"
              title={volume === 0 ? "Unmute" : "Mute"}
            >
              <VolumeIcon vol={volume} />
            </button>
            <Slider
              value={volume}
              max={100}
              onValueChange={(v) => { setVolume(v); if (v > 0) setPrevVolume(v); }}
              className="flex-1"
            />
          </div>

        </div>
      </div>

      <QueuePanel open={openPanel === "queue"} onClose={() => setOpenPanel(null)} />

      {openPanel === "lyrics" && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpenPanel(null)} />
          <div className="fixed right-0 top-0 bottom-[90px] z-50 w-[340px] bg-[#121212] border-l border-white/10 flex flex-col shadow-2xl">
            <div className="flex items-center justify-between px-6 py-5 border-b border-white/10 flex-shrink-0">
              <div>
                <h2 className="text-xl font-bold">Lyrics</h2>
                {currentSong && (
                  <p className="text-xs text-muted-foreground mt-0.5 truncate max-w-[220px]">
                    {currentSong.title} · {currentSong.artistName}
                  </p>
                )}
              </div>
              <button onClick={() => setOpenPanel(null)} className="p-1.5 hover:bg-white/10 rounded-full transition text-muted-foreground hover:text-foreground">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            {currentSong?.lyrics ? (
              <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6 scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent">
                {currentSong.lyrics.split("\n\n").map((verse, vi) => (
                  <div key={vi} className="space-y-1">
                    {verse.split("\n").map((line, li) => (
                      <p
                        key={li}
                        className={`text-sm leading-relaxed ${line.trim() === "" ? "h-2" : "text-foreground/90"}`}
                      >
                        {line || "\u00A0"}
                      </p>
                    ))}
                  </div>
                ))}
                <div className="h-8" />
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center px-8 py-12 text-center gap-4">
                <Mic2 className="w-12 h-12 text-muted-foreground/20" />
                <p className="text-base font-semibold text-foreground">{currentSong?.title}</p>
                <p className="text-sm text-muted-foreground">
                  {currentSong?.isLocal
                    ? "Lyrics aren't available for local songs."
                    : "Lyrics aren't available for this song yet."}
                </p>
              </div>
            )}
          </div>
        </>
      )}

      {openPanel === "addPlaylist" && currentSong && (
        <AddToPlaylistPicker
          songId={currentSong.id as number}
          songTitle={currentSong.title}
          onClose={() => setOpenPanel(null)}
        />
      )}
    </>
  );
}
