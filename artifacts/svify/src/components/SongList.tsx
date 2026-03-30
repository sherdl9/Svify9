import { useState } from "react";
import { Play, Pause, MoreHorizontal, Clock, GripVertical, ListEnd } from "lucide-react";
import type { Song } from "@workspace/api-client-react";
import { usePlayerStore, apiSongToPlayable } from "@/store/usePlayerStore";
import { formatDuration } from "@/lib/utils";
import { useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";

interface SongListProps {
  songs: Song[];
}

function DraggableSongRow({ song, index, songs, menuOpenId, setMenuOpenId }: {
  song: Song;
  index: number;
  songs: Song[];
  menuOpenId: number | null;
  setMenuOpenId: (id: number | null) => void;
}) {
  const { currentSong, isPlaying, playSong, togglePlayPause, addToQueue } = usePlayerStore();
  const isCurrent = currentSong?.id === song.id;
  const isMenuOpen = menuOpenId === song.id;

  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `song-${song.id}`,
    data: {
      kind: "song",
      id: song.id,
      title: song.title,
      coverUrl: song.coverUrl,
      artistName: song.artistName,
    },
  });

  const style = transform
    ? { transform: CSS.Translate.toString(transform) }
    : undefined;

  const handleAddToQueue = (e: React.MouseEvent) => {
    e.stopPropagation();
    addToQueue(apiSongToPlayable(song));
    setMenuOpenId(null);
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group ${isDragging ? "opacity-40 z-50" : ""}`}
    >
      {/* Desktop row */}
      <div
        className={`hidden md:grid grid-cols-[20px_16px_minmax(120px,4fr)_minmax(120px,2fr)_minmax(120px,2fr)_minmax(120px,1fr)] gap-3 px-2 py-2 rounded-md hover:bg-white/10 items-center transition-colors ${isCurrent ? "bg-white/5" : ""}`}
        onDoubleClick={() => playSong(song, songs)}
      >
        {/* Drag handle */}
        <div
          {...attributes}
          {...listeners}
          className="hidden md:flex items-center justify-center cursor-grab active:cursor-grabbing text-muted-foreground/40 hover:text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity touch-none select-none"
          title="Drag to a playlist"
        >
          <GripVertical className="w-4 h-4" />
        </div>

        {/* Track number / play button */}
        <div className="relative flex justify-center text-muted-foreground text-sm group-hover:text-foreground w-4">
          <span className={`block group-hover:hidden ${isCurrent ? "text-primary" : ""}`}>
            {isCurrent && isPlaying
              ? <img src="https://open.spotifycdn.com/cdn/images/equaliser-animated-green.f5eb96f2.gif" alt="playing" className="w-3 h-3 opacity-80" />
              : index + 1}
          </span>
          <button
            onClick={() => isCurrent ? togglePlayPause() : playSong(song, songs)}
            className={`hidden group-hover:flex items-center justify-center absolute inset-0 ${isCurrent ? "text-primary" : "text-foreground"}`}
          >
            {isCurrent && isPlaying
              ? <Pause className="w-4 h-4 fill-current" />
              : <Play className="w-4 h-4 fill-current" />}
          </button>
        </div>

        {/* Title + artist */}
        <div className="flex items-center gap-3 overflow-hidden">
          <img src={song.coverUrl} className="w-10 h-10 object-cover rounded" alt={song.title} />
          <div className="flex flex-col truncate">
            <span className={`truncate font-medium hover:underline cursor-pointer ${isCurrent ? "text-primary" : "text-foreground"}`}>
              {song.title}
            </span>
            <span className="truncate text-sm text-muted-foreground hover:text-foreground hover:underline cursor-pointer">
              {song.artistName}
            </span>
          </div>
        </div>

        <div className="text-sm text-muted-foreground hover:text-foreground hover:underline cursor-pointer truncate">{song.albumTitle}</div>
        <div className="text-sm text-muted-foreground truncate">2 days ago</div>

        <div className="flex items-center justify-end gap-4 text-sm text-muted-foreground pr-4">
          <span className="w-10 text-right">{formatDuration(song.duration)}</span>

          {/* Three-dot menu */}
          <div className="relative">
            <button
              onClick={e => { e.stopPropagation(); setMenuOpenId(isMenuOpen ? null : song.id); }}
              className="opacity-0 group-hover:opacity-100 hover:text-foreground transition-opacity focus:outline-none focus-visible:outline-none"
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>
            {isMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={e => { e.stopPropagation(); setMenuOpenId(null); }} />
                <div className="absolute right-0 bottom-full mb-1 z-50 bg-[#282828] rounded-lg shadow-xl border border-white/10 py-1 w-48">
                  <button
                    onClick={handleAddToQueue}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-foreground hover:bg-white/10 transition text-left"
                  >
                    <ListEnd className="w-4 h-4 flex-shrink-0" />
                    Add to queue
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Mobile row */}
      <div className="md:hidden flex items-center gap-3 w-full px-2 py-2 rounded-md transition-colors text-left">
        <button
          className={`flex items-center gap-3 flex-1 min-w-0 active:bg-white/10 rounded-md ${isCurrent ? "bg-white/5" : ""}`}
          onClick={() => isCurrent ? togglePlayPause() : playSong(song, songs)}
        >
          <div className="relative flex-shrink-0">
            <img src={song.coverUrl} className="w-12 h-12 object-cover rounded" alt={song.title} />
            {isCurrent && isPlaying && (
              <div className="absolute inset-0 bg-black/40 rounded flex items-center justify-center">
                <div className="w-2 h-2 bg-primary rounded-full animate-pulse" />
              </div>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className={`text-sm font-medium truncate ${isCurrent ? "text-primary" : "text-foreground"}`}>{song.title}</p>
            <p className="text-xs text-muted-foreground truncate">{song.artistName}</p>
          </div>
        </button>
        {/* Mobile three-dot menu */}
        <div className="relative flex-shrink-0">
          <button
            onClick={e => { e.stopPropagation(); setMenuOpenId(isMenuOpen ? null : song.id); }}
            className="p-1 text-muted-foreground hover:text-foreground focus:outline-none"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
          {isMenuOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={e => { e.stopPropagation(); setMenuOpenId(null); }} />
              <div className="absolute right-0 bottom-full mb-1 z-50 bg-[#282828] rounded-lg shadow-xl border border-white/10 py-1 w-48">
                <button
                  onClick={handleAddToQueue}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-foreground hover:bg-white/10 transition text-left"
                >
                  <ListEnd className="w-4 h-4 flex-shrink-0" />
                  Add to queue
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function SongList({ songs }: SongListProps) {
  const [menuOpenId, setMenuOpenId] = useState<number | null>(null);

  return (
    <div className="w-full flex flex-col mb-10">
      {/* Desktop header row */}
      <div className="hidden md:grid grid-cols-[20px_16px_minmax(120px,4fr)_minmax(120px,2fr)_minmax(120px,2fr)_minmax(120px,1fr)] gap-3 px-2 py-2 text-xs text-muted-foreground border-b border-white/10 uppercase tracking-widest font-semibold mb-2 sticky top-16 bg-card/95 backdrop-blur-sm z-30">
        <span />
        <span className="text-center">#</span>
        <span>Title</span>
        <span>Album</span>
        <span>Date added</span>
        <span className="flex justify-end pr-8"><Clock className="w-4 h-4" /></span>
      </div>

      {songs.map((song, index) => (
        <DraggableSongRow
          key={song.id}
          song={song}
          index={index}
          songs={songs}
          menuOpenId={menuOpenId}
          setMenuOpenId={setMenuOpenId}
        />
      ))}
    </div>
  );
}
