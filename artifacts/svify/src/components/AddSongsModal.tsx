import { useState, useEffect, useRef } from "react";
import { X, Search, Plus, Check, Music } from "lucide-react";
import { useGetSongs, useAddSongToPlaylist } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import type { Song } from "@workspace/api-client-react";
import { useLocalMusicStore } from "@/store/useLocalMusicStore";
import { addLocalSongToPlaylist } from "@/lib/localMusicDB";

interface Props {
  playlistId: number;
  existingSongIds: number[];
  existingLocalSongIds: string[];
  onLocalSongAdded: () => void;
  onClose: () => void;
}

type Tab = "library" | "local";

function formatDuration(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function AddSongsModal({
  playlistId,
  existingSongIds,
  existingLocalSongIds,
  onLocalSongAdded,
  onClose,
}: Props) {
  const [tab, setTab] = useState<Tab>("library");
  const [search, setSearch] = useState("");
  const [added, setAdded] = useState<Set<number>>(new Set(existingSongIds));
  const [addedLocal, setAddedLocal] = useState<Set<string>>(new Set(existingLocalSongIds));
  const [addingLocalId, setAddingLocalId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const { data: songs, isLoading } = useGetSongs(
    search ? { search } : {},
    { query: { enabled: tab === "library" } },
  );

  const { songs: allLocalSongs, load: loadLocalSongs, isLoaded } = useLocalMusicStore();

  useEffect(() => { loadLocalSongs(); }, [loadLocalSongs]);
  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => { inputRef.current?.focus(); }, [tab]);

  const { mutate: addSong, isPending } = useAddSongToPlaylist({
    mutation: {
      onSuccess: (_, vars) => {
        setAdded(prev => new Set([...prev, vars.data.songId]));
        queryClient.invalidateQueries({ queryKey: [`/api/playlists/${playlistId}`] });
        queryClient.invalidateQueries({ queryKey: ["/api/playlists"] });
      },
    },
  });

  const handleAddApiSong = (song: Song) => {
    if (added.has(song.id)) return;
    addSong({ playlistId, data: { songId: song.id } });
  };

  const handleAddLocalSong = async (songId: string) => {
    if (addedLocal.has(songId) || addingLocalId) return;
    setAddingLocalId(songId);
    try {
      await addLocalSongToPlaylist(songId, playlistId);
      setAddedLocal(prev => new Set([...prev, songId]));
      onLocalSongAdded();
    } finally {
      setAddingLocalId(null);
    }
  };

  const filteredLocal = allLocalSongs.filter(s => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      s.title.toLowerCase().includes(q) ||
      s.artistName.toLowerCase().includes(q) ||
      s.albumTitle.toLowerCase().includes(q)
    );
  });

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 z-40 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="fixed inset-x-4 top-[10%] bottom-[5%] md:inset-auto md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:w-[540px] md:max-h-[80vh] bg-[#282828] rounded-2xl z-50 flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/10 flex-shrink-0">
          <h2 className="text-xl font-bold">Add songs to playlist</h2>
          <button onClick={onClose} className="p-1.5 hover:bg-white/10 rounded-full transition focus:outline-none">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 px-6 pt-4 flex-shrink-0">
          <button
            onClick={() => setTab("library")}
            className={`px-4 py-1.5 rounded-full text-sm font-semibold transition ${
              tab === "library"
                ? "bg-white text-black"
                : "text-white/60 hover:text-white"
            }`}
          >
            Library
          </button>
          <button
            onClick={() => setTab("local")}
            className={`px-4 py-1.5 rounded-full text-sm font-semibold transition ${
              tab === "local"
                ? "bg-white text-black"
                : "text-white/60 hover:text-white"
            }`}
          >
            Local music
          </button>
        </div>

        {/* Search */}
        <div className="px-6 py-4 flex-shrink-0">
          <div className="flex items-center gap-3 bg-white/10 rounded-lg px-4 py-2.5 focus-within:ring-2 focus-within:ring-white/20 transition">
            <Search className="w-4 h-4 text-muted-foreground flex-shrink-0" />
            <input
              ref={inputRef}
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={tab === "local" ? "Search your local music…" : "Search for songs…"}
              className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
            />
            {search && (
              <button onClick={() => setSearch("")} className="text-muted-foreground hover:text-foreground transition focus:outline-none">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Song list */}
        <div className="flex-1 overflow-y-auto px-4 pb-4">
          {tab === "library" ? (
            isLoading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 p-2 animate-pulse">
                  <div className="w-10 h-10 bg-white/10 rounded flex-shrink-0" />
                  <div className="flex flex-col gap-2 flex-1">
                    <div className="h-3 w-1/2 bg-white/10 rounded" />
                    <div className="h-2 w-1/3 bg-white/10 rounded" />
                  </div>
                </div>
              ))
            ) : songs?.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
                <Music className="w-10 h-10 mb-3 opacity-30" />
                <p className="text-sm">No songs found</p>
              </div>
            ) : (
              songs?.map(song => {
                const isAdded = added.has(song.id);
                return (
                  <div
                    key={song.id}
                    className="flex items-center gap-3 px-2 py-2 rounded-md hover:bg-white/10 transition group"
                  >
                    <img
                      src={song.coverUrl}
                      alt={song.title}
                      className="w-10 h-10 rounded object-cover flex-shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{song.title}</p>
                      <p className="text-xs text-muted-foreground truncate">{song.artistName}</p>
                    </div>
                    <span className="text-xs text-muted-foreground flex-shrink-0 mr-2 hidden sm:block">
                      {formatDuration(song.duration)}
                    </span>
                    <button
                      onClick={() => handleAddApiSong(song)}
                      disabled={isAdded || isPending}
                      className={`flex-shrink-0 px-4 py-1.5 text-xs font-bold rounded-full border transition focus:outline-none ${
                        isAdded
                          ? "border-white/20 text-white/40 cursor-default"
                          : "border-white/40 text-foreground hover:border-white hover:scale-105"
                      }`}
                    >
                      {isAdded ? (
                        <span className="flex items-center gap-1">
                          <Check className="w-3 h-3" /> Added
                        </span>
                      ) : (
                        <span className="flex items-center gap-1">
                          <Plus className="w-3 h-3" /> Add
                        </span>
                      )}
                    </button>
                  </div>
                );
              })
            )
          ) : (
            // Local music tab
            !isLoaded ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 p-2 animate-pulse">
                  <div className="w-10 h-10 bg-white/10 rounded flex-shrink-0" />
                  <div className="flex flex-col gap-2 flex-1">
                    <div className="h-3 w-1/2 bg-white/10 rounded" />
                    <div className="h-2 w-1/3 bg-white/10 rounded" />
                  </div>
                </div>
              ))
            ) : filteredLocal.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
                <Music className="w-10 h-10 mb-3 opacity-30" />
                <p className="text-sm">
                  {allLocalSongs.length === 0
                    ? "No local songs uploaded yet"
                    : "No local songs match your search"}
                </p>
              </div>
            ) : (
              filteredLocal.map(song => {
                const isAdded = addedLocal.has(song.id);
                const isAdding = addingLocalId === song.id;
                return (
                  <div
                    key={song.id}
                    className="flex items-center gap-3 px-2 py-2 rounded-md hover:bg-white/10 transition group"
                  >
                    {song.coverDataUrl ? (
                      <img
                        src={song.coverDataUrl}
                        alt={song.title}
                        className="w-10 h-10 rounded object-cover flex-shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded bg-white/10 flex items-center justify-center flex-shrink-0">
                        <Music className="w-4 h-4 text-white/40" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{song.title}</p>
                      <p className="text-xs text-muted-foreground truncate">{song.artistName}</p>
                    </div>
                    <span className="text-xs text-muted-foreground flex-shrink-0 mr-2 hidden sm:block">
                      {formatDuration(song.duration)}
                    </span>
                    <button
                      onClick={() => handleAddLocalSong(song.id)}
                      disabled={isAdded || isAdding}
                      className={`flex-shrink-0 px-4 py-1.5 text-xs font-bold rounded-full border transition focus:outline-none ${
                        isAdded
                          ? "border-white/20 text-white/40 cursor-default"
                          : "border-white/40 text-foreground hover:border-white hover:scale-105"
                      }`}
                    >
                      {isAdded ? (
                        <span className="flex items-center gap-1">
                          <Check className="w-3 h-3" /> Added
                        </span>
                      ) : isAdding ? (
                        <span className="flex items-center gap-1 opacity-60">
                          <Plus className="w-3 h-3" /> Adding…
                        </span>
                      ) : (
                        <span className="flex items-center gap-1">
                          <Plus className="w-3 h-3" /> Add
                        </span>
                      )}
                    </button>
                  </div>
                );
              })
            )
          )}
        </div>
      </div>
    </>
  );
}
