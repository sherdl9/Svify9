import { create } from "zustand";

interface PanelStore {
  friendsOpen: boolean;
  toggleFriends: () => void;
  closeFriends: () => void;
  nowPlayingOpen: boolean;
  openNowPlaying: () => void;
  closeNowPlaying: () => void;
}

export const usePanelStore = create<PanelStore>((set) => ({
  friendsOpen: false,
  toggleFriends: () => set(s => ({ friendsOpen: !s.friendsOpen })),
  closeFriends: () => set({ friendsOpen: false }),
  nowPlayingOpen: true,
  openNowPlaying: () => set({ nowPlayingOpen: true }),
  closeNowPlaying: () => set({ nowPlayingOpen: false }),
}));
