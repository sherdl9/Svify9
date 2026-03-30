import { useState, useEffect } from "react";
import TopBar from "@/components/TopBar";
import PlaylistCard from "@/components/PlaylistCard";
import FolderDetailView from "@/components/FolderDetailView";
import { useGetPlaylists, useGetFolders, useDeletePlaylist } from "@workspace/api-client-react";
import { useMobileCreateStore } from "@/store/useMobileCreateStore";
import { Search, Plus, Folder, MoreHorizontal, Trash2, GripVertical, Upload, Music2 } from "lucide-react";
import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import type { Playlist, Folder as FolderType } from "@workspace/api-client-react";
import { useDraggable, useDroppable, useDndContext } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "@/lib/utils";
import { useLocalMusicStore } from "@/store/useLocalMusicStore";
import LocalSongsList from "@/components/LocalSongsList";
import UploadMusicModal from "@/components/UploadMusicModal";

// ─── Droppable folder row (mobile) — click navigates into the folder ──────────
function DroppableMobileFolderRow({
  folder,
  onOpen,
}: {
  folder: FolderType;
  onOpen: (f: FolderType) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `folder-drop-${folder.id}`,
    data: { kind: "folder-drop", id: folder.id, name: folder.name },
  });
  const { active } = useDndContext();
  const draggingKind = (active?.data?.current as { kind?: string } | undefined)?.kind;
  const isDropTarget = draggingKind === "playlist";

  return (
    <div ref={setNodeRef}>
      <button
        onClick={() => onOpen(folder)}
        className={cn(
          "w-full flex items-center gap-4 px-4 py-3 text-left transition",
          isDropTarget ? isOver ? "bg-primary/20" : "" : "active:bg-white/5",
        )}
      >
        <div className={cn(
          "w-14 h-14 flex items-center justify-center rounded flex-shrink-0 shadow transition",
          isDropTarget && isOver ? "bg-primary/30" : "bg-[#282828]",
        )}>
          <Folder className={cn("w-6 h-6", isDropTarget && isOver ? "text-primary" : "text-muted-foreground")} />
        </div>
        <div className="flex-1 min-w-0">
          <p className={cn("text-base font-semibold truncate text-left", isDropTarget && isOver ? "text-primary" : "text-foreground")}>
            {folder.name}
          </p>
          <p className="text-sm text-muted-foreground text-left">
            {isDropTarget && isOver
              ? "Drop to move here"
              : `${folder.playlists.length} playlist${folder.playlists.length !== 1 ? "s" : ""}`}
          </p>
        </div>
      </button>
    </div>
  );
}

// ─── Draggable playlist row (mobile) ─────────────────────────────────────────
function DraggableMobilePlaylistRow({
  pl,
  onOptions,
}: {
  pl: Playlist;
  onOptions: (pl: Playlist) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `playlist-${pl.id}`,
    data: { kind: "playlist", id: pl.id, name: pl.name, coverUrl: pl.coverUrl },
  });

  const style = transform ? { transform: CSS.Translate.toString(transform) } : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "flex items-center gap-4 px-4 py-3 active:bg-white/5 transition",
        isDragging ? "opacity-40" : "",
      )}
    >
      <button
        {...attributes}
        {...listeners}
        className="w-8 flex-shrink-0 flex items-center justify-center text-muted-foreground/50 active:text-muted-foreground touch-none select-none"
        aria-label="Hold to drag"
      >
        <GripVertical className="w-5 h-5" />
      </button>

      <Link href={`/playlist/${pl.id}`} className="flex items-center gap-4 flex-1 min-w-0">
        <img
          src={pl.coverUrl}
          alt={pl.name}
          className="w-14 h-14 rounded object-cover flex-shrink-0 shadow"
        />
        <div className="min-w-0">
          <p className="text-base font-semibold text-foreground truncate">{pl.name}</p>
          <p className="text-sm text-muted-foreground">Playlist • {pl.songCount} songs</p>
        </div>
      </Link>

      <button
        onClick={() => onOptions(pl)}
        className="w-9 h-9 flex items-center justify-center text-muted-foreground hover:text-foreground transition flex-shrink-0"
      >
        <MoreHorizontal className="w-5 h-5" />
      </button>
    </div>
  );
}

