import { useState, type ReactNode } from "react";
import {
  DndContext,
  DragOverlay as DndDragOverlay,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
  closestCenter,
} from "@dnd-kit/core";
import { useAddSongToPlaylist, useUpdatePlaylistFolder } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useFolderOrderStore } from "@/store/useFolderOrderStore";

export type DragItemData =
  | { kind: "song"; id: number; title: string; coverUrl: string; artistName: string }
  | { kind: "playlist"; id: number; name: string; coverUrl: string }
  | { kind: "folder"; id: number; name: string };

export default function DragDropProvider({ children }: { children: ReactNode }) {
  const [dragging, setDragging] = useState<DragItemData | null>(null);
  const queryClient = useQueryClient();
  const { reorder: reorderFolders } = useFolderOrderStore();

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 280, tolerance: 10 } }),
  );

  const { mutate: addSong } = useAddSongToPlaylist({
    mutation: {
      onSuccess: (_, vars) => {
        queryClient.invalidateQueries({ queryKey: [`/api/playlists/${vars.playlistId}`] });
        queryClient.invalidateQueries({ queryKey: ["/api/playlists"] });
        toast.success("Song added to playlist");
      },
      onError: () => toast.error("Song may already be in that playlist"),
    },
  });

  const { mutate: movePlaylist } = useUpdatePlaylistFolder({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["/api/playlists"] });
        queryClient.invalidateQueries({ queryKey: ["/api/folders"] });
        toast.success("Playlist moved");
      },
      onError: () => toast.error("Couldn't move playlist"),
    },
  });

  const handleDragStart = ({ active }: DragStartEvent) => {
    setDragging(active.data.current as DragItemData);
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(null);
    if (!over) return;

    const drag = active.data.current as DragItemData;
    const drop = over.data.current as { kind: string; id: number; name: string } | undefined;
    if (!drop) return;

    if (drag.kind === "song" && drop.kind === "playlist-drop") {
      addSong({ playlistId: drop.id, data: { songId: drag.id } });
    } else if (drag.kind === "playlist" && drop.kind === "folder") {
      movePlaylist({ playlistId: drag.id, folderId: drop.id });
    } else if (drag.kind === "folder" && drop.kind === "folder" && drag.id !== drop.id) {
      reorderFolders(drag.id, drop.id);
    }
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      {children}
      <DndDragOverlay dropAnimation={{ duration: 120, easing: "ease" }}>
        {dragging && (
          <DragGhost item={dragging} />
        )}
      </DndDragOverlay>
    </DndContext>
  );
}

function DragGhost({ item }: { item: DragItemData }) {
  if (item.kind === "folder") {
    return (
      <div className="flex items-center gap-3 bg-[#282828] border border-white/20 rounded-xl px-3 py-2.5 shadow-2xl shadow-black/70 max-w-[230px] pointer-events-none">
        <div className="w-10 h-10 bg-primary/20 rounded flex items-center justify-center flex-shrink-0">
          <svg className="w-5 h-5 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />
          </svg>
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground truncate leading-tight">{item.name}</p>
          <p className="text-xs text-muted-foreground mt-0.5">Folder</p>
        </div>
      </div>
    );
  }

  const label = item.kind === "song" ? item.artistName : "Playlist";
  const title = item.kind === "song" ? item.title : item.name;
  const cover = item.kind === "song" ? item.coverUrl : item.coverUrl;

  return (
    <div className="flex items-center gap-3 bg-[#282828] border border-white/20 rounded-xl px-3 py-2.5 shadow-2xl shadow-black/70 max-w-[230px] pointer-events-none">
      <img
        src={cover}
        alt={title}
        className="w-10 h-10 rounded object-cover flex-shrink-0"
      />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-foreground truncate leading-tight">{title}</p>
        <p className="text-xs text-muted-foreground truncate mt-0.5">{label}</p>
      </div>
    </div>
  );
}
