import { useState, useRef, useEffect } from "react";
import { Link } from "wouter";
import {
  ChevronLeft, Plus, X, MoreHorizontal, Music2, FolderPlus,
  Pencil, Trash2, Folder,
} from "lucide-react";
import {
  useUpdateFolder, useDeleteFolder, useCreatePlaylist,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import type { Folder as FolderType, Playlist } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";
import { useMobileCreateStore } from "@/store/useMobileCreateStore";

interface Props {
  folder: FolderType;
  onBack: () => void;
  onFolderDeleted: () => void;
  onPlaylistOptions: (pl: Playlist) => void;
}

export default function FolderDetailView({ folder, onBack, onFolderDeleted, onPlaylistOptions }: Props) {
  const queryClient = useQueryClient();
  const { openNameScreen } = useMobileCreateStore();

  const [createOpen, setCreateOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState(folder.name);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const renameInputRef = useRef<HTMLInputElement>(null);
  const createRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/folders"] });
    queryClient.invalidateQueries({ queryKey: ["/api/playlists"] });
  };

  // Close dropdowns on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (createRef.current && !createRef.current.contains(e.target as Node)) setCreateOpen(false);
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    if (renameOpen) {
      setRenameValue(folder.name);
      setTimeout(() => {
        renameInputRef.current?.focus();
        renameInputRef.current?.select();
      }, 120);
    }
  }, [renameOpen]);

  const { mutate: renameFolder, isPending: isRenaming } = useUpdateFolder({
    mutation: {
      onSuccess: () => {
        invalidate();
        setRenameOpen(false);
      },
    },
  });

  const { mutate: deleteFolder, isPending: isDeleting } = useDeleteFolder({
    mutation: {
      onSuccess: () => {
        invalidate();
        onFolderDeleted();
      },
    },
  });

  const { mutate: createPlaylist, isPending: isCreatingPlaylist } = useCreatePlaylist({
    mutation: {
      onSuccess: () => {
        invalidate();
        setCreateOpen(false);
      },
    },
  });

  const handleCreatePlaylist = () => {
    const count = folder.playlists.length + 1;
    createPlaylist({ data: { name: `My Playlist #${count}`, description: "", isPublic: true, folderId: folder.id } });
  };

  const handleCreateFolder = () => {
    setCreateOpen(false);
    setMenuOpen(false);
    openNameScreen("folder");
  };

  const handleRenameSubmit = () => {
    const trimmed = renameValue.trim();
    if (!trimmed || isRenaming) return;
    renameFolder({ folderId: folder.id, data: { name: trimmed } });
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center gap-2 px-3 pt-6 pb-4 flex-shrink-0">
        {/* Back */}
        <button
          onClick={onBack}
          className="w-10 h-10 flex items-center justify-center text-foreground"
          aria-label="Back"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        {/* Folder name */}
        <h1 className="text-xl font-bold flex-1 truncate">{folder.name}</h1>

        {/* + Create button */}
        <div className="relative" ref={createRef}>
          <button
            onClick={() => { setCreateOpen(v => !v); setMenuOpen(false); }}
            className={cn(
              "flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-bold transition",
              createOpen
                ? "bg-white/10 text-foreground"
                : "bg-white text-black hover:bg-gray-200 active:bg-gray-300",
            )}
          >
            {createOpen ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            Create
          </button>

          {/* Create dropdown */}
          {createOpen && (
            <div className="absolute right-0 top-full mt-2 w-64 bg-[#282828] rounded-xl shadow-2xl z-50 overflow-hidden">
              <button
                onClick={handleCreatePlaylist}
                disabled={isCreatingPlaylist}
                className="w-full flex items-center gap-4 px-4 py-4 hover:bg-white/10 active:bg-white/15 transition text-left"
              >
                <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center flex-shrink-0">
                  <Music2 className="w-5 h-5 text-foreground" />
                </div>
                <div>
                  <p className="text-sm font-bold text-foreground">Playlist</p>
                  <p className="text-xs text-muted-foreground">Create a playlist with songs</p>
                </div>
              </button>
              <div className="h-px bg-white/10 mx-4" />
              <button
                onClick={handleCreateFolder}
                className="w-full flex items-center gap-4 px-4 py-4 hover:bg-white/10 active:bg-white/15 transition text-left"
              >
                <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center flex-shrink-0">
                  <Folder className="w-5 h-5 text-foreground" />
                </div>
                <div>
                  <p className="text-sm font-bold text-foreground">Folder</p>
                  <p className="text-xs text-muted-foreground">Organise your playlists</p>
                </div>
              </button>
            </div>
          )}
        </div>

        {/* Three-dot menu */}
        <div className="relative" ref={menuRef}>
          <button
            onClick={() => { setMenuOpen(v => !v); setCreateOpen(false); }}
            className="w-10 h-10 flex items-center justify-center text-muted-foreground hover:text-foreground transition"
            aria-label="Folder options"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-full mt-2 w-52 bg-[#282828] rounded-xl shadow-2xl z-50 overflow-hidden py-1">
              <button
                onClick={() => { setMenuOpen(false); setRenameOpen(true); }}
                className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-white/10 active:bg-white/15 transition text-left"
              >
                <Pencil className="w-4 h-4 text-muted-foreground" />
                <span className="text-sm font-medium text-foreground">Rename Folder</span>
              </button>
              <button
                onClick={() => { setMenuOpen(false); setConfirmDelete(true); }}
                className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-white/10 active:bg-white/15 transition text-left"
              >
                <Trash2 className="w-4 h-4 text-red-400" />
                <span className="text-sm font-medium text-red-400">Delete</span>
              </button>
              <div className="h-px bg-white/10 mx-3 my-1" />
              <button
                onClick={handleCreateFolder}
                className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-white/10 active:bg-white/15 transition text-left"
              >
                <FolderPlus className="w-4 h-4 text-muted-foreground" />
                <span className="text-sm font-medium text-foreground">Create Folder</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Playlist list or empty state */}
      <div className="flex-1 overflow-y-auto">
        {folder.playlists.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 text-center px-6 mt-20">
            <p className="text-xl font-bold text-foreground">This folder looks empty</p>
            <p className="text-sm text-muted-foreground">Start adding playlists by dragging and dropping</p>
          </div>
        ) : (
          <div className="flex flex-col pb-6">
            {folder.playlists.map(pl => (
              <div key={pl.id} className="flex items-center gap-4 px-4 py-3 active:bg-white/5 transition">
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
                  onClick={() => onPlaylistOptions(pl)}
                  className="w-9 h-9 flex items-center justify-center text-muted-foreground hover:text-foreground transition flex-shrink-0"
                >
                  <MoreHorizontal className="w-5 h-5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Rename bottom sheet */}
      {renameOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-black/70" onClick={() => setRenameOpen(false)} />
          <div className="absolute bottom-0 left-0 right-0 bg-[#282828] rounded-t-2xl pt-3 pb-10 shadow-2xl animate-in slide-in-from-bottom duration-200">
            <div className="w-9 h-1 bg-white/30 rounded-full mx-auto mb-5" />
            <div className="px-5 flex flex-col gap-5">
              <p className="text-base font-bold text-foreground text-center">Rename Folder</p>
              <input
                ref={renameInputRef}
                value={renameValue}
                onChange={e => setRenameValue(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") handleRenameSubmit(); }}
                maxLength={60}
                className="w-full bg-white/10 text-foreground rounded-lg px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-primary"
                placeholder="Folder name"
              />
              <button
                onClick={handleRenameSubmit}
                disabled={!renameValue.trim() || isRenaming}
                className="w-full py-3.5 bg-primary text-black font-bold rounded-xl transition disabled:opacity-40"
              >
                {isRenaming ? "Saving…" : "Save"}
              </button>
              <button
                onClick={() => setRenameOpen(false)}
                className="w-full py-2.5 text-sm font-semibold text-muted-foreground hover:text-foreground transition"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation bottom sheet */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-black/70" onClick={() => setConfirmDelete(false)} />
          <div className="absolute bottom-0 left-0 right-0 bg-[#282828] rounded-t-2xl pt-3 pb-10 shadow-2xl animate-in slide-in-from-bottom duration-200">
            <div className="w-9 h-1 bg-white/30 rounded-full mx-auto mb-5" />
            <div className="px-5 flex flex-col gap-4">
              <p className="text-sm text-center text-muted-foreground">
                Delete "<span className="text-foreground font-semibold">{folder.name}</span>"?
                <br />Playlists inside will be kept.
              </p>
              <button
                onClick={() => deleteFolder({ folderId: folder.id })}
                disabled={isDeleting}
                className="w-full py-3.5 bg-red-600 hover:bg-red-500 active:bg-red-700 text-white font-bold rounded-xl transition disabled:opacity-50"
              >
                {isDeleting ? "Deleting…" : "Yes, delete folder"}
              </button>
              <button
                onClick={() => setConfirmDelete(false)}
                className="w-full py-3 text-sm font-semibold text-muted-foreground hover:text-foreground transition"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
