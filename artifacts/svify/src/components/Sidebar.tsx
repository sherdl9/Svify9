import { useState, useRef, useEffect } from "react";
import { Link, useLocation } from "wouter";
import {
  Library, Plus,
  Music2, Folder, FolderPlus, X, Trash2, GripVertical,
  ChevronLeft, MoreHorizontal, Pencil,
} from "lucide-react";
import {
  useGetPlaylists, useCreatePlaylist,
  useGetFolders, useCreateFolder, useDeleteFolder,
  useUpdatePlaylistFolder, useDeletePlaylist, useUpdateFolder,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import type { Playlist, Folder as FolderType } from "@workspace/api-client-react";
import { useDraggable, useDroppable, useDndContext } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { useFolderOrderStore } from "@/store/useFolderOrderStore";

type CreateMode = "playlist" | "folder" | null;

// ─── PlaylistRow ──────────────────────────────────────────────────────────────

function PlaylistRow({
  playlist,
  folders,
  movingPlaylist,
  setMovingPlaylist,
  moveToFolder,
  onDeleted,
}: {
  playlist: Playlist;
  folders: FolderType[];
  movingPlaylist: number | null;
  setMovingPlaylist: (id: number | null) => void;
  moveToFolder: (args: { playlistId: number; folderId: number | null }) => void;
  onDeleted: () => void;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const { mutate: deletePlaylist, isPending: isDeleting } = useDeletePlaylist({
    mutation: { onSuccess: onDeleted },
  });

  const {
    attributes: dragAttrs,
    listeners: dragListeners,
    setNodeRef: setDragRef,
    transform,
    isDragging,
  } = useDraggable({
    id: `playlist-${playlist.id}`,
    data: { kind: "playlist", id: playlist.id, name: playlist.name, coverUrl: playlist.coverUrl },
  });

  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: `playlist-drop-${playlist.id}`,
    data: { kind: "playlist-drop", id: playlist.id, name: playlist.name },
  });

  const { active } = useDndContext();
  const draggingKind = (active?.data?.current as { kind?: string } | undefined)?.kind;
  const isSongDropTarget = draggingKind === "song";

  const setRef = (node: HTMLDivElement | null) => {
    (rowRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
    setDragRef(node);
    setDropRef(node);
  };

  const style = transform ? { transform: CSS.Translate.toString(transform) } : undefined;

  useEffect(() => {
    if (movingPlaylist !== playlist.id) return;
    const handler = (e: MouseEvent) => {
      if (!rowRef.current?.contains(e.target as Node)) setMovingPlaylist(null);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [movingPlaylist, playlist.id]);

  useEffect(() => {
    if (!confirmDelete) return;
    const handler = (e: MouseEvent) => {
      if (!rowRef.current?.contains(e.target as Node)) setConfirmDelete(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [confirmDelete]);

  if (confirmDelete) {
    return (
      <div ref={rowRef} className="flex items-center justify-between gap-2 px-2 py-2 rounded-md bg-white/5 border border-white/10">
        <span className="text-xs text-muted-foreground truncate">Delete "{playlist.name}"?</span>
        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            onClick={() => deletePlaylist({ playlistId: playlist.id })}
            disabled={isDeleting}
            className="px-2 py-1 text-[10px] font-bold bg-red-600 hover:bg-red-500 text-white rounded transition disabled:opacity-50"
          >
            {isDeleting ? "…" : "Delete"}
          </button>
          <button
            onClick={() => setConfirmDelete(false)}
            className="px-2 py-1 text-[10px] text-muted-foreground hover:text-foreground border border-white/20 rounded transition"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={setRef}
      style={style}
      className={cn(
        "relative group flex items-center gap-1 px-2 py-2 rounded-md cursor-pointer transition",
        isDragging ? "opacity-40" : "",
        isSongDropTarget
          ? isOver
            ? "bg-primary/20 ring-2 ring-primary"
            : "ring-1 ring-primary/30 hover:bg-primary/10"
          : "hover:bg-white/10",
      )}
    >
      <button
        {...dragAttrs}
        {...dragListeners}
        className="hidden md:flex items-center justify-center cursor-grab active:cursor-grabbing text-muted-foreground/40 hover:text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity touch-none select-none flex-shrink-0 -ml-1"
        title="Drag to a folder"
        tabIndex={-1}
      >
        <GripVertical className="w-3.5 h-3.5" />
      </button>

      <Link href={`/playlist/${playlist.id}`} className="flex items-center gap-2 flex-1 min-w-0">
        <img
          src={playlist.coverUrl}
          alt={playlist.name}
          className={cn("w-10 h-10 rounded object-cover shadow-sm flex-shrink-0 transition", isSongDropTarget && isOver && "ring-2 ring-primary")}
        />
        <div className="flex flex-col min-w-0">
          <span className={cn("text-sm font-medium truncate", isSongDropTarget && isOver ? "text-primary" : "text-foreground")}>
            {playlist.name}
          </span>
          <span className="text-xs text-muted-foreground truncate">
            {isSongDropTarget && isOver ? "Drop to add song" : `Playlist • ${playlist.songCount} songs`}
          </span>
        </div>
      </Link>

      {folders.length > 0 && (
        <button
          onClick={e => { e.preventDefault(); setMovingPlaylist(movingPlaylist === playlist.id ? null : playlist.id); }}
          title="Move to folder"
          className="opacity-0 group-hover:opacity-100 p-1 text-muted-foreground hover:text-foreground transition rounded flex-shrink-0"
        >
          <FolderPlus className="w-3.5 h-3.5" />
        </button>
      )}

      <button
        onClick={e => { e.preventDefault(); setConfirmDelete(true); }}
        title="Delete playlist"
        className="opacity-0 group-hover:opacity-100 p-1 text-muted-foreground hover:text-red-400 transition rounded flex-shrink-0"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>

      {movingPlaylist === playlist.id && (
        <div className="absolute right-0 top-full mt-1 w-52 bg-[#282828] rounded-xl shadow-2xl border border-white/10 z-50 overflow-hidden">
          <p className="px-4 py-2 text-xs text-muted-foreground font-semibold uppercase tracking-wider border-b border-white/10">
            Move to folder
          </p>
          {playlist.folderId && (
            <button
              onClick={() => moveToFolder({ playlistId: playlist.id, folderId: null })}
              className="w-full text-left px-4 py-2.5 text-sm text-muted-foreground hover:text-foreground hover:bg-white/10 transition"
            >
              Remove from folder
            </button>
          )}
          {folders.map(f => (
            <button
              key={f.id}
              onClick={() => moveToFolder({ playlistId: playlist.id, folderId: f.id })}
              className={cn(
                "w-full text-left px-4 py-2.5 text-sm hover:bg-white/10 transition flex items-center gap-2",
                playlist.folderId === f.id ? "text-primary font-semibold" : "text-foreground"
              )}
            >
              <Folder className="w-4 h-4 text-muted-foreground" />
              {f.name}
              {playlist.folderId === f.id && <span className="ml-auto text-[10px]">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── SortableFolderRow — click opens folder detail view ───────────────────────

function SortableFolderRow({
  folder, onOpen,
}: {
  folder: FolderType;
  onOpen: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
    isOver,
  } = useSortable({
    id: `folder-sort-${folder.id}`,
    data: { kind: "folder", id: folder.id, name: folder.name },
  });

  const { active } = useDndContext();
  const draggingKind = (active?.data?.current as { kind?: string } | undefined)?.kind;
  const isPlaylistDropTarget = draggingKind === "playlist" && isOver;
  const isFolderSortTarget = draggingKind === "folder" && isOver && !isDragging;

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <div
        className={cn(
          "group flex items-center gap-1 px-2 py-2 rounded-md cursor-pointer transition",
          isPlaylistDropTarget
            ? "bg-primary/20 ring-2 ring-primary"
            : isFolderSortTarget
              ? "bg-white/5 ring-1 ring-white/30"
              : draggingKind === "playlist"
                ? "hover:bg-primary/10 ring-1 ring-primary/30"
                : "hover:bg-white/10",
        )}
      >
        {/* Drag handle */}
        <button
          {...attributes}
          {...listeners}
          className="flex-shrink-0 flex items-center justify-center cursor-grab active:cursor-grabbing text-muted-foreground/40 hover:text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity touch-none select-none w-4"
          title="Drag to reorder"
          tabIndex={-1}
        >
          <GripVertical className="w-3.5 h-3.5" />
        </button>

        {/* Folder row — click to open */}
        <button onClick={onOpen} className="flex items-center gap-2 flex-1 min-w-0">
          <div className={cn(
            "w-10 h-10 flex items-center justify-center rounded flex-shrink-0 transition",
            isPlaylistDropTarget ? "bg-primary/30" : "bg-[#282828]",
          )}>
            <Folder className={cn("w-5 h-5", isPlaylistDropTarget ? "text-primary" : "text-muted-foreground")} />
          </div>
          <div className="flex-1 min-w-0 text-left">
            <p className={cn("text-sm font-medium truncate", isPlaylistDropTarget ? "text-primary" : "text-foreground")}>
              {folder.name}
            </p>
            <p className="text-xs text-muted-foreground">
              {isPlaylistDropTarget
                ? "Drop to move here"
                : `${folder.playlists.length} playlist${folder.playlists.length !== 1 ? "s" : ""}`}
            </p>
          </div>
        </button>
      </div>
    </div>
  );
}

// ─── Sidebar ──────────────────────────────────────────────────────────────────

export default function Sidebar() {
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();

  const { data: playlists, isLoading: playlistsLoading } = useGetPlaylists();
  const { data: folders, isLoading: foldersLoading } = useGetFolders();

  // Library-level create
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [createMode, setCreateMode] = useState<CreateMode>(null);
  const [newName, setNewName] = useState("");
  const [movingPlaylist, setMovingPlaylist] = useState<number | null>(null);

  // Folder detail view
  const [openFolderId, setOpenFolderId] = useState<number | null>(null);
  const [folderCreateOpen, setFolderCreateOpen] = useState(false);
  const [folderMenuOpen, setFolderMenuOpen] = useState(false);
  const [folderMode, setFolderMode] = useState<"createPlaylist" | "createFolder" | "rename" | "confirmDelete" | null>(null);
  const [folderInput, setFolderInput] = useState("");

  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const folderCreateRef = useRef<HTMLDivElement>(null);
  const folderMenuRef = useRef<HTMLDivElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const openFolder = openFolderId ? (folders?.find(f => f.id === openFolderId) ?? null) : null;

  // Auto-focus input when createMode changes (library)
  useEffect(() => {
    if (createMode === "playlist") {
      const name = `My Playlist #${(playlists?.length ?? 0) + 1}`;
      setNewName(name);
      setTimeout(() => { inputRef.current?.focus(); inputRef.current?.select(); }, 50);
    } else if (createMode === "folder") {
      const name = `My Folder #${(folders?.length ?? 0) + 1}`;
      setNewName(name);
      setTimeout(() => { inputRef.current?.focus(); inputRef.current?.select(); }, 50);
    }
  }, [createMode]);

  // Auto-focus folder-view input
  useEffect(() => {
    if (folderMode === "rename") {
      setFolderInput(openFolder?.name ?? "");
      setTimeout(() => { folderInputRef.current?.focus(); folderInputRef.current?.select(); }, 50);
    } else if (folderMode === "createPlaylist" || folderMode === "createFolder") {
      const count = folderMode === "createPlaylist"
        ? (openFolder?.playlists.length ?? 0) + 1
        : (folders?.length ?? 0) + 1;
      setFolderInput(folderMode === "createPlaylist"
        ? `My Playlist #${count}`
        : `My Folder #${count}`);
      setTimeout(() => { folderInputRef.current?.focus(); folderInputRef.current?.select(); }, 50);
    }
  }, [folderMode]);

  // Close library dropdown on outside click
  useEffect(() => {
    if (!dropdownOpen) return;
    const handler = (e: MouseEvent) => {
      if (!dropdownRef.current?.contains(e.target as Node)) setDropdownOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [dropdownOpen]);

  // Close folder dropdowns on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (folderCreateOpen && !folderCreateRef.current?.contains(e.target as Node)) setFolderCreateOpen(false);
      if (folderMenuOpen && !folderMenuRef.current?.contains(e.target as Node)) setFolderMenuOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [folderCreateOpen, folderMenuOpen]);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/playlists"] });
    queryClient.invalidateQueries({ queryKey: ["/api/folders"] });
  };

  const { mutate: createPlaylistMutation, isPending: isCreatingPlaylist } = useCreatePlaylist({
    mutation: {
      onSuccess: (playlist) => {
        invalidateAll();
        setCreateMode(null);
        setNewName("");
        setFolderMode(null);
        setFolderInput("");
        navigate(`/playlist/${playlist.id}`);
      },
    },
  });

  const { mutate: createFolder, isPending: isCreatingFolder } = useCreateFolder({
    mutation: {
      onSuccess: () => {
        invalidateAll();
        setCreateMode(null);
        setNewName("");
        setFolderMode(null);
        setFolderInput("");
      },
    },
  });

  const { mutate: deleteFolder, isPending: isDeletingFolder } = useDeleteFolder({
    mutation: {
      onSuccess: () => {
        invalidateAll();
        setOpenFolderId(null);
        setFolderMode(null);
      },
    },
  });

  const { mutate: renameFolder, isPending: isRenamingFolder } = useUpdateFolder({
    mutation: {
      onSuccess: () => {
        invalidateAll();
        setFolderMode(null);
        setFolderInput("");
      },
    },
  });

  const { mutate: moveToFolder } = useUpdatePlaylistFolder({
    mutation: {
      onSuccess: () => {
        invalidateAll();
        setMovingPlaylist(null);
      },
    },
  });

  // Library-level create handler
  const handleCreate = () => {
    const name = newName.trim();
    if (!name) return;
    if (createMode === "playlist") createPlaylistMutation({ data: { name, description: "", isPublic: true } });
    else if (createMode === "folder") createFolder({ name });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleCreate();
    if (e.key === "Escape") { setCreateMode(null); setNewName(""); }
  };

  // Folder-view action handlers
  const handleFolderAction = () => {
    const name = folderInput.trim();
    if (!name) return;
    if (folderMode === "createPlaylist" && openFolderId) {
      createPlaylistMutation({ data: { name, description: "", isPublic: true, folderId: openFolderId } });
    } else if (folderMode === "createFolder") {
      createFolder({ name });
    } else if (folderMode === "rename" && openFolderId) {
      renameFolder({ folderId: openFolderId, data: { name } });
    }
  };

  const handleFolderKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleFolderAction();
    if (e.key === "Escape") { setFolderMode(null); setFolderInput(""); }
  };

  const isPending = isCreatingPlaylist || isCreatingFolder;

  // Folder order store
  const { orderedIds, initFromServer } = useFolderOrderStore();
  useEffect(() => {
    if (folders) initFromServer(folders.map(f => f.id));
  }, [folders?.map(f => f.id).join(",")]);

  const orderedFolders = orderedIds
    .map(id => folders?.find(f => f.id === id))
    .filter(Boolean) as NonNullable<typeof folders>;

  const standalonePlaylists = playlists?.filter(p => !p.folderId) ?? [];

  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className={cn(
      "flex flex-col gap-2 p-2 bg-black h-full transition-all duration-200 flex-shrink-0",
      collapsed ? "w-[72px]" : "w-[280px]"
    )}>
      {/* Library Block */}
      <div className="bg-card rounded-xl flex-1 flex flex-col min-h-0">

      {/* ── COLLAPSED VIEW ── */}
      {collapsed && (
        <div className="flex flex-col items-center pt-3 gap-1 flex-1 min-h-0">
          {/* Library icon — click to expand */}
          <button
            onClick={() => setCollapsed(false)}
            title="Expand library"
            className="p-2 rounded-full text-foreground hover:bg-white/10 transition"
          >
            <Library className="w-5 h-5" />
          </button>
          {/* Plus button */}
          <button
            onClick={() => { setDropdownOpen(v => !v); setCreateMode(null); setNewName(""); }}
            title="Create playlist or folder"
            className="p-2 rounded-full text-muted-foreground hover:text-foreground hover:bg-white/10 transition relative"
          >
            <Plus className="w-4 h-4" />
            {dropdownOpen && (
              <div ref={dropdownRef} className="absolute top-full left-full ml-2 w-60 bg-[#282828] rounded-xl shadow-2xl border border-white/10 z-50 overflow-hidden">
                <button
                  onClick={() => { setDropdownOpen(false); setCreateMode("playlist"); }}
                  className="w-full flex items-start gap-4 px-5 py-4 hover:bg-white/10 transition text-left"
                >
                  <div className="w-10 h-10 bg-[#3E3E3E] rounded flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Music2 className="w-5 h-5 text-white" />
                  </div>
                  <div><p className="text-sm font-bold text-foreground">Playlist</p></div>
                </button>
                <div className="h-px bg-white/10 mx-4" />
                <button
                  onClick={() => { setDropdownOpen(false); setCreateMode("folder"); }}
                  className="w-full flex items-start gap-4 px-5 py-4 hover:bg-white/10 transition text-left"
                >
                  <div className="w-10 h-10 bg-[#3E3E3E] rounded flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Folder className="w-5 h-5 text-white" />
                  </div>
                  <div><p className="text-sm font-bold text-foreground">Folder</p></div>
                </button>
              </div>
            )}
          </button>
          {/* Playlist cover art */}
          <div className="flex-1 overflow-y-auto flex flex-col gap-1 pb-4 w-full items-center pt-1">
            {orderedFolders.map(f => (
              <button
                key={f.id}
                onClick={() => { setCollapsed(false); setOpenFolderId(f.id); }}
                title={f.name}
                className="w-10 h-10 rounded flex items-center justify-center bg-[#282828] hover:bg-white/10 transition flex-shrink-0"
              >
                <Folder className="w-5 h-5 text-muted-foreground" />
              </button>
            ))}
            {standalonePlaylists.map(p => (
              <Link key={p.id} href={`/playlist/${p.id}`} title={p.name} className="flex-shrink-0">
                <img src={p.coverUrl} alt={p.name} className="w-10 h-10 rounded object-cover hover:opacity-80 transition" />
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* ── EXPANDED VIEW ── */}
      {!collapsed && (
        <>
        {/* ── Header: library or folder view ── */}
        {openFolder ? (
          /* Folder detail header */
          <div className="p-3 flex items-center gap-1 border-b border-white/5 flex-shrink-0">
            <button
              onClick={() => { setOpenFolderId(null); setFolderMode(null); setFolderInput(""); }}
              className="flex items-center gap-1.5 min-w-0 flex-1 text-foreground hover:text-primary transition"
            >
              <ChevronLeft className="w-4 h-4 flex-shrink-0" />
              <span className="text-sm font-bold truncate">{openFolder.name}</span>
            </button>

            {/* + Create */}
            <div className="relative flex-shrink-0" ref={folderCreateRef}>
              <button
                onClick={() => { setFolderCreateOpen(v => !v); setFolderMenuOpen(false); }}
                className={cn(
                  "flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold transition",
                  folderCreateOpen ? "bg-white/15 text-foreground" : "bg-white/10 hover:bg-white/20 text-foreground"
                )}
              >
                {folderCreateOpen ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                Create
              </button>

              {folderCreateOpen && (
                <div className="absolute left-0 top-full mt-1.5 w-60 bg-[#282828] rounded-xl shadow-2xl border border-white/10 z-50 overflow-hidden">
                  <button
                    onClick={() => { setFolderCreateOpen(false); setFolderMode("createPlaylist"); }}
                    className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/10 transition text-left"
                  >
                    <div className="w-8 h-8 bg-white/10 rounded flex items-center justify-center flex-shrink-0">
                      <Music2 className="w-4 h-4 text-foreground" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-foreground">Playlist</p>
                      <p className="text-xs text-muted-foreground">Create a playlist with songs</p>
                    </div>
                  </button>
                  <div className="h-px bg-white/10 mx-3" />
                  <button
                    onClick={() => { setFolderCreateOpen(false); setFolderMode("createFolder"); }}
                    className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/10 transition text-left"
                  >
                    <div className="w-8 h-8 bg-white/10 rounded flex items-center justify-center flex-shrink-0">
                      <Folder className="w-4 h-4 text-foreground" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-foreground">Folder</p>
                      <p className="text-xs text-muted-foreground">Organise your playlists</p>
                    </div>
                  </button>
                </div>
              )}
            </div>

            {/* ··· menu */}
            <div className="relative flex-shrink-0" ref={folderMenuRef}>
              <button
                onClick={() => { setFolderMenuOpen(v => !v); setFolderCreateOpen(false); }}
                className="w-7 h-7 flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-white/10 transition"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {folderMenuOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-52 bg-[#282828] rounded-xl shadow-2xl border border-white/10 z-50 overflow-hidden py-1">
                  <button
                    onClick={() => { setFolderMenuOpen(false); setFolderMode("rename"); }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-white/10 transition text-left"
                  >
                    <Pencil className="w-3.5 h-3.5 text-muted-foreground" />
                    <span className="text-sm text-foreground">Rename Folder</span>
                  </button>
                  <button
                    onClick={() => { setFolderMenuOpen(false); setFolderMode("confirmDelete"); }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-white/10 transition text-left"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-red-400" />
                    <span className="text-sm text-red-400">Delete</span>
                  </button>
                  <div className="h-px bg-white/10 mx-3 my-1" />
                  <button
                    onClick={() => { setFolderMenuOpen(false); setFolderMode("createFolder"); }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-white/10 transition text-left"
                  >
                    <FolderPlus className="w-3.5 h-3.5 text-muted-foreground" />
                    <span className="text-sm text-foreground">Create Folder</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Library header */
          <div className="p-4 flex items-center justify-between text-muted-foreground font-semibold flex-shrink-0 relative group/libheader">
            <button
              onClick={() => setCollapsed(true)}
              title="Collapse library"
              className="flex items-center gap-2 hover:text-foreground transition"
            >
              <Library className="w-6 h-6 group-hover/libheader:text-foreground transition" />
              <span className="group-hover/libheader:text-foreground transition">Your Library</span>
            </button>
            <div className="flex items-center gap-1" ref={dropdownRef}>
              <button
                onClick={() => { setDropdownOpen(v => !v); setCreateMode(null); setNewName(""); }}
                title="Create playlist or folder"
                className={cn(
                  "p-1.5 hover:bg-white/10 rounded-full hover:text-foreground transition",
                  dropdownOpen && "bg-white/10 text-foreground"
                )}
              >
                <Plus className="w-5 h-5" />
              </button>
              {dropdownOpen && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-[#282828] rounded-xl shadow-2xl border border-white/10 z-50 overflow-hidden">
                  <button
                    onClick={() => { setDropdownOpen(false); setCreateMode("playlist"); setNewName(""); }}
                    className="w-full flex items-start gap-4 px-5 py-4 hover:bg-white/10 transition text-left"
                  >
                    <div className="w-10 h-10 bg-[#3E3E3E] rounded flex items-center justify-center flex-shrink-0 mt-0.5">
                      <Music2 className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-foreground">Playlist</p>
                      <p className="text-xs text-muted-foreground mt-0.5">Create a playlist with songs or episodes</p>
                    </div>
                  </button>
                  <div className="h-px bg-white/10 mx-4" />
                  <button
                    onClick={() => { setDropdownOpen(false); setCreateMode("folder"); setNewName(""); }}
                    className="w-full flex items-start gap-4 px-5 py-4 hover:bg-white/10 transition text-left"
                  >
                    <div className="w-10 h-10 bg-[#3E3E3E] rounded flex items-center justify-center flex-shrink-0 mt-0.5">
                      <Folder className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-foreground">Folder</p>
                      <p className="text-xs text-muted-foreground mt-0.5">Organize your playlists</p>
                    </div>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Filter pills — only in library view */}
        {!openFolder && (
          <div className="px-4 pb-2 flex gap-2 overflow-x-hidden flex-shrink-0">
            <span className="px-3 py-1.5 bg-white/10 text-sm font-medium rounded-full hover:bg-white/20 cursor-pointer transition">Playlists</span>
            <span className="px-3 py-1.5 bg-white/10 text-sm font-medium rounded-full hover:bg-white/20 cursor-pointer transition">Artists</span>
          </div>
        )}

        {/* ── Scrollable content ── */}
        <div className="flex-1 overflow-y-auto mt-1 px-2 pb-4 space-y-0.5">

          {/* ── FOLDER DETAIL VIEW ── */}
          {openFolder ? (
            <>
              {/* Inline action panel (create/rename/delete) */}
              {folderMode && folderMode !== "confirmDelete" && (
                <div className="mb-2 mx-1 bg-white/5 rounded-lg p-3 border border-white/10">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-8 h-8 bg-[#282828] rounded flex items-center justify-center flex-shrink-0">
                      {folderMode === "createPlaylist" ? <Music2 className="w-4 h-4 text-muted-foreground" /> : <FolderPlus className="w-4 h-4 text-muted-foreground" />}
                    </div>
                    <input
                      ref={folderInputRef}
                      value={folderInput}
                      onChange={e => setFolderInput(e.target.value)}
                      onKeyDown={handleFolderKeyDown}
                      placeholder={folderMode === "rename" ? "Folder name" : folderMode === "createPlaylist" ? "Playlist name" : "Folder name"}
                      maxLength={60}
                      className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      onClick={() => { setFolderMode(null); setFolderInput(""); }}
                      className="px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition rounded-full"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleFolderAction}
                      disabled={!folderInput.trim() || isPending || isRenamingFolder}
                      className="px-4 py-1.5 text-xs font-bold bg-white text-black rounded-full hover:scale-105 transition disabled:opacity-40 disabled:hover:scale-100"
                    >
                      {isPending || isRenamingFolder ? "…" : folderMode === "rename" ? "Save" : "Create"}
                    </button>
                  </div>
                </div>
              )}

              {/* Delete confirmation */}
              {folderMode === "confirmDelete" && (
                <div className="mb-2 mx-1 bg-white/5 rounded-lg p-3 border border-red-500/20">
                  <p className="text-xs text-muted-foreground mb-3 text-center">
                    Delete "<span className="text-foreground font-semibold">{openFolder.name}</span>"?
                    <br />Playlists inside will be kept.
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setFolderMode(null)}
                      className="flex-1 px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground border border-white/20 rounded-full transition"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => deleteFolder({ folderId: openFolder.id })}
                      disabled={isDeletingFolder}
                      className="flex-1 px-3 py-1.5 text-xs font-bold bg-red-600 hover:bg-red-500 text-white rounded-full transition disabled:opacity-50"
                    >
                      {isDeletingFolder ? "…" : "Delete"}
                    </button>
                  </div>
                </div>
              )}

              {/* Playlists in folder */}
              {openFolder.playlists.length === 0 ? (
                <div className="py-8 text-center px-2">
                  <p className="text-sm font-bold text-foreground mb-1">This folder looks empty</p>
                  <p className="text-xs text-muted-foreground">Drag playlists here to add them</p>
                </div>
              ) : (
                openFolder.playlists.map(pl => (
                  <PlaylistRow
                    key={pl.id}
                    playlist={pl}
                    folders={folders ?? []}
                    movingPlaylist={movingPlaylist}
                    setMovingPlaylist={setMovingPlaylist}
                    moveToFolder={moveToFolder}
                    onDeleted={invalidateAll}
                  />
                ))
              )}
            </>
          ) : (
            /* ── LIBRARY LIST VIEW ── */
            <>
              {/* Inline create input */}
              {createMode && (
                <div className="mb-2 mx-1 bg-white/5 rounded-lg p-3 border border-white/10">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-9 h-9 bg-[#282828] rounded flex items-center justify-center flex-shrink-0">
                      {createMode === "folder"
                        ? <FolderPlus className="w-4 h-4 text-muted-foreground" />
                        : <Music2 className="w-4 h-4 text-muted-foreground" />}
                    </div>
                    <input
                      ref={inputRef}
                      value={newName}
                      onChange={e => setNewName(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder={createMode === "folder" ? "Folder name" : "Playlist name"}
                      maxLength={60}
                      className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      onClick={() => { setCreateMode(null); setNewName(""); }}
                      className="px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition rounded-full"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleCreate}
                      disabled={!newName.trim() || isPending}
                      className="px-4 py-1.5 text-xs font-bold bg-white text-black rounded-full hover:scale-105 transition disabled:opacity-40 disabled:hover:scale-100"
                    >
                      {isPending ? "Creating…" : "Create"}
                    </button>
                  </div>
                </div>
              )}

              {/* Folders */}
              <SortableContext
                items={(foldersLoading ? [] : orderedFolders).map(f => `folder-sort-${f.id}`)}
                strategy={verticalListSortingStrategy}
              >
                {(foldersLoading ? [] : orderedFolders).map(folder => (
                  <SortableFolderRow
                    key={folder.id}
                    folder={folder}
                    onOpen={() => { setOpenFolderId(folder.id); setFolderMode(null); setFolderInput(""); }}
                  />
                ))}
              </SortableContext>

              {/* Standalone playlists */}
              {(playlistsLoading ? Array.from({ length: 5 }) : standalonePlaylists).map((pl, i) => {
                if (!pl) {
                  return (
                    <div key={i} className="flex items-center gap-3 p-2 animate-pulse">
                      <div className="w-10 h-10 bg-white/10 rounded flex-shrink-0" />
                      <div className="flex flex-col gap-2 flex-1">
                        <div className="h-3 w-24 bg-white/10 rounded" />
                        <div className="h-2 w-16 bg-white/10 rounded" />
                      </div>
                    </div>
                  );
                }
                return (
                  <PlaylistRow
                    key={(pl as Playlist).id}
                    playlist={pl as Playlist}
                    folders={folders ?? []}
                    movingPlaylist={movingPlaylist}
                    setMovingPlaylist={setMovingPlaylist}
                    moveToFolder={moveToFolder}
                    onDeleted={invalidateAll}
                  />
                );
              })}

              {/* Empty state */}
              {!playlistsLoading && !foldersLoading && !standalonePlaylists.length && !(folders?.length) && !createMode && (
                <div className="px-2 py-8 text-center">
                  <p className="text-sm font-semibold text-foreground mb-1">Create your first playlist</p>
                  <p className="text-xs text-muted-foreground mb-4">It's easy, we'll help you</p>
                  <button
                    onClick={() => setCreateMode("playlist")}
                    className="px-4 py-2 bg-white text-black text-sm font-bold rounded-full hover:scale-105 transition"
                  >
                    Create playlist
                  </button>
                </div>
              )}
            </>
          )}
        </div>
        </>
      )}
      {/* END expanded view */}

      </div>
    </div>
  );
}
