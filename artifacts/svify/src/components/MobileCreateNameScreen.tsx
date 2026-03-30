import { useState, useRef, useEffect } from "react";
import { X } from "lucide-react";
import { useLocation } from "wouter";
import { useMobileCreateStore } from "@/store/useMobileCreateStore";
import {
  useCreatePlaylist,
  useCreateFolder,
  useGetPlaylists,
  useGetFolders,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

export default function MobileCreateNameScreen() {
  const { nameScreenOpen, createType, closeNameScreen } = useMobileCreateStore();
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();

  const { data: playlists } = useGetPlaylists();
  const { data: folders } = useGetFolders();

  const defaultName =
    createType === "playlist"
      ? `My Playlist #${(playlists?.length ?? 0) + 1}`
      : `My Folder #${(folders?.length ?? 0) + 1}`;

  const [name, setName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  // Reset name when screen opens
  useEffect(() => {
    if (nameScreenOpen) {
      setName(defaultName);
      // Focus and select all after a short delay for keyboard
      setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 100);
    }
  }, [nameScreenOpen]);

  // Update name when defaultName changes (e.g. after playlists load)
  useEffect(() => {
    if (nameScreenOpen) setName(defaultName);
  }, [defaultName]);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/playlists"] });
    queryClient.invalidateQueries({ queryKey: ["/api/folders"] });
  };

  const { mutate: createPlaylistMutation, isPending: isCreatingPlaylist } = useCreatePlaylist({
    mutation: {
      onSuccess: () => {
        invalidateAll();
        navigate("/library");
        closeNameScreen();
      },
    },
  });

  const { mutate: createFolderMutation, isPending: isCreatingFolder } = useCreateFolder({
    mutation: {
      onSuccess: () => {
        invalidateAll();
        navigate("/library");
        closeNameScreen();
      },
    },
  });

  const isPending = isCreatingPlaylist || isCreatingFolder;

  const handleCreate = () => {
    const trimmed = name.trim();
    if (!trimmed || isPending) return;
    if (createType === "playlist") {
      createPlaylistMutation({ data: { name: trimmed, description: "", isPublic: true } });
    } else {
      createFolderMutation({ name: trimmed });
    }
  };

  if (!nameScreenOpen) return null;

  return (
    <div className="fixed inset-0 z-50 md:hidden flex flex-col bg-[#1a1a1a]">
      {/* Top bar */}
      <div className="flex items-center justify-end px-5 pt-5 pb-2">
        <button
          onClick={closeNameScreen}
          className="w-9 h-9 flex items-center justify-center text-muted-foreground hover:text-foreground transition"
        >
          <X className="w-6 h-6" />
        </button>
      </div>

      {/* Content — vertically centered in remaining space */}
      <div className="flex-1 flex flex-col items-center justify-center px-8 gap-8 -mt-16">
        <p className="text-xl font-semibold text-foreground text-center">
          {createType === "playlist" ? "Give your playlist a name" : "Give your folder a name"}
        </p>

        {/* Input */}
        <input
          ref={inputRef}
          value={name}
          onChange={e => setName(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") handleCreate(); }}
          maxLength={60}
          className={[
            "w-full bg-transparent text-2xl font-semibold text-foreground text-center outline-none",
            "border-b-2 border-primary pb-2 caret-primary",
            "placeholder:text-muted-foreground",
          ].join(" ")}
          style={{ caretColor: "#1DB954" }}
        />

        {/* Create button */}
        <button
          onClick={handleCreate}
          disabled={!name.trim() || isPending}
          className="px-12 py-4 bg-primary text-black font-bold text-base rounded-full hover:scale-105 active:scale-95 transition disabled:opacity-40 disabled:hover:scale-100 disabled:active:scale-100"
        >
          {isPending ? "Creating…" : "Create"}
        </button>
      </div>
    </div>
  );
}
