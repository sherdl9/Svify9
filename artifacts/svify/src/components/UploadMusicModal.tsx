import { useRef, useState } from "react";
import { Upload, Music2, Image, X, Check, Loader2 } from "lucide-react";
import { useLocalMusicStore } from "@/store/useLocalMusicStore";
import { readAudioDuration, fileToDataUrl, type LocalSongMeta } from "@/lib/localMusicDB";
import { cn } from "@/lib/utils";

interface UploadMusicModalProps {
  onClose: () => void;
}

const DEFAULT_COVER = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200' viewBox='0 0 200 200'%3E%3Crect width='200' height='200' fill='%23282828'/%3E%3Ccircle cx='100' cy='100' r='40' fill='%231DB954'/%3E%3Ccircle cx='100' cy='100' r='16' fill='%23121212'/%3E%3C/svg%3E";

export default function UploadMusicModal({ onClose }: UploadMusicModalProps) {
  const addSong = useLocalMusicStore(s => s.addSong);

  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [artistName, setArtistName] = useState("");
  const [albumTitle, setAlbumTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const audioInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  const handleAudioChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Block any video file
    if (file.type.startsWith("video/")) {
      setError("Video files are not supported. Please upload an audio file (MP3, WAV, FLAC, AAC, OGG, M4A).");
      e.target.value = "";
      return;
    }
    // Reject non-audio files that slipped through the accept filter
    const audioExts = /\.(mp3|wav|flac|aac|ogg|m4a|opus|wma|aiff|aif)$/i;
    if (!file.type.startsWith("audio/") && !audioExts.test(file.name)) {
      setError("Please upload a valid audio file (MP3, WAV, FLAC, AAC, OGG, M4A, etc.).");
      e.target.value = "";
      return;
    }

    setAudioFile(file);
    setError(null);
    // Auto-fill title from filename if empty
    if (!title) {
      const name = file.name.replace(/\.[^.]+$/, "").replace(/[-_]/g, " ");
      setTitle(name);
    }
  };

  const handleCoverChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCoverFile(file);
    const url = URL.createObjectURL(file);
    setCoverPreview(url);
  };

  const handleSave = async () => {
    if (!audioFile) { setError("Please select an MP3 file."); return; }
    if (!title.trim()) { setError("Please enter a song title."); return; }

    setSaving(true);
    setError(null);
    try {
      const duration = await readAudioDuration(audioFile);
      const coverDataUrl = coverFile ? await fileToDataUrl(coverFile) : DEFAULT_COVER;

      const meta: LocalSongMeta = {
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        title: title.trim(),
        artistName: artistName.trim() || "Unknown Artist",
        albumTitle: albumTitle.trim() || "Unknown Album",
        coverDataUrl,
        duration,
        addedAt: Date.now(),
      };

      await addSong(meta, audioFile);
      setDone(true);
      setTimeout(onClose, 800);
    } catch (err) {
      setError("Failed to save the song. Please try again.");
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      {/* Modal — scrollable on mobile so the keyboard doesn't clip it */}
      <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center pointer-events-none overflow-y-auto">
        <div
          className="bg-[#1a1a1a] rounded-t-2xl md:rounded-2xl shadow-2xl w-full max-w-md pointer-events-auto border border-white/10 overflow-hidden mb-0 md:my-4 mx-0 md:mx-4"
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-5 border-b border-white/10">
            <h2 className="text-lg font-bold">Upload Music</h2>
            <button
              onClick={onClose}
              className="p-1.5 hover:bg-white/10 rounded-full transition text-muted-foreground hover:text-foreground"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-6 space-y-5">
            {/* Cover art + audio side by side */}
            <div className="flex gap-4">
              {/* Cover image picker */}
              <button
                onClick={() => coverInputRef.current?.click()}
                className="relative w-28 h-28 rounded-lg overflow-hidden flex-shrink-0 group border border-white/10 hover:border-primary/50 active:border-primary/50 transition"
              >
                <img
                  src={coverPreview ?? DEFAULT_COVER}
                  alt="Cover"
                  className="w-full h-full object-cover"
                />
                {/* Always visible on mobile, hover-only on desktop */}
                <div className="absolute inset-0 bg-black/50 flex flex-col items-center justify-center gap-1 md:opacity-0 md:group-hover:opacity-100 transition">
                  <Image className="w-5 h-5 text-white" />
                  <span className="text-xs text-white font-medium">Cover Art</span>
                </div>
              </button>
              <input ref={coverInputRef} type="file" accept="image/*" className="hidden" onChange={handleCoverChange} />

              {/* Audio file picker */}
              <div className="flex-1 flex flex-col gap-2">
                <input
                  ref={audioInputRef}
                  type="file"
                  accept="audio/mpeg,audio/mp3,audio/wav,audio/wave,audio/flac,audio/x-flac,audio/aac,audio/ogg,audio/x-m4a,audio/mp4,.mp3,.wav,.flac,.aac,.ogg,.m4a,.opus,.wma,.aiff"
                  className="hidden"
                  onChange={handleAudioChange}
                />
                <button
                  onClick={() => audioInputRef.current?.click()}
                  className={cn(
                    "flex-1 rounded-lg border-2 border-dashed transition flex flex-col items-center justify-center gap-2 p-4",
                    audioFile
                      ? "border-primary/50 bg-primary/5"
                      : "border-white/10 hover:border-primary/40 hover:bg-white/5"
                  )}
                >
                  {audioFile ? (
                    <>
                      <Music2 className="w-6 h-6 text-primary" />
                      <span className="text-xs text-primary font-medium text-center leading-tight truncate max-w-full px-1">
                        {audioFile.name}
                      </span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-6 h-6 text-muted-foreground" />
                      <span className="text-xs text-muted-foreground text-center">
                        Tap to select audio file
                      </span>
                    </>
                  )}
                </button>
                <p className="text-xs text-muted-foreground text-center">
                  Tap cover art to change it
                </p>
              </div>
            </div>

            {/* Metadata fields */}
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block mb-1.5">
                  Song Title *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder="Enter song title"
                  className="w-full bg-[#282828] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 transition"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block mb-1.5">
                  Artist
                </label>
                <input
                  type="text"
                  value={artistName}
                  onChange={e => setArtistName(e.target.value)}
                  placeholder="Unknown Artist"
                  className="w-full bg-[#282828] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 transition"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block mb-1.5">
                  Album
                </label>
                <input
                  type="text"
                  value={albumTitle}
                  onChange={e => setAlbumTitle(e.target.value)}
                  placeholder="Unknown Album"
                  className="w-full bg-[#282828] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 transition"
                />
              </div>
            </div>

            {error && (
              <p className="text-red-400 text-sm bg-red-400/10 rounded-lg px-3 py-2">{error}</p>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 pb-6 flex gap-3">
            <button
              onClick={onClose}
              className="flex-1 py-2.5 rounded-full border border-white/20 text-sm font-semibold text-foreground hover:bg-white/10 transition"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving || done || !audioFile}
              className={cn(
                "flex-1 py-2.5 rounded-full text-sm font-bold transition flex items-center justify-center gap-2",
                done
                  ? "bg-primary/60 text-black cursor-default"
                  : "bg-primary hover:bg-primary/90 text-black disabled:opacity-50 disabled:cursor-not-allowed"
              )}
            >
              {done ? (
                <><Check className="w-4 h-4" /> Saved!</>
              ) : saving ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Saving…</>
              ) : (
                "Add to Library"
              )}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