// ─── Main Library page ────────────────────────────────────────────────────────
export default function Library() {
  const { data: playlists, isLoading: isLoadingPlaylists } = useGetPlaylists();
  const { data: folders, isLoading: isLoadingFolders } = useGetFolders();
  const { openSheet } = useMobileCreateStore();
  const queryClient = useQueryClient();

  const [, navigate] = useLocation();
  const [actionPlaylist, setActionPlaylist] = useState<Playlist | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [openFolder, setOpenFolder] = useState<FolderType | null>(null);
  const [showUploadModal, setShowUploadModal] = useState(false);

  const { songs: localSongs, load: loadLocalSongs } = useLocalMusicStore();
  useEffect(() => { loadLocalSongs(); }, [loadLocalSongs]);

  const standalonePlaylists = playlists?.filter(p => !p.folderId) ?? [];

  const { mutate: deletePlaylist, isPending: isDeleting } = useDeletePlaylist({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["/api/playlists"] });
        queryClient.invalidateQueries({ queryKey: ["/api/folders"] });
        setActionPlaylist(null);
        setConfirmDelete(false);
      },
    },
  });

  const closeSheet = () => { setActionPlaylist(null); setConfirmDelete(false); };

  // Keep openFolder in sync with latest folder data (name changes, playlist changes, etc.)
  const liveOpenFolder = openFolder ? folders?.find(f => f.id === openFolder.id) ?? openFolder : null;

  return (
    <>
      {/* Desktop top bar */}
      <div className="hidden md:block"><TopBar /></div>

      {/* ── Mobile: Folder detail view ── */}
      {liveOpenFolder ? (
        <div className="md:hidden flex flex-col h-full">
          <FolderDetailView
            folder={liveOpenFolder}
            onBack={() => setOpenFolder(null)}
            onFolderDeleted={() => setOpenFolder(null)}
            onPlaylistOptions={pl => { setActionPlaylist(pl); setConfirmDelete(false); }}
          />
        </div>
      ) : (
        <>
          {/* Mobile header */}
          <div className="md:hidden flex items-center justify-between px-4 pt-6 pb-2">
            <h1 className="text-2xl font-bold">Your Library</h1>
            <div className="flex items-center gap-2">
              <button
                onClick={() => navigate("/search")}
                className="w-9 h-9 flex items-center justify-center text-muted-foreground hover:text-foreground transition"
              >
                <Search className="w-5 h-5" />
              </button>
              <button
                onClick={openSheet}
                className="w-9 h-9 flex items-center justify-center text-muted-foreground hover:text-foreground transition"
              >
                <Plus className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Mobile drag hint */}
          {!isLoadingFolders && folders && folders.length > 0 && !isLoadingPlaylists && standalonePlaylists.length > 0 && (
            <div className="md:hidden px-4 pb-1">
              <p className="text-xs text-muted-foreground/60 italic">Hold the grip icon on a playlist to drag it into a folder</p>
            </div>
          )}

          {/* ── Mobile list view ── */}
          <div className="md:hidden flex flex-col pb-6">
            {/* Folders — click to open detail view */}
            {!isLoadingFolders && folders?.map(folder => (
              <DroppableMobileFolderRow
                key={folder.id}
                folder={folder}
                onOpen={setOpenFolder}
              />
            ))}

            {/* Standalone Playlists — draggable */}
            {!isLoadingPlaylists && standalonePlaylists.map(pl => (
              <DraggableMobilePlaylistRow
                key={pl.id}
                pl={pl}
                onOptions={pl => { setActionPlaylist(pl); setConfirmDelete(false); }}
              />
            ))}

            {/* Loading skeletons */}
            {(isLoadingPlaylists || isLoadingFolders) && Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-4 py-3 animate-pulse">
                <div className="w-8 flex-shrink-0" />
                <div className="w-14 h-14 bg-white/10 rounded flex-shrink-0" />
                <div className="flex flex-col gap-2 flex-1">
                  <div className="h-4 w-32 bg-white/10 rounded" />
                  <div className="h-3 w-20 bg-white/10 rounded" />
                </div>
              </div>
            ))}

            {/* Empty state */}
            {!isLoadingPlaylists && !isLoadingFolders && !standalonePlaylists.length && !folders?.length && (
              <div className="px-4 py-12 flex flex-col items-center gap-3 text-center">
                <p className="text-base font-semibold text-foreground">Create your first playlist</p>
                <p className="text-sm text-muted-foreground">It's easy, we'll help you</p>
                <button
                  onClick={openSheet}
                  className="mt-2 px-6 py-2.5 bg-white text-black text-sm font-bold rounded-full hover:scale-105 active:scale-95 transition"
                >
                  Create
                </button>
              </div>
            )}

            {/* Local Music (mobile) */}
            <div className="px-4 pt-4 pb-1">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Music2 className="w-5 h-5 text-primary" />
                  <h2 className="text-base font-bold">Local Music</h2>
                  {localSongs.length > 0 && (
                    <span className="text-xs text-muted-foreground">({localSongs.length})</span>
                  )}
                </div>
                <button
                  onClick={() => setShowUploadModal(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/20 active:bg-primary/30 transition"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload
                </button>
              </div>
              {localSongs.length === 0 && (
                <p className="text-sm text-muted-foreground mt-2">
                  Upload MP3 files from your device to play them here.
                </p>
              )}
            </div>
            <LocalSongsList />
          </div>
        </>
      )}

      {/* ── Desktop grid view ── */}
      <div className="hidden md:block px-6 py-6 pb-12">
        <div className="flex flex-col gap-10">
          <section>
            <h2 className="text-2xl font-bold mb-4">Your Playlists</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-6">
              {!isLoadingPlaylists && playlists?.map(item => (
                <PlaylistCard key={item.id} item={item} type="playlist" subtitle={`By Svify • ${item.songCount} songs`} />
              ))}
            </div>
          </section>
          {/* Local Music (desktop) */}
          <section>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <Music2 className="w-6 h-6 text-primary" />
                <h2 className="text-2xl font-bold">Local Music</h2>
                {localSongs.length > 0 && (
                  <span className="text-sm text-muted-foreground">({localSongs.length} songs)</span>
                )}
              </div>
              <button
                onClick={() => setShowUploadModal(true)}
                className="flex items-center gap-2 px-4 py-2 rounded-full bg-primary text-black text-sm font-bold hover:bg-primary/90 transition"
              >
                <Upload className="w-4 h-4" />
                Upload MP3
              </button>
            </div>
            {localSongs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 gap-4 border border-dashed border-white/10 rounded-xl">
                <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
                  <Music2 className="w-8 h-8 text-primary" />
                </div>
                <div className="text-center">
                  <p className="text-base font-semibold text-foreground">No local songs yet</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Upload MP3 files from your computer — they're stored right on your device.
                  </p>
                </div>
                <button
                  onClick={() => setShowUploadModal(true)}
                  className="px-6 py-2.5 rounded-full bg-white text-black text-sm font-bold hover:bg-gray-200 transition"
                >
                  Upload your first song
                </button>
              </div>
            ) : (
              <LocalSongsList />
            )}
          </section>
        </div>
      </div>

      {/* ── Mobile action sheet for playlist options ── */}
      {actionPlaylist && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-black/70" onClick={closeSheet} />
          <div className="absolute bottom-0 left-0 right-0 bg-[#282828] rounded-t-2xl pt-3 pb-10 shadow-2xl animate-in slide-in-from-bottom duration-200">
            <div className="w-9 h-1 bg-white/30 rounded-full mx-auto mb-4" />
            <div className="flex items-center gap-4 px-5 pb-4 border-b border-white/10">
              <img src={actionPlaylist.coverUrl} alt={actionPlaylist.name} className="w-14 h-14 rounded object-cover flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-base font-bold text-foreground truncate">{actionPlaylist.name}</p>
                <p className="text-sm text-muted-foreground">Playlist • {actionPlaylist.songCount} songs</p>
              </div>
            </div>
            <div className="pt-2 px-2">
              {confirmDelete ? (
                <div className="px-4 py-4 flex flex-col gap-3">
                  <p className="text-sm text-center text-muted-foreground">
                    Delete "<span className="text-foreground font-semibold">{actionPlaylist.name}</span>"? This can't be undone.
                  </p>
                  <button
                    onClick={() => deletePlaylist({ playlistId: actionPlaylist.id })}
                    disabled={isDeleting}
                    className="w-full py-3.5 bg-red-600 hover:bg-red-500 active:bg-red-700 text-white font-bold rounded-xl transition disabled:opacity-50"
                  >
                    {isDeleting ? "Deleting…" : "Yes, delete playlist"}
                  </button>
                  <button
                    onClick={() => setConfirmDelete(false)}
                    className="w-full py-3.5 text-sm font-semibold text-muted-foreground hover:text-foreground transition"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setConfirmDelete(true)}
                  className="w-full flex items-center gap-4 px-4 py-4 rounded-xl hover:bg-white/5 active:bg-white/10 transition text-left"
                >
                  <div className="w-10 h-10 bg-red-500/20 rounded-full flex items-center justify-center flex-shrink-0">
                    <Trash2 className="w-5 h-5 text-red-400" />
                  </div>
                  <div>
                    <p className="text-base font-semibold text-red-400">Delete playlist</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Remove this playlist permanently</p>
                  </div>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {showUploadModal && <UploadMusicModal onClose={() => setShowUploadModal(false)} />}
    </>
  );
}
