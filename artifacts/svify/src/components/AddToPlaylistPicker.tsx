import { useState } from "react";
import { X, Music2, Check, Plus } from "lucide-react";
import { useGetPlaylists, useAddSongToPlaylist } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

interface AddToPlaylistPickerProps {
  songId: number;
  songTitle: string;
  onClose: () => void;
}

export default function AddToPlaylistPicker({ songId, songTitle, onClose }: AddToPlaylistPickerProps) {
  const [added, setAdded] = useState<Set<number>>(new Set());
  const queryClient = useQueryClient();

  const { data: playlists, isLoading } = useGetPlaylists();

  const { mutate: addSong, isPending } = useAddSongToPlaylist({
    mutation: {
      onSuccess: (_, vars) => {
        setAdded(prev => new Set([...prev, vars.playlistId]));
        queryClient.invalidateQueries({ queryKey: [`/api/playlists/${vars.playlistId}`] });
        queryClient.invalidateQueries({ queryKey: ["/api/playlists"] });
        toast.success("Added to playlist");
      },
      onError: () => toast.error("Song may already be in that playlist"),
    },
  });

  return (
    <>
      <div className="fixed inset-0 bg-black/60 z-50 backdrop-blur-sm" onClick={onClose} />
      <div className="fixed inset-x-4 top-[15%] bottom-[10%] md:inset-auto md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:w-[400px] md:max-h-[70vh] bg-[#282828] rounded-2xl z-50 flex flex-col shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 flex-shrink-0">
          <div>
            <h2 className="text-base font-bold text-foreground">Add to playlist</h2>
            <p className="text-xs text-muted-foreground truncate mt-0.5 max-w-[260px]">{songTitle}</p>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-white/10 rounded-full transition text-muted-foreground hover:text-foreground flex-shrink-0">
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
          ) : playlists?.length === 0 ? (
            <div className="flex flex-col items-center py-12 gap-3 text-center">
              <Music2 className="w-10 h-10 text-muted-foreground/30" />
              <p className="text-sm text-muted-foreground">No playlists yet</p>
            </div>
          ) : (
            playlists?.map(pl => {
              const isAdded = added.has(pl.id);
              return (
                <button
                  key={pl.id}
                  onClick={() => !isAdded && !isPending && addSong({ playlistId: pl.id, data: { songId } })}
                  disabled={isAdded || isPending}
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/10 transition text-left disabled:cursor-default"
                >
                  <img src={pl.coverUrl} alt={pl.name} className="w-12 h-12 rounded object-cover flex-shrink-0 shadow" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-foreground truncate">{pl.name}</p>
                    <p className="text-xs text-muted-foreground">{pl.songCount} songs</p>
                  </div>
                  <div className={`w-6 h-6 flex items-center justify-center rounded-full flex-shrink-0 transition ${
                    isAdded ? "bg-primary" : "border border-white/30 hover:border-white"
                  }`}>
                    {isAdded ? <Check className="w-3.5 h-3.5 text-black" /> : <Plus className="w-3.5 h-3.5 text-foreground" />}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </>
  );
}
