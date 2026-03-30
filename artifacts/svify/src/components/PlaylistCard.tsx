import { Play, Pause } from "lucide-react";
import { Link } from "wouter";
import { usePlayerStore } from "@/store/usePlayerStore";
import type { Playlist, Album } from "@workspace/api-client-react";

interface PlaylistCardProps {
  item: Playlist | Album;
  type: 'playlist' | 'album';
  subtitle?: string;
}

export default function PlaylistCard({ item, type, subtitle }: PlaylistCardProps) {
  // Stub player logic for card play button
  const { currentSong, isPlaying } = usePlayerStore();
  
  // Assume a song from this playlist is playing if IDs match somehow (mock implementation)
  const isPlayingThis = false; // Requires actual API linking

  const isPlaylist = type === 'playlist';
  const displayTitle = isPlaylist ? (item as Playlist).name : (item as Album).title;
  const linkHref = `/${type}/${item.id}`;
  
  return (
    <Link href={linkHref} className="bg-secondary/40 hover:bg-secondary p-4 rounded-xl flex flex-col gap-4 group transition-all duration-300 cursor-pointer relative">
      <div className="relative w-full aspect-square shadow-lg shadow-black/40 overflow-hidden">
        <img 
          src={item.coverUrl} 
          alt={displayTitle}
          className={`w-full h-full object-cover ${type === 'artist' ? 'rounded-full' : 'rounded-md'}`}
        />
        <button 
          onClick={(e) => { e.preventDefault(); /* play playlist */ }}
          className={`absolute bottom-2 right-2 w-12 h-12 bg-primary text-black rounded-full flex items-center justify-center shadow-xl opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 hover:scale-105 hover:bg-primary/90 transition-all duration-300 z-10`}
        >
          {isPlayingThis ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current ml-1" />}
        </button>
      </div>
      
      <div className="flex flex-col gap-1">
        <h3 className="font-bold text-foreground truncate">{displayTitle}</h3>
        <p className="text-sm text-muted-foreground line-clamp-2">
          {subtitle || (isPlaylist ? (item as Playlist).description : (item as Album).artistName)}
        </p>
      </div>
    </Link>
  );
}
