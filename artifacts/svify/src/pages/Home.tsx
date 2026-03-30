import { useState, useEffect } from "react";
import TopBar from "@/components/TopBar";
import JamTab from "@/components/JamTab";
import LocalSongsList from "@/components/LocalSongsList";
import UploadMusicModal from "@/components/UploadMusicModal";
import { Play, Music2, Upload } from "lucide-react";
import { Link } from "wouter";
import { useGetHomeData } from "@workspace/api-client-react";
import { useLocalMusicStore } from "@/store/useLocalMusicStore";

type Tab = "music" | "jam";

export default function Home() {
  const [activeTab, setActiveTab] = useState<Tab>("music");
  const [autoJamId, setAutoJamId] = useState<string | null>(null);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const { data, isLoading } = useGetHomeData();
  const { songs: localSongs, load: loadLocalSongs } = useLocalMusicStore();

  useEffect(() => { loadLocalSongs(); }, [loadLocalSongs]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const jamId = params.get("jam");
    if (jamId) {
      setActiveTab("jam");
      setAutoJamId(jamId);
      // Clean URL so refreshing doesn't retrigger
      const clean = window.location.pathname;
      window.history.replaceState({}, "", clean);
    }
  }, []);

  return (
    <>
      {/* Desktop gradient header */}
      <div className="hidden md:block absolute top-0 left-0 w-full h-[332px] bg-gradient-to-b from-indigo-800/40 via-card/80 to-card -z-10 pointer-events-none transition-colors duration-1000" />

      {/* Desktop TopBar */}
      <div className="hidden md:block">
        <TopBar transparent />
      </div>

      {/* Tab pills — mobile & desktop */}
      <div className="flex items-center gap-2 px-4 md:px-6 pt-2 pb-2 md:pt-6 md:pb-0">
        <button
          onClick={() => setActiveTab("music")}
          className={`px-4 py-1.5 text-sm font-semibold rounded-full transition ${
            activeTab === "music"
              ? "bg-white text-black"
              : "bg-white/10 text-white hover:bg-white/20"
          }`}
        >
          Music
        </button>
        <button
          onClick={() => setActiveTab("jam")}
          className={`px-4 py-1.5 text-sm font-semibold rounded-full transition ${
            activeTab === "jam"
              ? "bg-primary text-black"
              : "bg-white/10 text-white hover:bg-white/20"
          }`}
        >
          Jam
        </button>
      </div>

      {activeTab === "jam" ? (
        <div className="px-4 md:px-6 py-4 pb-28 md:pb-12">
          <JamTab autoJamId={autoJamId} onAutoJoinDone={() => setAutoJamId(null)} />
        </div>
      ) : (
        <div className="px-4 md:px-6 py-3 md:py-4 flex flex-col gap-6 md:gap-8 pb-4 md:pb-12 z-10">

          {/* Quick Access — desktop grid */}
          <section className="hidden md:block">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {isLoading ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="h-16 bg-white/5 rounded flex items-center gap-4 animate-pulse">
                    <div className="w-16 h-16 bg-white/10 rounded-l" />
                    <div className="h-3 w-1/2 bg-white/10 rounded" />
                  </div>
                ))
              ) : (
                data?.featuredPlaylists?.slice(0, 8).map(playlist => (
                  <Link key={playlist.id} href={`/playlist/${playlist.id}`} className="group h-16 bg-white/5 hover:bg-white/20 transition-colors rounded flex items-center overflow-hidden relative cursor-pointer shadow-sm">
                    <img src={playlist.coverUrl} alt={playlist.name} className="h-16 w-16 shadow-[4px_0_10px_rgba(0,0,0,0.3)] object-cover flex-shrink-0" />
                    <span className="font-bold text-sm ml-4 truncate pr-12 text-foreground drop-shadow-sm">{playlist.name}</span>
                    <button className="absolute right-3 w-10 h-10 bg-primary text-black rounded-full flex items-center justify-center shadow-lg opacity-0 group-hover:opacity-100 hover:scale-105 transition-all duration-300">
                      <Play className="w-5 h-5 fill-current" />
                    </button>
                  </Link>
                ))
              )}
            </div>
          </section>

          {/* Mobile Quick Access — 2 col grid */}
          <section className="md:hidden">
            <div className="grid grid-cols-2 gap-2">
              {isLoading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-14 bg-white/5 rounded-md flex items-center gap-3 animate-pulse">
                    <div className="w-14 h-14 bg-white/10 rounded-l-md flex-shrink-0" />
                    <div className="h-3 w-2/3 bg-white/10 rounded" />
                  </div>
                ))
              ) : (
                data?.featuredPlaylists?.slice(0, 6).map(playlist => (
                  <Link
                    key={playlist.id}
                    href={`/playlist/${playlist.id}`}
                    className="h-14 bg-white/10 hover:bg-white/15 active:bg-white/20 transition-colors rounded-md flex items-center overflow-hidden gap-0"
                  >
                    <img src={playlist.coverUrl} alt={playlist.name} className="h-14 w-14 object-cover rounded-l-md flex-shrink-0" />
                    <span className="font-bold text-xs px-3 truncate text-foreground leading-tight">{playlist.name}</span>
                  </Link>
                ))
              )}
            </div>
          </section>

          {/* Local Music */}
          <section>
            {/* Header */}
            <div className="flex items-center justify-between mb-3 md:mb-4">
              <div className="flex items-center gap-2 md:gap-3">
                <Music2 className="w-5 h-5 md:w-6 md:h-6 text-primary" />
                <h2 className="text-xl md:text-2xl font-bold">Local Music</h2>
                {localSongs.length > 0 && (
                  <span className="text-xs md:text-sm text-muted-foreground">({localSongs.length} songs)</span>
                )}
              </div>
              <button
                onClick={() => setShowUploadModal(true)}
                className="flex items-center gap-1.5 md:gap-2 px-3 md:px-4 py-1.5 md:py-2 rounded-full bg-primary text-black text-xs md:text-sm font-bold hover:bg-primary/90 transition"
              >
                <Upload className="w-3.5 h-3.5 md:w-4 md:h-4" />
                <span className="hidden sm:inline">Upload MP3</span>
                <span className="sm:hidden">Upload</span>
              </button>
            </div>

            {localSongs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 md:py-16 gap-4 border border-dashed border-white/10 rounded-xl">
                <div className="w-14 h-14 md:w-16 md:h-16 rounded-full bg-primary/10 flex items-center justify-center">
                  <Music2 className="w-7 h-7 md:w-8 md:h-8 text-primary" />
                </div>
                <div className="text-center px-4">
                  <p className="text-sm md:text-base font-semibold text-foreground">No local songs yet</p>
                  <p className="text-xs md:text-sm text-muted-foreground mt-1">
                    Upload MP3 files from your device — they're stored right here.
                  </p>
                </div>
                <button
                  onClick={() => setShowUploadModal(true)}
                  className="px-5 md:px-6 py-2 md:py-2.5 rounded-full bg-white text-black text-sm font-bold hover:bg-gray-200 transition"
                >
                  Upload your first song
                </button>
              </div>
            ) : (
              <LocalSongsList />
            )}
          </section>

        </div>
      )}

      {showUploadModal && <UploadMusicModal onClose={() => setShowUploadModal(false)} />}
    </>
  );
}
