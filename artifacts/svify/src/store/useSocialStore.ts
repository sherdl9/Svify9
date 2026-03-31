import { create } from "zustand";

export interface PendingSentUser {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  friendshipId: number;
}

interface SocialStore {
  pendingSent: Record<string, PendingSentUser>;
  addPendingSent: (user: PendingSentUser) => void;
  removePendingSent: (userId: string) => void;
  pruneFriends: (friendIds: string[]) => void;
}

export const useSocialStore = create<SocialStore>((set) => ({
  pendingSent: {},

  addPendingSent: (user) =>
    set((s) => ({
      pendingSent: { ...s.pendingSent, [user.id]: user },
    })),

  removePendingSent: (userId) =>
    set((s) => {
      const next = { ...s.pendingSent };
      delete next[userId];
      return { pendingSent: next };
    }),

  pruneFriends: (friendIds) =>
    set((s) => {
      const next = { ...s.pendingSent };
      for (const id of friendIds) delete next[id];
      return { pendingSent: next };
    }),
}));
