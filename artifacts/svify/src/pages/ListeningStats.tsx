import { useEffect, useState, useCallback } from "react";
import { ArrowLeft, Music2 } from "lucide-react";
import { useAuthStore } from "@/store/useAuthStore";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

interface SongStat {
  songTitle: string;
  artistName: string;
  coverUrl: string;
  playCount: number;
}

interface WeekData {
  songs: SongStat[];
  dateRange: string;
}

interface StatsData {
  thisWeek: WeekData;
  lastWeek: WeekData;
  topSong: SongStat | null;
}

function SongRow({ song, rank }: { song: SongStat; rank: number }) {
  return (
    <div className="flex items-center gap-3 py-2.5 px-1">
      <span className="text-sm font-bold text-muted-foreground w-5 text-center flex-shrink-0">{rank}</span>
      {song.coverUrl ? (
        <img src={song.coverUrl} alt={song.songTitle} className="w-11 h-11 rounded object-cover flex-shrink-0" />
      ) : (
        <div className="w-11 h-11 rounded bg-white/10 flex items-center justify-center flex-shrink-0">
          <Music2 className="w-5 h-5 text-muted-foreground" />
        </div>
      )}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-white truncate">{song.songTitle}</p>
        <p className="text-xs text-muted-foreground truncate">{song.artistName || "Unknown artist"}</p>
      </div>
      <div className="flex-shrink-0 text-right">
        <p className="text-sm font-bold text-white">{song.playCount}</p>
        <p className="text-[10px] text-muted-foreground">{song.playCount === 1 ? "play" : "plays"}</p>
      </div>
    </div>
  );
}

function WeekSection({ title, data }: { title: string; data: WeekData }) {
  if (data.songs.length === 0) {
    return (
      <div className="mb-8">
        <div className="mb-3">
          <h2 className="text-lg font-bold text-white">{title}</h2>
          <p className="text-xs text-muted-foreground">{data.dateRange}</p>
        </div>
        <p className="text-sm text-muted-foreground py-4">No songs played this period.</p>
      </div>
    );
  }

  return (
    <div className="mb-8">
      <div className="mb-3">
        <h2 className="text-lg font-bold text-white">{title}</h2>
        <p className="text-xs text-muted-foreground">{data.dateRange}</p>
      </div>

      {/* Top song highlight card */}
      <div className="bg-white/5 rounded-2xl p-4 mb-4 flex items-center gap-4">
        <div className="flex-shrink-0">
          {data.songs[0].coverUrl ? (
            <img
              src={data.songs[0].coverUrl}
              alt={data.songs[0].songTitle}
              className="w-16 h-16 rounded-xl object-cover"
            />
          ) : (
            <div className="w-16 h-16 rounded-xl bg-white/10 flex items-center justify-center">
              <Music2 className="w-7 h-7 text-muted-foreground" />
            </div>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">Top song</p>
          <p className="text-base font-bold text-white truncate">{data.songs[0].songTitle}</p>
          <p className="text-sm text-muted-foreground truncate">{data.songs[0].artistName}</p>
          <p className="text-xs text-primary font-semibold mt-1">
            {data.songs[0].playCount} {data.songs[0].playCount === 1 ? "play" : "plays"}
          </p>
        </div>
      </div>

      {/* Rest of ranked songs */}
      {data.songs.length > 1 && (
        <div className="divide-y divide-white/5">
          {data.songs.slice(1).map((song, i) => (
            <SongRow key={`${song.songTitle}-${i}`} song={song} rank={i + 2} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function ListeningStats() {
  const { user } = useAuthStore();
  const [stats, setStats] = useState<StatsData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const res = await fetch(`${BASE}/api/stats/listening`, {
        headers: { "x-user-id": user.id },
      });
      if (res.ok) setStats(await res.json());
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => { load(); }, [load]);

  const topSong = stats?.topSong;

  return (
    <div className="min-h-screen bg-[#121212] pb-32">
      {/* Header */}
      <div className="sticky top-0 z-20 bg-[#121212]/95 backdrop-blur-sm px-4 pt-4 pb-3 flex items-center gap-3 border-b border-white/5">
        <button
          onClick={() => window.history.back()}
          className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20 transition"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-lg font-bold text-white">Listening stats</h1>
      </div>

      <div className="px-4 pt-6">
        {loading ? (
          <div className="space-y-4 animate-pulse">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="w-5 h-3 bg-white/10 rounded" />
                <div className="w-11 h-11 bg-white/10 rounded" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 bg-white/10 rounded w-2/3" />
                  <div className="h-2.5 bg-white/10 rounded w-1/3" />
                </div>
                <div className="w-8 h-5 bg-white/10 rounded" />
              </div>
            ))}
          </div>
        ) : (
          <>
            {stats && (
              <>
                <WeekSection title="This week" data={stats.thisWeek} />
                <WeekSection title="Last week" data={stats.lastWeek} />
              </>
            )}

            {/* Most played song — large feature card */}
            {topSong && (
              <div className="mt-2 mb-8">
                <div className="relative rounded-3xl overflow-hidden bg-[#1a1a1a]">
                  {/* Large blurred background */}
                  {topSong.coverUrl && (
                    <div
                      className="absolute inset-0 bg-cover bg-center scale-110 blur-2xl opacity-30"
                      style={{ backgroundImage: `url(${topSong.coverUrl})` }}
                    />
                  )}
                  {/* Cover art */}
                  <div className="relative px-6 pt-6 pb-4">
                    {topSong.coverUrl ? (
                      <img
                        src={topSong.coverUrl}
                        alt={topSong.songTitle}
                        className="w-full aspect-square object-cover rounded-2xl shadow-2xl"
                      />
                    ) : (
                      <div className="w-full aspect-square bg-white/10 rounded-2xl flex items-center justify-center">
                        <Music2 className="w-20 h-20 text-muted-foreground" />
                      </div>
                    )}
                  </div>
                  {/* Text overlay */}
                  <div className="relative px-6 pb-6">
                    <h2 className="text-2xl font-bold text-white mb-1">
                      You hit {topSong.playCount} {topSong.playCount === 1 ? "play" : "plays"}
                    </h2>
                    <p className="text-sm text-white/60 mb-5">This song was on repeat. Such a fan.</p>
                    <div className="flex items-center gap-3 bg-white/10 rounded-xl p-3">
                      {topSong.coverUrl ? (
                        <img src={topSong.coverUrl} alt={topSong.songTitle} className="w-10 h-10 rounded object-cover flex-shrink-0" />
                      ) : (
                        <div className="w-10 h-10 rounded bg-white/20 flex items-center justify-center flex-shrink-0">
                          <Music2 className="w-5 h-5" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-white truncate">{topSong.songTitle}</p>
                        <p className="text-xs text-white/60 truncate">{topSong.artistName}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {!stats?.thisWeek.songs.length && !stats?.lastWeek.songs.length && !topSong && (
              <div className="flex flex-col items-center justify-center py-24 gap-3 text-center">
                <div className="w-16 h-16 rounded-full bg-white/10 flex items-center justify-center">
                  <Music2 className="w-8 h-8 text-muted-foreground" />
                </div>
                <p className="text-base font-semibold text-white">No listening data yet</p>
                <p className="text-sm text-muted-foreground">Play some songs and come back here to see your stats.</p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
