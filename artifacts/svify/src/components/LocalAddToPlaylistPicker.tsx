import { useEffect, useState } from "react";
import { X, Music2, Check, Plus, Folder, ChevronRight, ChevronDown } from "lucide-react";
import { useGetPlaylists, useGetFolders } from "@workspace/api-client-react";
import {
  addLocalSongToPlaylist,
  removeLocalSongFromPlaylist,
  getPlaylistIdsForLocalSong,
} from "@/lib/localMusicDB";

interface Props {
  localSongId: string;
  songTitle: string;
  onClose: () => void;
}

export default function LocalAddToPlaylistPicker({ localSongId, songTitle, onClose }: Props) {
  const { data: playlists, isLoading: loadingPlaylists } = useGetPlaylists();
  const { data: folders, isLoading: loadingFolders } = useGetFolders();

  const [added, setAdded] = useState<Set<number>>(new Set());
  const [expandedFolders, setExpandedFolders] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);

  // Load existing memberships
  useEffect(() => {
    getPlaylistIdsForLocalSong(localSongId).then(ids => {
      setAdded(new Set(ids));
    });
  }, [localSongId]);

  const toggle = async (playlistId: number) => {
    if (busy) return;
    setBusy(true);
    try {
      if (added.has(playlistId)) {
        await removeLocalSongFromPlaylist(localSongId, playlistId);
        setAdded(prev => { const n = new Set(prev); n.delete(playlistId); return n; });
      } else {
        await addLocalSongToPlaylist(localSongId, playlistId);
        setAdded(prev => new Set([...prev, playlistId]));
      }
    } finally {
      setBusy(false);
    }
  };

  const toggleFolder = (folderId: number) =>
    setExpandedFolders(prev => {
      const n = new Set(prev);
      n.has(folderId) ? n.delete(folderId) : n.add(folderId);
      return n;
    });

  const isLoading = loadingPlaylists || loadingFolders;

  // Standalone playlists (not in any folder)
  const folderPlaylistIds = new Set(folders?.flatMap(f => f.playlists.map(p => p.id)) ?? []);
  const standalonePlaylists = playlists?.filter(p => !folderPlaylistIds.has(p.id)) ?? [];

  return (
    <>
      <div className="fixed inset-0 bg-black/60 z-50 backdrop-blur-sm" onClick={onClose} />
      <div className="fixed inset-x-4 top-[15%] bottom-[10%] md:inset-auto md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:w-[420px] md:max-h-[70vh] bg-[#282828] rounded-2xl z-50 flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 flex-shrink-0">
          <div>
            <h2 className="text-base font-bold text-foreground">Add to playlist</h2>
            <p className="text-xs text-muted-foreground truncate mt-0.5 max-w-[280px]">{songTitle}</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-white/10 rounded-full transition text-muted-foreground hover:text-foreground flex-shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto py-2">
          {isLoading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3 animate-pulse">
                <div className="w-12 h-12 bg-white/10 rounded flex-shrink-0" />
                <div className="flex flex-col gap-2 flex-1">
                  <div className="h-3 w-1/2 bg-white/10 rounded" />
                  <div className="h-2 w-1/3 bg-white/10 rounded" />
                </div>
              </div>
            ))
          ) : !playlists?.length && !folders?.length ? (
            <div className="flex flex-col items-center py-12 gap-3 text-center">
              <Music2 className="w-10 h-10 text-muted-foreground/30" />
              <p className="text-sm text-muted-foreground">No playlists yet</p>
            </div>
          ) : (
            <>
              {/* Folders */}
              {folders?.map(folder => (
                <div key={folder.id}>
                  <button
                    onClick={() => toggleFolder(folder.id)}
                    className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/10 transition text-left"
                  >
                    <div className="w-12 h-12 bg-[#383838] rounded flex items-center justify-center flex-shrink-0">
                      <Folder className="w-5 h-5 text-muted-foreground" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-foreground truncate">{folder.name}</p>
                      <p className="text-xs text-muted-foreground">{folder.playlists.length} playlists</p>
                    </div>
                    {expandedFolders.has(folder.id)
                      ? <ChevronDown className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                      : <ChevronRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />}
                  </button>

                  {expandedFolders.has(folder.id) && (
                    <div className="ml-4 border-l border-white/10 pl-2">
                      {folder.playlists.map(pl => {
                        const isAdded = added.has(pl.id);
                        return (
                          <button
                            key={pl.id}
                            onClick={() => toggle(pl.id)}
                            disabled={busy}
                            className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-white/10 transition text-left disabled:cursor-default"
                          >
                            <img src={pl.coverUrl} alt={pl.name} className="w-10 h-10 rounded object-cover flex-shrink-0 shadow" />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-foreground truncate">{pl.name}</p>
                              <p className="text-xs text-muted-foreground">{pl.songCount} songs</p>
                            </div>
                            <CheckToggle isAdded={isAdded} />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}

              {/* Standalone playlists */}
              {standalonePlaylists.map(pl => {
                const isAdded = added.has(pl.id);
                return (
                  <button
                    key={pl.id}
                    onClick={() => toggle(pl.id)}
                    disabled={busy}
                    className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/10 transition text-left disabled:cursor-default"
                  >
                    <img src={pl.coverUrl} alt={pl.name} className="w-12 h-12 rounded object-cover flex-shrink-0 shadow" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-foreground truncate">{pl.name}</p>
                      <p className="text-xs text-muted-foreground">{pl.songCount} songs</p>
                    </div>
                    <CheckToggle isAdded={isAdded} />
                  </button>
                );
              })}
            </>
          )}
        </div>
      </div>
    </>
  );
}

function CheckToggle({ isAdded }: { isAdded: boolean }) {
  return (
    <div className={`w-6 h-6 flex items-center justify-center rounded-full flex-shrink-0 transition ${
      isAdded ? "bg-primary" : "border border-white/30 hover:border-white"
    }`}>
      {isAdded ? <Check className="w-3.5 h-3.5 text-black" /> : <Plus className="w-3.5 h-3.5 text-foreground" />}
    </div>
  );
}
