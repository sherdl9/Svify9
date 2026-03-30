import { Play, Pause, Trash2, Music2, MoreHorizontal, ListPlus, ListEnd } from "lucide-react";
import { useLocalMusicStore } from "@/store/useLocalMusicStore";
import { usePlayerStore, localSongToPlayable } from "@/store/usePlayerStore";
import { formatDuration } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { useState } from "react";
import LocalAddToPlaylistPicker from "./LocalAddToPlaylistPicker";

interface LocalSongsListProps {
  filterQuery?: string;
}

export default function LocalSongsList({ filterQuery = "" }: LocalSongsListProps) {
  const { songs, removeSong } = useLocalMusicStore();
  const { currentSong, isPlaying, playSong, togglePlayPause, addToQueue } = usePlayerStore();
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [playlistPickerId, setPlaylistPickerId] = useState<string | null>(null);

  const filtered = filterQuery
    ? songs.filter(s =>
        s.title.toLowerCase().includes(filterQuery.toLowerCase()) ||
        s.artistName.toLowerCase().includes(filterQuery.toLowerCase()) ||
        s.albumTitle.toLowerCase().includes(filterQuery.toLowerCase())
      )
    : songs;

  if (filtered.length === 0) return null;

  const handlePlay = (songId: string) => {
    const song = songs.find(s => s.id === songId);
    if (!song) return;
    const playable = localSongToPlayable(song);
    const isCurrent = currentSong?.id === playable.id;

    if (isCurrent) {
      togglePlayPause();
    } else {
      const queue = songs.map(localSongToPlayable);
      playSong(playable, queue);
    }
  };

  const handleDelete = async (id: string) => {
    setMenuOpenId(null);
    await removeSong(id);
  };

  return (
    <div className="mt-6">
      {/* Desktop list */}
      <div className="hidden md:block">
        {/* Header row */}
        <div className="grid grid-cols-[16px_1fr_1fr_80px_40px] gap-3 px-4 pb-2 border-b border-white/5 text-xs text-muted-foreground uppercase tracking-wider font-semibold">
          <span>#</span>
          <span>Title</span>
          <span>Album</span>
          <span className="text-right">Duration</span>
          <span />
        </div>

        {filtered.map((song, index) => {
          const isCurrent = currentSong?.id === song.id;
          return (
            <div
              key={song.id}
              className={cn(
                "group grid grid-cols-[16px_1fr_1fr_80px_40px] gap-3 px-4 py-2.5 items-center rounded-md hover:bg-white/5 cursor-pointer transition",
                isCurrent && "bg-white/5"
              )}
              onDoubleClick={() => handlePlay(song.id)}
            >
              {/* Index / Play */}
              <div className="relative w-4 flex items-center justify-center">
                <span className={cn(
                  "text-sm tabular-nums group-hover:hidden",
                  isCurrent ? "text-primary" : "text-muted-foreground"
                )}>
                  {index + 1}
                </span>
                <button
                  onClick={() => handlePlay(song.id)}
                  className="hidden group-hover:flex items-center justify-center text-foreground"
                >
                  {isCurrent && isPlaying
                    ? <Pause className="w-3.5 h-3.5 fill-current" />
                    : <Play className="w-3.5 h-3.5 fill-current" />}
                </button>
              </div>

              {/* Title + Artist */}
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative w-10 h-10 flex-shrink-0 rounded overflow-hidden">
                  <img src={song.coverDataUrl} alt={song.title} className="w-full h-full object-cover" />
                  {isCurrent && isPlaying && (
                    <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                      <div className="flex gap-0.5 items-end h-3">
                        {[1, 2, 3].map(i => (
                          <div key={i} className="w-0.5 bg-primary rounded-full animate-pulse" style={{ height: `${8 + (i % 3) * 4}px`, animationDelay: `${i * 0.15}s` }} />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <p className={cn("text-sm font-medium truncate", isCurrent ? "text-primary" : "text-foreground")}>
                    {song.title}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">{song.artistName}</p>
                </div>
              </div>

              {/* Album */}
              <span className="text-sm text-muted-foreground truncate">{song.albumTitle}</span>

              {/* Duration */}
              <span className="text-sm text-muted-foreground text-right tabular-nums font-mono">
                {formatDuration(song.duration)}
              </span>

              {/* Actions */}
              <div className="relative flex items-center justify-center">
                <button
                  onClick={(e) => { e.stopPropagation(); setMenuOpenId(menuOpenId === song.id ? null : song.id); }}
                  className="p-1 rounded-full text-muted-foreground hover:text-foreground hover:bg-white/10 transition opacity-0 group-hover:opacity-100"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
                {menuOpenId === song.id && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setMenuOpenId(null)} />
                    <div className="absolute right-0 bottom-full mb-1 z-50 bg-[#282828] rounded-lg shadow-xl border border-white/10 py-1 w-48">
                      <button
                        onClick={() => { addToQueue(localSongToPlayable(song)); setMenuOpenId(null); }}
                        className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-foreground hover:bg-white/10 transition text-left"
                      >
                        <ListEnd className="w-4 h-4" /> Add to queue
                      </button>
                      <button
                        onClick={() => { setMenuOpenId(null); setPlaylistPickerId(song.id); }}
                        className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-foreground hover:bg-white/10 transition text-left"
                      >
                        <ListPlus className="w-4 h-4" /> Add to playlist
                      </button>
                      <button
                        onClick={() => handleDelete(song.id)}
                        className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-red-400 hover:bg-white/10 transition text-left"
                      >
                        <Trash2 className="w-4 h-4" /> Remove
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Mobile list */}
      <div className="md:hidden">
        {filtered.map((song) => {
          const isCurrent = currentSong?.id === song.id;
          return (
            <div
              key={song.id}
              className={cn(
                "flex items-center gap-3 px-4 py-3 active:bg-white/5 transition",
                isCurrent && "bg-white/5"
              )}
              onClick={() => handlePlay(song.id)}
            >
              <div className="relative w-12 h-12 rounded flex-shrink-0 overflow-hidden">
                {song.coverDataUrl !== "data:image/svg+xml,%3C..." ? (
                  <img src={song.coverDataUrl} alt={song.title} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full bg-[#282828] flex items-center justify-center">
                    <Music2 className="w-5 h-5 text-muted-foreground" />
                  </div>
                )}
                {isCurrent && isPlaying && (
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                    <div className="flex gap-0.5 items-end h-3">
                      {[1, 2, 3].map(i => (
                        <div key={i} className="w-0.5 bg-primary rounded-full animate-pulse" style={{ height: `${8 + (i % 3) * 4}px`, animationDelay: `${i * 0.15}s` }} />
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <p className={cn("text-base font-medium truncate", isCurrent ? "text-primary" : "text-foreground")}>
                  {song.title}
                </p>
                <p className="text-sm text-muted-foreground truncate">
                  {song.artistName} · {song.albumTitle}
                </p>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                <span className="text-xs text-muted-foreground tabular-nums">{formatDuration(song.duration)}</span>
                <button
                  onClick={e => { e.stopPropagation(); setMenuOpenId(menuOpenId === song.id ? null : song.id); }}
                  className="p-2 text-muted-foreground hover:text-foreground transition"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
              </div>

              {menuOpenId === song.id && (
                <>
                  <div className="fixed inset-0 z-40" onClick={e => { e.stopPropagation(); setMenuOpenId(null); }} />
                  <div className="absolute right-4 z-50 bg-[#282828] rounded-lg shadow-xl border border-white/10 py-1 w-48 mt-12">
                    <button
                      onClick={e => { e.stopPropagation(); addToQueue(localSongToPlayable(song)); setMenuOpenId(null); }}
                      className="w-full flex items-center gap-2 px-4 py-3 text-sm text-foreground hover:bg-white/10 transition text-left"
                    >
                      <ListEnd className="w-4 h-4" /> Add to queue
                    </button>
                    <button
                      onClick={e => { e.stopPropagation(); setMenuOpenId(null); setPlaylistPickerId(song.id); }}
                      className="w-full flex items-center gap-2 px-4 py-3 text-sm text-foreground hover:bg-white/10 transition text-left"
                    >
                      <ListPlus className="w-4 h-4" /> Add to playlist
                    </button>
                    <button
                      onClick={e => { e.stopPropagation(); handleDelete(song.id); }}
                      className="w-full flex items-center gap-2 px-4 py-3 text-sm text-red-400 hover:bg-white/10 transition text-left"
                    >
                      <Trash2 className="w-4 h-4" /> Remove
                    </button>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Playlist picker modal */}
      {playlistPickerId && (() => {
        const song = songs.find(s => s.id === playlistPickerId);
        return song ? (
          <LocalAddToPlaylistPicker
            localSongId={playlistPickerId}
            songTitle={song.title}
            onClose={() => setPlaylistPickerId(null)}
          />
        ) : null;
      })()}
    </div>
  );
}
