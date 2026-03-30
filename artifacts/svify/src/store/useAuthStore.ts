import { create } from "zustand";
import { getCurrentUser, logout as doLogout, type SvifyUser, type UserProfile } from "@/lib/authService";

interface AuthState {
  user: SvifyUser | null;
  profile: Partial<UserProfile> | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  init: () => Promise<void>;
  logout: () => Promise<void>;
  setUser: (user: SvifyUser | null) => void;
  setProfile: (profile: Partial<UserProfile>) => void;
}

function userToProfile(user: SvifyUser & Record<string, any>): Partial<UserProfile> {
  return {
    userId: user.id,
    displayName: user.displayName,
    username: user.username,
    avatarUrl: user.avatarUrl,
    bio: user.bio || "",
    avatarFileId: "local",
    musicGenres: user.musicGenres || [],
    favoriteArtists: user.favoriteArtists || "",
    listeningMood: user.listeningMood || "",
    spotifyUrl: user.spotifyUrl || "",
    instagramUrl: user.instagramUrl || "",
    twitterUrl: user.twitterUrl || "",
    soundcloudUrl: user.soundcloudUrl || "",
    youtubeUrl: user.youtubeUrl || "",
    websiteUrl: user.websiteUrl || "",
    location: user.location || "",
    birthdate: user.birthdate || "",
    isSetupComplete: user.isSetupComplete,
  };
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  profile: null,
  isLoading: true,
  isAuthenticated: false,

  init: async () => {
    set({ isLoading: true });
    try {
      const user = await getCurrentUser();
      if (user) {
        set({
          user,
          profile: userToProfile(user as any),
          isAuthenticated: true,
          isLoading: false,
        });
      } else {
        set({ user: null, profile: null, isAuthenticated: false, isLoading: false });
      }
    } catch {
      set({ user: null, profile: null, isAuthenticated: false, isLoading: false });
    }
  },

  logout: async () => {
    await doLogout();
    set({ user: null, profile: null, isAuthenticated: false });
  },

  setUser: (user) => set({ user, isAuthenticated: !!user }),
  setProfile: (profile) => set({ profile }),
}));
