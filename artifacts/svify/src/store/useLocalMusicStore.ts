import { create } from "zustand";
import {
  getAllSongs, saveSong, deleteSong, getAudioBlob,
  type LocalSongMeta,
} from "@/lib/localMusicDB";

interface LocalMusicStore {
  songs: LocalSongMeta[];
  isLoaded: boolean;
  load: () => Promise<void>;
  addSong: (meta: LocalSongMeta, audioBlob: Blob) => Promise<void>;
  removeSong: (id: string) => Promise<void>;
  getAudioBlobUrl: (id: string) => Promise<string | null>;
}

export const useLocalMusicStore = create<LocalMusicStore>((set, get) => ({
  songs: [],
  isLoaded: false,

  load: async () => {
    if (get().isLoaded) return;
    const songs = await getAllSongs();
    set({ songs, isLoaded: true });
  },

  addSong: async (meta, audioBlob) => {
    await saveSong(meta, audioBlob);
    set(state => ({ songs: [meta, ...state.songs] }));
  },

  removeSong: async (id) => {
    await deleteSong(id);
    set(state => ({ songs: state.songs.filter(s => s.id !== id) }));
  },

  getAudioBlobUrl: async (id) => {
    const blob = await getAudioBlob(id);
    if (!blob) return null;
    return URL.createObjectURL(blob);
  },
}));
