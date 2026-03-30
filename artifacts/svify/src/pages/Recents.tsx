import { useEffect, useState, useCallback } from "react";
import { useLocation } from "wouter";
import { ArrowLeft, Music2 } from "lucide-react";
import { useAuthStore } from "@/store/useAuthStore";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

interface RecentEntry {
  id: number;
  songId: string | null;
  songTitle: string;
  artistName: string;
  coverUrl: string;
  duration: string;
  playedAt: string;
}

function formatDuration(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function dateLabel(dateStr: string): string {
  const d = new Date(dateStr);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const entryDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());

  if (entryDay.getTime() === today.getTime()) return "Today";
  if (entryDay.getTime() === yesterday.getTime()) return "Yesterday";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "numeric", year: "numeric" });
}

function groupByDate(entries: RecentEntry[]): { label: string; items: RecentEntry[] }[] {
  const groups: Map<string, RecentEntry[]> = new Map();
  for (const entry of entries) {
    const label = dateLabel(entry.playedAt);
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(entry);
  }
  return Array.from(groups.entries()).map(([label, items]) => ({ label, items }));
}

export default function Recents() {
  const [, navigate] = useLocation();
  const { user } = useAuthStore();
  const [entries, setEntries] = useState<RecentEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const res = await fetch(`${BASE}/api/recent`, {
        headers: { "x-user-id": user.id },
      });
      if (res.ok) {
        const data = await res.json();
        setEntries(data);
      }
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => { load(); }, [load]);

  const groups = groupByDate(entries);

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
        <h1 className="text-lg font-bold text-white">Recents</h1>
      </div>

      <div className="px-4 pt-4">
        {loading ? (
          <div className="flex flex-col gap-3 mt-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 animate-pulse">
                <div className="w-12 h-12 bg-white/10 rounded flex-shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 bg-white/10 rounded w-2/3" />
                  <div className="h-2.5 bg-white/10 rounded w-1/3" />
                </div>
              </div>
            ))}
          </div>
        ) : entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center gap-3">
            <div className="w-16 h-16 rounded-full bg-white/10 flex items-center justify-center">
              <Music2 className="w-8 h-8 text-muted-foreground" />
            </div>
            <p className="text-base font-semibold text-white">No recent songs</p>
            <p className="text-sm text-muted-foreground">Songs you play will appear here</p>
          </div>
        ) : (
          <div className="space-y-6">
            {groups.map(({ label, items }) => (
              <div key={label}>
                <h2 className="text-base font-bold text-white mb-3">{label}</h2>
                <div className="flex flex-col gap-1">
                  {items.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-white/5 active:bg-white/10 transition"
                    >
                      {entry.coverUrl ? (
                        <img
                          src={entry.coverUrl}
                          alt={entry.songTitle}
                          className="w-12 h-12 rounded object-cover flex-shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded bg-white/10 flex items-center justify-center flex-shrink-0">
                          <Music2 className="w-5 h-5 text-muted-foreground" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-white truncate">{entry.songTitle}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {entry.artistName || "Unknown artist"}
                          {entry.duration && Number(entry.duration) > 0
                            ? ` • ${formatDuration(Number(entry.duration))}`
                            : ""}
                        </p>
                      </div>
                      <p className="text-xs text-muted-foreground flex-shrink-0">
                        {new Date(entry.playedAt).toLocaleTimeString("en-GB", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
