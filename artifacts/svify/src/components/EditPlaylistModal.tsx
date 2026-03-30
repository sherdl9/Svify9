import { useState, useRef } from "react";
import { X, Lock, Globe, Loader2, Check } from "lucide-react";
import { useUpdatePlaylist } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/utils";

const DEFAULT_COVER = "/playlist-default-cover.jpg";

interface Props {
  playlistId: number;
  initialName: string;
  initialDescription: string;
  initialCoverUrl: string;
  initialIsPublic: boolean;
  onClose: () => void;
}

export default function EditPlaylistModal({
  playlistId,
  initialName,
  initialDescription,
  initialCoverUrl,
  initialIsPublic,
  onClose,
}: Props) {
  const queryClient = useQueryClient();
  const coverInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription ?? "");
  const [coverUrl, setCoverUrl] = useState(initialCoverUrl || DEFAULT_COVER);
  const [isPublic, setIsPublic] = useState(initialIsPublic);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { mutate: updatePlaylist, isPending } = useUpdatePlaylist({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: [`/api/playlists/${playlistId}`] });
        queryClient.invalidateQueries({ queryKey: ["/api/playlists"] });
        queryClient.invalidateQueries({ queryKey: ["/api/folders"] });
        setDone(true);
        setTimeout(onClose, 700);
      },
      onError: () => setError("Failed to save. Please try again."),
    },
  });

  const handleCoverChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = ev => {
      if (ev.target?.result) setCoverUrl(ev.target.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = () => {
    if (!name.trim()) { setError("Playlist name cannot be empty."); return; }
    setError(null);
    updatePlaylist({ playlistId, data: { name: name.trim(), description, coverUrl, isPublic } });
  };

  const isDefault = coverUrl === DEFAULT_COVER;

  return (
    <>
      <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
        <div
          className="bg-[#282828] rounded-xl shadow-2xl w-full max-w-lg pointer-events-auto border border-white/10 overflow-hidden"
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-5">
            <h2 className="text-xl font-bold">Edit details</h2>
            <button
              onClick={onClose}
              className="p-1.5 hover:bg-white/10 rounded-full transition text-white/60 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="px-6 pb-4 flex gap-5">
            {/* Cover image */}
            <div className="flex-shrink-0 flex flex-col items-center gap-2">
              <button
                onClick={() => coverInputRef.current?.click()}
                className="relative w-44 h-44 rounded overflow-hidden group shadow-2xl flex-shrink-0"
                title="Choose photo"
              >
                <img
                  src={coverUrl}
                  alt="Cover"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center gap-2 opacity-0 group-hover:opacity-100 transition">
                  <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Zm0 0L19.5 7.125" />
                  </svg>
                  <span className="text-sm font-semibold text-white">Choose photo</span>
                </div>
              </button>
              <input ref={coverInputRef} type="file" accept="image/*" className="hidden" onChange={handleCoverChange} />
              {!isDefault && (
                <button
                  onClick={() => setCoverUrl(DEFAULT_COVER)}
                  className="text-xs text-muted-foreground hover:text-white transition"
                >
                  Remove photo
                </button>
              )}
            </div>

            {/* Fields */}
            <div className="flex-1 flex flex-col gap-3 min-w-0">
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                maxLength={80}
                placeholder="Add a name"
                className="w-full bg-[#3E3E3E] border border-transparent focus:border-white/30 rounded px-3 py-2.5 text-sm text-white placeholder:text-white/40 outline-none transition"
              />
              <textarea
                value={description}
                onChange={e => setDescription(e.target.value)}
                maxLength={300}
                rows={5}
                placeholder="Add an optional description"
                className="w-full bg-[#3E3E3E] border border-transparent focus:border-white/30 rounded px-3 py-2.5 text-sm text-white placeholder:text-white/40 outline-none resize-none transition"
              />
            </div>
          </div>

          {error && (
            <p className="mx-6 mb-2 text-sm text-red-400 bg-red-400/10 rounded px-3 py-2">{error}</p>
          )}

          {/* Footer */}
          <div className="flex items-center justify-between px-6 pb-6 pt-2 gap-4">
            <button
              onClick={() => setIsPublic(v => !v)}
              className={cn(
                "flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold border transition",
                isPublic
                  ? "border-white/30 text-white/80 hover:border-white hover:text-white"
                  : "border-primary/50 text-primary hover:border-primary"
              )}
            >
              {isPublic ? <Globe className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
              {isPublic ? "Make private" : "Make public"}
            </button>

            <button
              onClick={handleSave}
              disabled={isPending || done || !name.trim()}
              className={cn(
                "px-8 py-2.5 rounded-full text-sm font-bold transition flex items-center gap-2",
                done
                  ? "bg-primary/60 text-black cursor-default"
                  : "bg-white text-black hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
              )}
            >
              {done ? <><Check className="w-4 h-4" /> Saved</> : isPending ? <><Loader2 className="w-4 h-4 animate-spin" /> Saving…</> : "Save"}
            </button>
          </div>

          <p className="px-6 pb-5 text-[11px] text-white/40 leading-tight">
            By proceeding, you agree to give Svify access to the image you choose to upload.
            Please make sure you have the right to upload the image.
          </p>
        </div>
      </div>
    </>
  );
}
