import { useEffect, useRef } from "react";
import { usePlayerStore } from "@/store/usePlayerStore";
import { useJamStore } from "@/store/useJamStore";
import { useJamActions, useCurrentJam } from "./useSocial";
import { getAudioBlob } from "@/lib/localMusicDB";
import { useAuthStore } from "@/store/useAuthStore";
import { audioEngine } from "@/lib/audioEngine";
import type { JamState } from "./useSocial";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const JOIN_GRACE_MS = 6000;
const PROGRESS_PUSH_INTERVAL_MS = 5000;

// Mounted once in Layout — keeps Jam in sync with the player via SSE + polling fallback
export function useJamSync() {
  const { jam: pollJam } = useCurrentJam(true);
  const { jam, jamId, role, setJam, clearJam, lastSetAt } = useJamStore();
  const { updateJamState } = useJamActions();
  const { playSong, currentSong, isPlaying, progress } = usePlayerStore();

  const lastPushedSongId = useRef<number | string | null>(null);
  const lastPushedPlaying = useRef<boolean | null>(null);
  const pushTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const uploadingRef = useRef(false);
  const sseRef = useRef<EventSource | null>(null);

  // ── SSE connection: open when in a Jam, close when leaving ──────────────
  useEffect(() => {
    if (!jamId) {
      sseRef.current?.close();
      sseRef.current = null;
      return;
    }

    const userId = useAuthStore.getState().user?.id ?? null;
    if (!userId) return;

    // Close any existing connection first
    sseRef.current?.close();

    const url = `${BASE}/api/jams/${jamId}/events?userId=${encodeURIComponent(userId)}`;
    const sse = new EventSource(url);
    sseRef.current = sse;

    sse.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data) as { type: string; data: JamState | null };
        if (msg.type === "state" && msg.data) {
          // Preserve the client-side role from the store
          const currentRole = useJamStore.getState().role;
          setJam({ ...msg.data, role: currentRole ?? "guest" });
        } else if (msg.type === "ended") {
          clearJam();
          sseRef.current?.close();
          sseRef.current = null;
        }
      } catch {}
    };

    sse.onerror = () => {
      // On error the browser retries automatically — no action needed
    };

    return () => {
      sse.close();
      sseRef.current = null;
    };
  }, [jamId]);

  // ── Polling fallback: keep store in sync every 3s via useCurrentJam ──────
  useEffect(() => {
    if (pollJam) {
      setJam(pollJam);
    } else if (jamId && Date.now() - lastSetAt > JOIN_GRACE_MS) {
      clearJam();
    }
  }, [pollJam]);

  // ── HOST: push player state when song or play/pause changes ──────────────
  useEffect(() => {
    if (role !== "host" || !jamId) return;
    if (!currentSong) return;

    const songChanged = lastPushedSongId.current !== currentSong.id;
    const playingChanged = lastPushedPlaying.current !== isPlaying;

    if (!songChanged && !playingChanged) return;

    lastPushedSongId.current = currentSong.id;
    lastPushedPlaying.current = isPlaying;

    if (currentSong.isLocal && currentSong.localSongId && songChanged) {
      // Local song: upload audio blob first, then push state with the temp URL
      (async () => {
        if (uploadingRef.current) return;
        uploadingRef.current = true;
        try {
          const blob = await getAudioBlob(currentSong.localSongId!);
          if (!blob) return;

          const userId = useAuthStore.getState().user?.id ?? null;
          const res = await fetch(`${BASE}/api/jams/${jamId}/audio`, {
            method: "POST",
            headers: {
              "Content-Type": "audio/mpeg",
              ...(userId ? { "x-user-id": userId } : {}),
            },
            body: blob,
          });

          if (!res.ok) return;
          const { audioUrl } = await res.json() as { audioUrl: string };

          await updateJamState(jamId, {
            currentSong: {
              id: currentSong.id as number,
              title: currentSong.title,
              artistName: currentSong.artistName,
              albumTitle: currentSong.albumTitle,
              coverUrl: currentSong.coverUrl,
              duration: currentSong.duration,
              audioUrl: `${BASE}${audioUrl}`,
            },
            currentProgress: usePlayerStore.getState().progress,
            isPlaying: usePlayerStore.getState().isPlaying,
          });
        } finally {
          uploadingRef.current = false;
        }
      })();
    } else if (!currentSong.isLocal) {
      // API song: push directly
      updateJamState(jamId, {
        currentSong: {
          id: currentSong.id as number,
          title: currentSong.title,
          artistName: currentSong.artistName,
          albumTitle: currentSong.albumTitle,
          coverUrl: currentSong.coverUrl,
          duration: currentSong.duration,
          audioUrl: currentSong.audioUrl,
          artistId: currentSong.artistId,
          albumId: currentSong.albumId,
        },
        currentProgress: progress,
        isPlaying,
      });
    } else if (currentSong.isLocal && !songChanged) {
      // Local song, play/pause only — push without re-uploading
      updateJamState(jamId, {
        currentProgress: progress,
        isPlaying,
      });
    }
  }, [currentSong?.id, isPlaying, role, jamId]);

  // ── HOST: push progress every 5s for tight position sync ────────────────
  useEffect(() => {
    if (role !== "host" || !jamId) return;
    pushTimerRef.current = setInterval(() => {
      const state = usePlayerStore.getState();
      if (!state.currentSong) return;
      updateJamState(jamId, { currentProgress: state.progress, isPlaying: state.isPlaying });
    }, PROGRESS_PUSH_INTERVAL_MS);
    return () => {
      if (pushTimerRef.current) clearInterval(pushTimerRef.current);
    };
  }, [role, jamId]);

  // ── GUEST: sync player to jam state (fires on SSE updates OR poll updates)
  useEffect(() => {
    if (role !== "guest" || !jam) return;
    if (!jam.currentSong) return;

    const playerState = usePlayerStore.getState();
    const sameSong = playerState.currentSong?.id === jam.currentSong.id;

    if (!sameSong) {
      playSong({
        id: jam.currentSong.id,
        title: jam.currentSong.title,
        artistName: jam.currentSong.artistName,
        albumTitle: jam.currentSong.albumTitle,
        coverUrl: jam.currentSong.coverUrl,
        duration: jam.currentSong.duration,
        audioUrl: jam.currentSong.audioUrl,
        artistId: jam.currentSong.artistId,
        albumId: jam.currentSong.albumId,
      });
    } else {
      // Sync play/pause immediately
      if (jam.isPlaying !== playerState.isPlaying) {
        usePlayerStore.setState({ isPlaying: jam.isPlaying });
      }
      // Sync position if drift > 3s (tightened from 5s)
      if (Math.abs((jam.currentProgress ?? 0) - playerState.progress) > 3) {
        usePlayerStore.setState({ progress: jam.currentProgress ?? 0 });
      }
    }
  }, [jam?.currentSong?.id, jam?.isPlaying, jam?.updatedAt, role]);

  // ── HOST: auto-advance to the top-voted queue song when current song ends ──
  useEffect(() => {
    if (role !== "host" || !jamId) return;

    // Shared advance logic — called from both audioEngine "ended" and the
    // simulated-progress subscriber below (covers local/Jam audio AND API songs)
    const advanceFromJamQueue = async () => {
      const userId = useAuthStore.getState().user?.id;
      if (!userId) return;

      try {
        const r = await fetch(`${BASE}/api/jams/${jamId}/queue`, {
          headers: { "x-user-id": userId },
        });
        if (!r.ok) return;

        const queue = await r.json() as Array<{
          id: string; songId: string; title: string; artistName: string;
          albumTitle?: string; coverUrl: string; duration?: number;
          audioUrl?: string; artistId?: string; albumId?: string;
        }>;

        const next = queue.find(item => !!item.audioUrl);
        if (!next) return;

        usePlayerStore.getState().playSong({
          id: next.songId,
          title: next.title,
          artistName: next.artistName,
          albumTitle: next.albumTitle,
          coverUrl: next.coverUrl,
          duration: next.duration,
          audioUrl: next.audioUrl,
          isLocal: false,
          liked: false,
          artistId: next.artistId ? Number(next.artistId) : undefined,
          albumId: next.albumId ? Number(next.albumId) : undefined,
        });

        await fetch(`${BASE}/api/jams/${jamId}/queue/${next.id}`, {
          method: "DELETE",
          headers: { "x-user-id": userId },
        });
      } catch {}
    };

    // Path 1: local songs and Jam-audio songs go through audioEngine
    const offEnded = audioEngine.on("ended", advanceFromJamQueue);

    // Path 2: regular API songs use simulated progress — detect when they finish.
    // We subscribe to the player store and fire once when progress crosses duration.
    let advancedForSongId: number | string | null = null;
    const unsubProgress = usePlayerStore.subscribe((state, prevState) => {
      const cs = state.currentSong;
      if (!cs || cs.isLocal || cs.audioUrl?.startsWith("/api/jams/")) return;
      if (!state.isPlaying) return;
      if (state.duration <= 0) return;
      // Detect the moment progress crosses the duration threshold
      if (state.progress >= state.duration && prevState.progress < state.duration) {
        // Guard against firing multiple times for the same song
        if (advancedForSongId === cs.id) return;
        advancedForSongId = cs.id;
        advanceFromJamQueue();
      }
      // Reset guard when song changes
      if (cs.id !== prevState.currentSong?.id) {
        advancedForSongId = null;
      }
    });

    return () => {
      offEnded();
      unsubProgress();
    };
  }, [role, jamId]);
}
