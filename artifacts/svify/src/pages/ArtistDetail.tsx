import TopBar from "@/components/TopBar";
import SongList from "@/components/SongList";
import PlaylistCard from "@/components/PlaylistCard";
import { Play, Pause, MoreHorizontal } from "lucide-react";
import { useParams } from "wouter";
import { useGetArtist } from "@workspace/api-client-react";
import { usePlayerStore } from "@/store/usePlayerStore";

export default function ArtistDetail() {
  const { id } = useParams();
  const artistId = parseInt(id || "1", 10);
  const { data: artist, isLoading, error } = useGetArtist(artistId);
  const { isPlaying, currentSong } = usePlayerStore();

  if (isLoading || !artist) {
    return (
      <>
        <TopBar transparent />
        <div className="p-8 h-[300px] w-full bg-white/5 animate-pulse" />
      </>
    );
  }

  const isPlayingThis = currentSong?.artistId === artist.id;

  return (
    <>
      {/* Artist Hero Banner */}
      <div 
        className="absolute top-0 left-0 w-full h-[400px] -z-10 pointer-events-none transition-colors duration-1000 bg-cover bg-center"
        style={{ backgroundImage: `url(${artist.avatarUrl})` }}
      >
        <div className="absolute inset-0 bg-gradient-to-t from-card via-card/40 to-transparent" />
      </div>
      
      <TopBar transparent />

      <div className="px-6 flex flex-col pt-[120px]">
        {/* Artist Info */}
        <div className="flex flex-col gap-2 mb-8">
          <div className="flex items-center gap-2 text-sm font-bold bg-white/20 w-max px-2 py-1 rounded">
            <span className="text-blue-400">✓</span> Verified Artist
          </div>
          <h1 className="text-6xl md:text-8xl font-extrabold tracking-tighter mb-2 break-words drop-shadow-xl">{artist.name}</h1>
          <p className="text-white font-medium">{artist.monthlyListeners.toLocaleString()} monthly listeners</p>
        </div>

        <div className="bg-card w-[calc(100%+3rem)] -ml-6 px-6 pb-8 min-h-screen">
          {/* Action Bar */}
          <div className="flex items-center gap-6 py-6">
            <button className="w-14 h-14 bg-primary text-black rounded-full flex items-center justify-center hover:scale-105 hover:bg-primary/90 transition shadow-xl">
              {isPlayingThis ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current ml-1" />}
            </button>
            <button className="border border-white/30 text-white font-bold text-sm px-4 py-1.5 rounded-full hover:border-white transition">
              Follow
            </button>
            <button className="text-white/70 hover:text-white transition">
              <MoreHorizontal className="w-8 h-8" />
            </button>
          </div>

          <div className="flex flex-col lg:flex-row gap-8">
            {/* Top Songs */}
            <div className="flex-1">
              <h2 className="text-2xl font-bold mb-4">Popular</h2>
              <div className="flex flex-col mb-8">
                <SongList songs={artist.topSongs.slice(0, 5)} />
              </div>
              <button className="text-sm font-bold text-white/70 hover:text-white -mt-4 mb-8">See more</button>
            </div>

            {/* Artist Pick / Bio */}
            <div className="w-full lg:w-80 flex flex-col gap-6">
              <div className="bg-secondary/30 p-4 rounded-xl">
                <h3 className="font-bold mb-2">Artist Pick</h3>
                <div className="flex items-center gap-4">
                  <img src={artist.albums[0]?.coverUrl} className="w-20 h-20 rounded" alt="Pick" />
                  <div className="flex flex-col">
                    <span className="font-medium hover:underline cursor-pointer">{artist.albums[0]?.title}</span>
                    <span className="text-xs text-muted-foreground">Album</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Discography */}
          <section className="mt-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-2xl font-bold hover:underline cursor-pointer">Discography</h2>
              <button className="text-sm font-bold text-muted-foreground hover:underline">Show all</button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-6">
              {artist.albums.map(album => (
                <PlaylistCard key={album.id} item={album} type="album" subtitle={`${new Date(album.releaseDate).getFullYear()} • Album`} />
              ))}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
