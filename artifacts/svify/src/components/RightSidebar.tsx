import { useEffect } from "react";
import { usePlayerStore } from "@/store/usePlayerStore";
import { usePanelStore } from "@/store/usePanelStore";
import { X, MoreHorizontal } from "lucide-react";
import { Link } from "wouter";

export default function RightSidebar() {
  const { currentSong } = usePlayerStore();
  const { nowPlayingOpen, openNowPlaying, closeNowPlaying } = usePanelStore();

  useEffect(() => {
    if (currentSong) {
      openNowPlaying();
    }
  }, [currentSong?.id]);

  if (!currentSong || !nowPlayingOpen) return null;

  return (
    <div className="w-[300px] bg-card rounded-xl m-2 ml-0 p-4 flex flex-col gap-6 overflow-y-auto border border-border hidden lg:flex">
      <div className="flex items-center justify-between font-bold text-sm">
        <Link href={`/album/${currentSong.albumId}`} className="hover:underline">
          {currentSong.albumTitle}
        </Link>
        <div className="flex items-center gap-2">
          <button className="text-muted-foreground hover:text-foreground transition p-1 rounded-full hover:bg-white/10">
            <MoreHorizontal className="w-5 h-5" />
          </button>
          <button
            onClick={closeNowPlaying}
            className="text-muted-foreground hover:text-foreground transition p-1 rounded-full hover:bg-white/10"
            aria-label="Close Now Playing"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <img
        src={currentSong.coverUrl}
        alt={currentSong.title}
        className="w-full aspect-square object-cover rounded-lg shadow-xl"
      />

      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-bold hover:underline cursor-pointer">{currentSong.title}</h2>
        <Link href={`/artist/${currentSong.artistId}`} className="text-muted-foreground hover:underline hover:text-foreground font-medium transition">
          {currentSong.artistName}
        </Link>
      </div>

      <div className="bg-secondary/50 rounded-xl p-4 flex flex-col gap-3 group cursor-pointer hover:bg-secondary transition relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-16 bg-gradient-to-b from-primary/20 to-transparent opacity-50 z-0" />
        <span className="font-bold text-sm z-10">About the artist</span>
        <img
          src={`https://picsum.photos/seed/${currentSong.artistId}/300/150`}
          alt={currentSong.artistName}
          className="w-full h-32 object-cover rounded-lg shadow z-10"
        />
        <div className="z-10">
          <Link href={`/artist/${currentSong.artistId}`} className="font-bold text-lg hover:underline block">{currentSong.artistName}</Link>
          <span className="text-muted-foreground text-sm">1,245,678 monthly listeners</span>
        </div>
      </div>
    </div>
  );
}
