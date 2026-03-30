import { useState, useEffect, useRef } from "react";
import TopBar from "@/components/TopBar";
import SongList from "@/components/SongList";
import AddSongsModal from "@/components/AddSongsModal";
import EditPlaylistModal from "@/components/EditPlaylistModal";
import { Play, Pause, Clock, Search as SearchIcon, X, ListPlus, Trash2, Music2, Pencil, MoreHorizontal, ListEnd } from "lucide-react";
import { useParams, useLocation } from "wouter";
import { useGetPlaylist, useRemoveSongFromPlaylist, useDeletePlaylist } from "@workspace/api-client-react";
import type { Song } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { usePlayerStore, localSongToPlayable, apiSongToPlayable } from "@/store/usePlayerStore";
import { useLocalMusicStore } from "@/store/useLocalMusicStore";
import { useAuthStore } from "@/store/useAuthStore";
import { getLocalSongIdsForPlaylist, removeLocalSongFromPlaylist } from "@/lib/localMusicDB";
import { formatDuration } from "@/lib/utils";
import { cn } from "@/lib/utils";

export default function PlaylistDetail() {
  const { id } = useParams();
  const [, navigate] = useLocation();
  const playlistId = parseInt(id || "1", 10);
  const { data: playlist, isLoading, error } = useGetPlaylist(playlistId);
  const { isPlaying, currentSong } = usePlayerStore();
  const queryClient = useQueryClient();
  const { profile, user } = useAuthStore();

  const [addSongsOpen, setAddSongsOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [playlistSearch, setPlaylistSearch] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const openSearch = () => {
    setSearchOpen(true);
    setTimeout(() => searchInputRef.current?.focus(), 50);
  };
  const closeSearch = () => {
    setSearchOpen(false);
    setPlaylistSearch("");
  };

  useEffect(() => {
    if (!searchOpen) return;
    const handleMouseDown = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        closeSearch();
      }
    };
    document.addEventListener("mousedown", handleMouseDown);
    return () => document.removeEventListener("mousedown", handleMouseDown);
  }, [searchOpen]);

  const displayName = profile?.displayName || user?.displayName || "Svify";
  const avatarUrl = profile?.avatarUrl || null;

  // Local songs in this playlist
  const { songs: allLocalSongs, load: loadLocalSongs } = useLocalMusicStore();
  const [localSongIds, setLocalSongIds] = useState<string[]>([]);
  const [localSongVersion, setLocalSongVersion] = useState(0);

  useEffect(() => { loadLocalSongs(); }, [loadLocalSongs]);

  useEffect(() => {
    getLocalSongIdsForPlaylist(playlistId).then(setLocalSongIds);
  }, [playlistId, localSongVersion]);

  const localSongsInPlaylist = localSongIds
    .map(id => allLocalSongs.find(s => s.id === id))
    .filter((s): s is NonNullable<typeof s> => !!s);

  const handleRemoveLocalSong = async (localSongId: string) => {
    await removeLocalSongFromPlaylist(localSongId, playlistId);
    setLocalSongVersion(v => v + 1);
  };

  const { mutate: removeSong } = useRemoveSongFromPlaylist({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: [`/api/playlists/${playlistId}`] });
        queryClient.invalidateQueries({ queryKey: ["/api/playlists"] });
      },
    },
  });

  const { mutate: deletePlaylist, isPending: isDeleting } = useDeletePlaylist({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["/api/playlists"] });
        navigate("/");
      },
    },
  });

  if (isLoading) {
    return (
      <>
        <TopBar transparent />
        <div className="p-8 animate-pulse">
           <div className="flex gap-6 items-end mb-8">
             <div className="w-56 h-56 bg-white/10 rounded shadow-2xl" />
             <div className="flex flex-col gap-4 w-full">
               <div className="h-4 w-24 bg-white/10 rounded" />
               <div className="h-16 w-3/4 bg-white/10 rounded" />
               <div className="h-4 w-1/2 bg-white/10 rounded" />
             </div>
           </div>
        </div>
      </>
    );
  }

  if (error || !playlist) {
    return (
      <>
        <TopBar />
        <div className="flex-1 flex items-center justify-center flex-col text-center">
          <h1 className="text-4xl font-bold mb-4">Playlist not found</h1>
          <p className="text-muted-foreground">We couldn't find the playlist you were looking for.</p>
        </div>
      </>
    );
  }

  const isPlayingThis = currentSong?.albumId === playlist.id;
  const existingSongIds = playlist.songs?.map(s => s.id) ?? [];

  const searchQ = playlistSearch.toLowerCase();
  const filteredApiSongs = (playlist.songs ?? []).filter(s =>
    !searchQ ||
    s.title.toLowerCase().includes(searchQ) ||
    s.artistName.toLowerCase().includes(searchQ) ||
    s.albumTitle.toLowerCase().includes(searchQ)
  );
  const filteredLocalSongs = localSongsInPlaylist.filter(s =>
    !searchQ ||
    s.title.toLowerCase().includes(searchQ) ||
    s.artistName.toLowerCase().includes(searchQ) ||
    s.albumTitle.toLowerCase().includes(searchQ)
  );

  return (
    <>
      <div className="absolute top-0 left-0 w-full h-[400px] bg-gradient-to-b from-blue-900 via-card/90 to-card -z-10 pointer-events-none transition-colors duration-1000" />
      
      <div className="hidden md:block"><TopBar transparent /></div>

      <div className="px-4 md:px-6 flex flex-col pt-2 md:pt-4">
        {/* Mobile: stacked header */}
        <div className="flex flex-col md:hidden items-center text-center gap-4 mb-6 pt-4">
          <button
            onClick={() => setEditModalOpen(true)}
            className="relative w-48 h-48 shadow-2xl rounded-md overflow-hidden group flex-shrink-0"
          >
            <img src={playlist.coverUrl} alt={playlist.name} className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center gap-2 opacity-0 group-hover:opacity-100 group-active:opacity-100 transition">
              <Pencil className="w-8 h-8 text-white" />
              <span className="text-sm font-semibold text-white">Choose photo</span>
            </div>
          </button>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">{playlist.isPublic ? "Public Playlist" : "Private Playlist"}</p>
            <h1 className="text-3xl font-extrabold tracking-tight mb-1">{playlist.name}</h1>
            <p className="text-sm text-muted-foreground">{playlist.description}</p>
            <button
              onClick={() => navigate("/profile")}
              className="flex items-center gap-1.5 justify-center text-sm mt-1 font-semibold hover:underline cursor-pointer mx-auto"
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt={displayName} className="w-5 h-5 rounded-full object-cover" />
              ) : (
                <div className="w-5 h-5 rounded-full bg-primary flex items-center justify-center text-[10px] font-bold text-black">
                  {displayName.charAt(0).toUpperCase()}
                </div>
              )}
              {displayName}
              <span className="font-normal text-muted-foreground">• {playlist.songCount} songs</span>
            </button>
          </div>
        </div>

        {/* Desktop: side-by-side header */}
        <div className="hidden md:flex items-end gap-6 mb-8 px-2">
          <button
            onClick={() => setEditModalOpen(true)}
            className="relative w-56 h-56 shadow-2xl rounded-sm overflow-hidden group flex-shrink-0"
          >
            <img src={playlist.coverUrl} alt={playlist.name} className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center gap-2 opacity-0 group-hover:opacity-100 transition">
              <Pencil className="w-10 h-10 text-white" />
              <span className="text-sm font-semibold text-white">Choose photo</span>
            </div>
          </button>
          <div className="flex flex-col gap-2 pb-1">
            <span className="text-sm font-bold uppercase tracking-wider">{playlist.isPublic ? "Public Playlist" : "Private Playlist"}</span>
            <h1 className="text-7xl font-extrabold tracking-tighter mb-2 break-words">{playlist.name}</h1>
            <p className="text-sm text-white/70">{playlist.description}</p>
            <div className="flex items-center gap-1 text-sm text-white/90 mt-1 font-medium">
              <button
                onClick={() => navigate("/profile")}
                className="flex items-center gap-1.5 hover:underline cursor-pointer"
              >
                {avatarUrl ? (
                  <img src={avatarUrl} alt={displayName} className="w-6 h-6 rounded-full object-cover" />
                ) : (
                  <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center text-xs font-bold text-black">
                    {displayName.charAt(0).toUpperCase()}
                  </div>
                )}
                <span className="font-bold">{displayName}</span>
              </button>
              <span className="text-[10px] mx-1">●</span>
              <span>{playlist.songCount} songs</span>
            </div>
          </div>
        </div>

        <div className="bg-black/20 w-[calc(100%+2rem)] md:w-[calc(100%+3rem)] -ml-4 md:-ml-6 px-4 md:px-6 pb-8 min-h-screen">
          {/* Action Bar */}
          <div className="flex items-center justify-between py-6">
            <div className="flex items-center gap-4 md:gap-6">
              <button className="w-14 h-14 bg-primary text-black rounded-full flex items-center justify-center hover:scale-105 hover:bg-primary/90 transition shadow-xl">
                {isPlayingThis ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current ml-1" />}
              </button>

              {/* Add Songs button */}
              <button
                onClick={() => setAddSongsOpen(true)}
                title="Add songs"
                className="flex items-center gap-2 px-4 py-2 rounded-full border border-white/20 text-sm font-semibold text-white/80 hover:text-white hover:border-white transition"
              >
                <ListPlus className="w-4 h-4" />
                <span className="hidden sm:inline">Add songs</span>
              </button>
              {/* Delete playlist button */}
              {confirmDelete ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">Delete playlist?</span>
                  <button
                    onClick={() => deletePlaylist({ playlistId })}
                    disabled={isDeleting}
                    className="px-3 py-1 text-xs bg-red-600 hover:bg-red-500 text-white rounded-full font-semibold transition"
                  >
                    {isDeleting ? "Deleting…" : "Yes, delete"}
                  </button>
                  <button
                    onClick={() => setConfirmDelete(false)}
                    className="px-3 py-1 text-xs text-muted-foreground hover:text-foreground rounded-full border border-white/20 transition"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setConfirmDelete(true)}
                  title="Delete playlist"
                  className="text-white/40 hover:text-red-400 transition"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              )}
            </div>
            
            <div ref={searchContainerRef} className="flex items-center gap-2 text-white/70">
              {searchOpen ? (
                <div className="flex items-center gap-2 bg-white/10 rounded-full px-3 py-1.5 focus-within:ring-2 focus-within:ring-white/20 transition">
                  <SearchIcon className="w-4 h-4 flex-shrink-0 text-muted-foreground" />
                  <input
                    ref={searchInputRef}
                    value={playlistSearch}
                    onChange={e => setPlaylistSearch(e.target.value)}
                    onKeyDown={e => e.key === "Escape" && closeSearch()}
                    placeholder="Search in playlist"
                    className="bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none w-40 md:w-56"
                  />
                  <button
                    onClick={closeSearch}
                    className="text-muted-foreground hover:text-white transition focus:outline-none flex-shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  onClick={openSearch}
                  className="hover:text-white transition focus:outline-none"
                  title="Search in playlist"
                >
                  <SearchIcon className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>

          {/* Songs List */}
          {playlist.songs?.length === 0 && localSongsInPlaylist.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-16 h-16 bg-white/10 rounded-full flex items-center justify-center mb-4">
                <ListPlus className="w-8 h-8 text-muted-foreground" />
              </div>
              <h3 className="text-xl font-bold mb-2">Let's find something for your playlist</h3>
              <p className="text-muted-foreground text-sm mb-6">Start adding songs you love</p>
              <button
                onClick={() => setAddSongsOpen(true)}
                className="px-6 py-3 bg-white text-black font-bold rounded-full hover:scale-105 transition"
              >
                Find songs
              </button>
            </div>
          ) : filteredApiSongs.length === 0 && filteredLocalSongs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground">
              <SearchIcon className="w-10 h-10 mb-3 opacity-30" />
              <p className="text-sm">No songs match &ldquo;{playlistSearch}&rdquo;</p>
            </div>
          ) : (
            <>
              {filteredApiSongs.length > 0 && (
                <SongListWithRemove
                  songs={filteredApiSongs}
                  playlistId={playlistId}
                  onRemove={(songId) => removeSong({ playlistId, songId })}
                />
              )}

              {filteredLocalSongs.length > 0 && (
                <div className="mt-4">
                  {filteredApiSongs.length > 0 && (
                    <div className="flex items-center gap-2 px-4 pt-2 pb-3 border-t border-white/10 mt-2">
                      <Music2 className="w-4 h-4 text-primary" />
                      <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-wider">Local Files</h3>
                    </div>
                  )}
                  <LocalSongsInPlaylist
                    songs={filteredLocalSongs}
                    onRemove={handleRemoveLocalSong}
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Add Songs Modal */}
      {addSongsOpen && (
        <AddSongsModal
          playlistId={playlistId}
          existingSongIds={existingSongIds}
          existingLocalSongIds={localSongIds}
          onLocalSongAdded={() => setLocalSongVersion(v => v + 1)}
          onClose={() => setAddSongsOpen(false)}
        />
      )}

      {/* Edit Playlist Modal */}
      {editModalOpen && (
        <EditPlaylistModal
          playlistId={playlistId}
          initialName={playlist.name}
          initialDescription={playlist.description ?? ""}
          initialCoverUrl={playlist.coverUrl}
          initialIsPublic={playlist.isPublic}
          onClose={() => setEditModalOpen(false)}
        />
      )}
    </>
  );
}

// ── Local songs inside a playlist ────────────────────────────────────────────
import type { LocalSongMeta } from "@/lib/localMusicDB";

function LocalSongsInPlaylist({
  songs,
  onRemove,
}: {
  songs: LocalSongMeta[];
  onRemove: (id: string) => void;
}) {
  const { playSong, currentSong, isPlaying, togglePlayPause, addToQueue } = usePlayerStore();
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);

  const handlePlay = (song: LocalSongMeta) => {
    const playable = localSongToPlayable(song);
    if (currentSong?.id === playable.id) {
      togglePlayPause();
    } else {
      const queue = songs.map(localSongToPlayable);
      playSong(playable, queue);
    }
  };

  return (
    <div className="flex flex-col">
      {/* Header row — desktop */}
      <div className="hidden md:grid grid-cols-[16px_4fr_2fr_1fr_auto] gap-4 px-4 py-2 text-xs text-muted-foreground border-b border-white/10 mb-1">
        <span>#</span>
        <span>Title</span>
        <span>Album</span>
        <span className="flex items-center gap-1"><Clock className="w-3 h-3" /></span>
        <span />
      </div>

      {songs.map((song, i) => {
        const active = currentSong?.id === song.id;
        const isMenuOpen = menuOpenId === song.id;
        return (
          <div
            key={song.id}
            className="grid grid-cols-[auto_1fr_auto] md:grid-cols-[16px_4fr_2fr_1fr_auto] gap-2 md:gap-4 px-2 md:px-4 py-2 rounded-md hover:bg-white/10 transition group items-center cursor-pointer"
            onClick={() => handlePlay(song)}
          >
            <div className="hidden md:flex w-4 items-center justify-center">
              <span className="text-xs text-muted-foreground group-hover:hidden">{i + 1}</span>
              {active && isPlaying
                ? <Pause className="hidden group-hover:block w-3 h-3 fill-white text-white" />
                : <Play className="hidden group-hover:block w-3 h-3 fill-white text-white" />
              }
            </div>
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative w-10 h-10 rounded overflow-hidden flex-shrink-0">
                <img src={song.coverDataUrl} alt={song.title} className="w-full h-full object-cover" />
                {active && isPlaying && (
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                    <div className="flex gap-0.5 items-end h-3">
                      {[1, 2, 3].map(k => (
                        <div key={k} className="w-0.5 bg-primary rounded-full animate-pulse" style={{ height: `${8 + (k % 3) * 4}px`, animationDelay: `${k * 0.15}s` }} />
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <p className={cn("text-sm font-medium truncate", active ? "text-primary" : "text-foreground")}>
                  {song.title}
                </p>
                <div className="flex items-center gap-1">
                  <p className="text-xs text-muted-foreground truncate">{song.artistName}</p>
                  <span className="text-xs text-primary/60 ml-1 flex-shrink-0">Local</span>
                </div>
              </div>
            </div>
            <span className="hidden md:block text-sm text-muted-foreground truncate">{song.albumTitle}</span>
            <span className="hidden md:block text-sm text-muted-foreground text-right">{formatDuration(song.duration)}</span>

            {/* Actions: three-dot menu + trash */}
            <div className="relative flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
              <button
                onClick={e => { e.stopPropagation(); setMenuOpenId(isMenuOpen ? null : song.id); }}
                className="text-muted-foreground hover:text-foreground p-1 rounded focus:outline-none focus-visible:outline-none"
                title="More options"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
              <button
                onClick={e => { e.stopPropagation(); onRemove(song.id); }}
                title="Remove from playlist"
                className="text-muted-foreground hover:text-red-400 transition p-1 rounded focus:outline-none focus-visible:outline-none"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              {isMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={e => { e.stopPropagation(); setMenuOpenId(null); }} />
                  <div className="absolute right-0 bottom-full mb-1 z-50 bg-[#282828] rounded-lg shadow-xl border border-white/10 py-1 w-48">
                    <button
                      onClick={e => { e.stopPropagation(); addToQueue(localSongToPlayable(song)); setMenuOpenId(null); }}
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
        );
      })}
    </div>
  );
}

// Song list with a per-row remove button
function SongListWithRemove({
  songs,
  playlistId,
  onRemove,
}: {
  songs: Song[];
  playlistId: number;
  onRemove: (songId: number) => void;
}) {
  const { playSong, currentSong, isPlaying, addToQueue } = usePlayerStore();
  const [menuOpenId, setMenuOpenId] = useState<number | null>(null);

  return (
    <div className="flex flex-col">
      {/* Header row — desktop */}
      <div className="hidden md:grid grid-cols-[16px_4fr_2fr_1fr_auto] gap-4 px-4 py-2 text-xs text-muted-foreground border-b border-white/10 mb-1">
        <span>#</span>
        <span>Title</span>
        <span>Album</span>
        <span className="flex items-center gap-1"><Clock className="w-3 h-3" /></span>
        <span />
      </div>

      {songs.map((song, i) => {
        const active = currentSong?.id === song.id;
        const isMenuOpen = menuOpenId === song.id;
        return (
          <div
            key={song.id}
            className="grid grid-cols-[auto_1fr_auto] md:grid-cols-[16px_4fr_2fr_1fr_auto] gap-2 md:gap-4 px-2 md:px-4 py-2 rounded-md hover:bg-white/10 transition group items-center cursor-pointer"
            onClick={() => playSong(song, songs)}
          >
            {/* Index / playing indicator */}
            <div className="hidden md:flex w-4 items-center justify-center">
              <span className="text-xs text-muted-foreground group-hover:hidden">{i + 1}</span>
              {active && isPlaying
                ? <Pause className="hidden group-hover:block w-3 h-3 fill-white text-white" />
                : <Play className="hidden group-hover:block w-3 h-3 fill-white text-white" />
              }
            </div>

            {/* Cover + title */}
            <div className="flex items-center gap-3 min-w-0">
              <img src={song.coverUrl} alt={song.title} className="w-10 h-10 rounded object-cover flex-shrink-0" />
              <div className="min-w-0">
                <p className={`text-sm font-medium truncate ${active ? "text-primary" : "text-foreground"}`}>
                  {song.title}
                </p>
                <p className="text-xs text-muted-foreground truncate">{song.artistName}</p>
              </div>
            </div>

            {/* Album — desktop only */}
            <span className="hidden md:block text-sm text-muted-foreground truncate">{song.albumTitle}</span>

            {/* Duration */}
            <span className="hidden md:block text-sm text-muted-foreground text-right">{formatDuration(song.duration)}</span>

            {/* Actions: three-dot menu + trash */}
            <div className="relative flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
              <button
                onClick={e => { e.stopPropagation(); setMenuOpenId(isMenuOpen ? null : song.id); }}
                className="text-muted-foreground hover:text-foreground p-1 rounded focus:outline-none focus-visible:outline-none"
                title="More options"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
              <button
                onClick={e => { e.stopPropagation(); onRemove(song.id); }}
                title="Remove from playlist"
                className="text-muted-foreground hover:text-red-400 transition p-1 rounded focus:outline-none focus-visible:outline-none"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              {isMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={e => { e.stopPropagation(); setMenuOpenId(null); }} />
                  <div className="absolute right-0 bottom-full mb-1 z-50 bg-[#282828] rounded-lg shadow-xl border border-white/10 py-1 w-48">
                    <button
                      onClick={e => { e.stopPropagation(); addToQueue(apiSongToPlayable(song)); setMenuOpenId(null); }}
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
        );
      })}
    </div>
  );
}
