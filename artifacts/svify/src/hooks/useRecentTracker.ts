import { useEffect, useRef } from "react";
import { usePlayerStore } from "@/store/usePlayerStore";
import { useAuthStore } from "@/store/useAuthStore";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

export function useRecentTracker() {
  const currentSong = usePlayerStore(s => s.currentSong);
  const userId = useAuthStore(s => s.user?.id);
  const lastTrackedId = useRef<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!currentSong || !userId) return;

    // Use a stable key so we don't re-record the same song if the object ref changes
    const key = `${currentSong.id}-${currentSong.title}`;
    if (lastTrackedId.current === key) return;

    // Debounce 3s — only record if the user stays on this song
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      lastTrackedId.current = key;
      try {
        await fetch(`${BASE}/api/recent`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-user-id": userId,
          },
          body: JSON.stringify({
            songId: String(currentSong.id),
            songTitle: currentSong.title,
            artistName: currentSong.artist ?? "",
            coverUrl: currentSong.coverUrl ?? "",
            duration: currentSong.duration ?? 0,
          }),
        });
      } catch {
        // silent — tracking is best-effort
      }
    }, 3000);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [currentSong?.id, currentSong?.title, userId]);
}
