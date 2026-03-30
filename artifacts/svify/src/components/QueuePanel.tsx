import { X, Music } from "lucide-react";
import { usePlayerStore } from "@/store/usePlayerStore";
import { cn } from "@/lib/utils";
import { formatDuration } from "@/lib/utils";

interface QueuePanelProps {
  open: boolean;
  onClose: () => void;
}

export default function QueuePanel({ open, onClose }: QueuePanelProps) {
  const { currentSong, queue, playSong, removeFromQueue } = usePlayerStore();

  const currentIndex = queue.findIndex(s => s.id === currentSong?.id);
  const upNext = currentIndex >= 0 ? queue.slice(currentIndex + 1) : [];

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-40" onClick={onClose} />
      )}
      <div
        className={cn(
          "fixed right-0 top-0 bottom-[90px] z-50 w-[340px] bg-[#121212] border-l border-white/10 flex flex-col shadow-2xl transition-transform duration-300",
          open ? "translate-x-0" : "translate-x-full"
        )}
      >
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/10 flex-shrink-0">
          <h2 className="text-xl font-bold text-foreground">Queue</h2>
          <button onClick={onClose} className="p-1.5 hover:bg-white/10 rounded-full transition text-muted-foreground hover:text-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto py-4">
          {currentSong && (
            <div className="px-4 mb-5">
              <p className="text-xs font-bold text-foreground uppercase tracking-widest mb-3">Now playing</p>
              <div className="flex items-center gap-3 px-2 py-2 bg-white/5 rounded-lg">
                <img src={currentSong.coverUrl} alt={currentSong.title} className="w-10 h-10 rounded object-cover flex-shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-primary truncate">{currentSong.title}</p>
                  <p className="text-xs text-muted-foreground truncate">{currentSong.artistName}</p>
                </div>
                <span className="text-xs text-muted-foreground flex-shrink-0">{formatDuration(currentSong.duration)}</span>
              </div>
            </div>
          )}

          {upNext.length > 0 ? (
            <div className="px-4">
              <p className="text-xs font-bold text-foreground uppercase tracking-widest mb-3">Next up</p>
              <div className="space-y-0.5">
                {upNext.map((song, i) => (
                  <div
                    key={`${song.id}-${i}`}
                    className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-white/10 transition group"
                  >
                    <button
                      onClick={() => playSong(song, queue)}
                      className="flex items-center gap-3 flex-1 min-w-0 text-left"
                    >
                      <img src={song.coverUrl} alt={song.title} className="w-10 h-10 rounded object-cover flex-shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-foreground truncate group-hover:text-primary transition">{song.title}</p>
                        <p className="text-xs text-muted-foreground truncate">{song.artistName}</p>
                      </div>
                    </button>
                    <span className="text-xs text-muted-foreground flex-shrink-0 group-hover:hidden">{formatDuration(song.duration)}</span>
                    <button
                      onClick={() => removeFromQueue(song.id)}
                      className="hidden group-hover:flex items-center justify-center w-6 h-6 rounded-full hover:bg-white/20 text-muted-foreground hover:text-foreground transition flex-shrink-0"
                      title="Remove from queue"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-12 text-center px-6">
              <Music className="w-10 h-10 text-muted-foreground/30 mb-3" />
              <p className="text-sm font-semibold text-foreground mb-1">The queue is empty</p>
              <p className="text-xs text-muted-foreground">Play a playlist to fill it up</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
