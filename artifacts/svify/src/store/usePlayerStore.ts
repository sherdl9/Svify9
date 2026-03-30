import { create } from "zustand";
import type { Song } from "@workspace/api-client-react";
import type { LocalSongMeta } from "@/lib/localMusicDB";

const VOLUME_KEY = "svify:volume";
const SESSION_KEY = "svify:player-session";

function getSavedVolume(): number {
  try {
    const raw = localStorage.getItem(VOLUME_KEY);
    if (raw !== null) {
      const vol = parseInt(raw, 10);
      if (!isNaN(vol) && vol >= 0 && vol <= 100) return vol;
    }
  } catch {}
  return 80;
}

// A song that can be either an API song or a local song
export interface PlayableSong {
  id: number | string;
  title: string;
  artistName: string;
  albumTitle: string;
  coverUrl: string;
  duration: number;
  liked?: boolean;
  audioUrl?: string;     // API songs
  artistId?: number;
  albumId?: number;
  isLocal?: boolean;     // local songs
  localSongId?: string;  // the IndexedDB key for the audio blob
  lyrics?: string | null;
}

export function apiSongToPlayable(song: Song): PlayableSong {
  return { ...song };
}

export function localSongToPlayable(meta: LocalSongMeta): PlayableSong {
  return {
    id: meta.id,
    title: meta.title,
    artistName: meta.artistName,
    albumTitle: meta.albumTitle,
    coverUrl: meta.coverDataUrl,
    duration: meta.duration,
    liked: false,
    isLocal: true,
    localSongId: meta.id,
  };
}

interface PlayerSession {
  currentSong: PlayableSong;
  queue: PlayableSong[];
  progress: number;
  duration: number;
}

function loadPlayerSession(): PlayerSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as PlayerSession;
    if (data && data.currentSong) return data;
  } catch {}
  return null;
}

function savePlayerSession(session: PlayerSession) {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {}
}

interface PlayerState {
  currentSong: PlayableSong | null;
  queue: PlayableSong[];
  isPlaying: boolean;
  volume: number;
  progress: number;
  duration: number;
  isShuffled: boolean;
  repeatMode: "off" | "all" | "one";

  playSong: (song: PlayableSong, queue?: PlayableSong[]) => void;
  addToQueue: (song: PlayableSong) => void;
  removeFromQueue: (songId: number | string) => void;
  togglePlayPause: () => void;
  setVolume: (vol: number) => void;
  setProgress: (prog: number) => void;
  syncProgress: (prog: number) => void;
  nextSong: () => void;
  prevSong: () => void;
  toggleShuffle: () => void;
  toggleRepeat: () => void;
}

const savedSession = loadPlayerSession();

export const usePlayerStore = create<PlayerState>((set, get) => ({
  currentSong: savedSession?.currentSong ?? null,
  queue: savedSession?.queue ?? [],
  isPlaying: false,
  volume: getSavedVolume(),
  progress: savedSession?.progress ?? 0,
  duration: savedSession?.duration ?? savedSession?.currentSong?.duration ?? 0,
  isShuffled: false,
  repeatMode: "off",

  playSong: (song, newQueue) =>
    set((state) => ({
      currentSong: song,
      isPlaying: true,
      progress: 0,
      duration: song.duration,
      queue: newQueue ?? state.queue,
    })),

  removeFromQueue: (songId) =>
    set((state) => ({
      queue: state.queue.filter((s, i) => {
        // Only remove the first occurrence after the current song
        const currentIdx = state.queue.findIndex(s => s.id === state.currentSong?.id);
        return !(s.id === songId && i > currentIdx);
      }),
    })),

  addToQueue: (song) =>
    set((state) => {
      // Nothing playing yet — just start the song
      if (!state.currentSong) {
        return { currentSong: song, isPlaying: true, progress: 0, duration: song.duration, queue: [song] };
      }
      // Insert right after the current song
      const idx = state.queue.findIndex(s => s.id === state.currentSong!.id);
      const newQueue = [...state.queue];
      if (idx === -1) {
        newQueue.push(song);
      } else {
        newQueue.splice(idx + 1, 0, song);
      }
      return { queue: newQueue };
    }),

  togglePlayPause: () =>
    set((state) => {
      if (!state.currentSong) return state;
      return { isPlaying: !state.isPlaying };
    }),

  setVolume: (volume) => {
    try { localStorage.setItem(VOLUME_KEY, String(volume)); } catch {}
    set({ volume });
  },
  setProgress: (progress) => set({ progress }),
  syncProgress: (progress) => set({ progress }),

  nextSong: () =>
    set((state) => {
      if (!state.currentSong || state.queue.length === 0) return state;
      const idx = state.queue.findIndex((s) => s.id === state.currentSong?.id);
      if (idx === -1 || idx === state.queue.length - 1) {
        if (state.repeatMode === "all" && state.queue.length > 0) {
          return { currentSong: state.queue[0], progress: 0, isPlaying: true };
        }
        return { isPlaying: false, progress: 0 };
      }
      const next = state.queue[idx + 1];
      return { currentSong: next, progress: 0, duration: next.duration, isPlaying: true };
    }),

  prevSong: () =>
    set((state) => {
      if (state.progress > 3) return { progress: 0 };
      if (!state.currentSong || state.queue.length === 0) return state;
      const idx = state.queue.findIndex((s) => s.id === state.currentSong?.id);
      if (idx <= 0) return { progress: 0 };
      const prev = state.queue[idx - 1];
      return { currentSong: prev, progress: 0, duration: prev.duration, isPlaying: true };
    }),

  toggleShuffle: () => set((state) => ({ isShuffled: !state.isShuffled })),
  toggleRepeat: () =>
    set((state) => ({
      repeatMode:
        state.repeatMode === "off" ? "all" : state.repeatMode === "all" ? "one" : "off",
    })),
}));

// ── Persist session to localStorage on meaningful changes ─────────────────────
let lastSavedProgress = savedSession?.progress ?? 0;

usePlayerStore.subscribe((state) => {
  if (!state.currentSong) return;
  const progressChanged = Math.abs(state.progress - lastSavedProgress) >= 5;
  if (progressChanged) {
    lastSavedProgress = state.progress;
    savePlayerSession({
      currentSong: state.currentSong,
      queue: state.queue,
      progress: state.progress,
      duration: state.duration,
    });
  }
});

// Save immediately when song or queue changes (not just progress)
let lastSongId: string | number | null = savedSession?.currentSong?.id ?? null;

usePlayerStore.subscribe((state) => {
  if (!state.currentSong) return;
  if (state.currentSong.id !== lastSongId) {
    lastSongId = state.currentSong.id;
    lastSavedProgress = state.progress;
    savePlayerSession({
      currentSong: state.currentSong,
      queue: state.queue,
      progress: state.progress,
      duration: state.duration,
    });
  }
});
