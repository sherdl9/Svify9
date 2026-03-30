import { useJamSync } from "@/hooks/useJamSync";
import { useRegisterUser } from "@/hooks/useSocial";
import { useEffect, useRef } from "react";
import { useAuthStore } from "@/store/useAuthStore";
import { usePlayerStore } from "@/store/usePlayerStore";
import { usePrivateSessionStore } from "@/store/usePrivateSessionStore";
import { setUserIdGetter } from "@workspace/api-client-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

// Wire up the user ID getter once so all API calls include x-user-id automatically
setUserIdGetter(() => useAuthStore.getState().user?.id ?? null);

// Mounted once at the app level to sync jam state and register user
export default function JamSync() {
  useJamSync();

  const register = useRegisterUser();
  const isAuthenticated = useAuthStore(s => s.isAuthenticated);
  const currentSong = usePlayerStore(s => s.currentSong);
  const heartbeatTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const expiryTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  // Periodically check if the private session has expired (every minute)
  useEffect(() => {
    if (!isAuthenticated) return;
    expiryTimer.current = setInterval(() => {
      usePrivateSessionStore.getState().checkExpiry();
    }, 60_000);
    return () => { if (expiryTimer.current) clearInterval(expiryTimer.current); };
  }, [isAuthenticated]);

  // Send a heartbeat every 30s — hidden when private session is on
  useEffect(() => {
    if (!isAuthenticated) return;

    const sendHeartbeat = () => {
      const userId = useAuthStore.getState().user?.id;
      if (!userId) return;
      const { isPrivate } = usePrivateSessionStore.getState();
      const song = isPrivate ? null : usePlayerStore.getState().currentSong;
      fetch(`${BASE}/api/users/heartbeat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-user-id": userId },
        body: JSON.stringify({
          currentSong: song
            ? { id: song.id, title: song.title, artistName: song.artistName, coverUrl: song.coverUrl }
            : null,
        }),
      }).catch(() => {});
    };

    sendHeartbeat();
    heartbeatTimer.current = setInterval(sendHeartbeat, 30_000);
    return () => { if (heartbeatTimer.current) clearInterval(heartbeatTimer.current); };
  }, [isAuthenticated]);

  // Fire immediately when the song changes — hidden when private session is on
  // Also records activity to reset the 6-hour inactivity timer
  useEffect(() => {
    if (!isAuthenticated) return;
    const userId = useAuthStore.getState().user?.id;
    if (!userId) return;
    const { isPrivate, recordActivity } = usePrivateSessionStore.getState();
    if (currentSong) recordActivity(); // reset inactivity timer
    fetch(`${BASE}/api/users/heartbeat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-user-id": userId },
      body: JSON.stringify({
        currentSong: isPrivate ? null : (
          currentSong
            ? { id: currentSong.id, title: currentSong.title, artistName: currentSong.artistName, coverUrl: currentSong.coverUrl }
            : null
        ),
      }),
    }).catch(() => {});
  }, [currentSong?.id, isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) register();
  }, [isAuthenticated, register]);

  return null;
}
