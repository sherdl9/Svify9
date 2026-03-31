import { useState, useEffect, useCallback } from "react";
import { useAuthStore } from "@/store/useAuthStore";

const BASE = "/api";

function useUserId() {
  return useAuthStore(s => s.user?.id ?? null);
}

function buildHeaders(userId: string | null): HeadersInit {
  const h: HeadersInit = { "Content-Type": "application/json" };
  if (userId) (h as Record<string, string>)["x-user-id"] = userId;
  return h;
}

// ── Types ────────────────────────────────────────────────────────────────────

export interface FriendUser {
  id: string;
  displayName: string;
  username: string;
  avatarUrl: string;
  isOnline: boolean;
  jamId: string | null;
  currentSong: {
    id: number;
    title: string;
    artistName: string;
    coverUrl: string;
  } | null;
}

export interface FriendRequest {
  id: number;
  requesterId: string;
  receiverId: string;
  status: string;
  createdAt: string;
  requester: {
    id: string;
    displayName: string;
    username: string;
    avatarUrl: string;
  };
}

export interface SocialUser {
  id: string;
  displayName: string;
  username: string;
  avatarUrl: string;
  friendshipStatus?: "none" | "friends" | "pending_sent" | "pending_received";
  friendshipId?: number | null;
}

export interface JamState {
  id: string;
  hostId: string;
  status: string;
  isPlaying: boolean;
  currentProgress: number;
  currentSong: {
    id: number;
    title: string;
    artistName: string;
    albumTitle: string;
    coverUrl: string;
    duration: number;
    audioUrl?: string;
    artistId?: number;
    albumId?: number;
  } | null;
  host: { id: string; displayName: string; avatarUrl: string } | null;
  members: Array<{ id: string; displayName: string; avatarUrl: string; joinedAt: string }>;
  role: "host" | "guest";
  updatedAt: string;
}

// ── useRegisterUser ──────────────────────────────────────────────────────────

export function useRegisterUser() {
  const { user, profile } = useAuthStore();

  const register = useCallback(async () => {
    if (!user) return;
    try {
      await fetch(`${BASE}/users/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          displayName: profile?.displayName || user.displayName || "",
          username: profile?.username || user.displayName?.toLowerCase().replace(/\s+/g, "") || "",
          avatarUrl: profile?.avatarUrl || "",
        }),
      });
    } catch {}
  }, [user, profile]);

  return register;
}

// ── useFriends ───────────────────────────────────────────────────────────────

export function useFriends(enabled = true) {
  const userId = useUserId();
  const [friends, setFriends] = useState<FriendUser[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!userId || !enabled) return;
    setLoading(true);
    try {
      const r = await fetch(`${BASE}/friends`, { headers: buildHeaders(userId) });
      if (r.ok) setFriends(await r.json());
    } catch {} finally {
      setLoading(false);
    }
  }, [userId, enabled]);

  useEffect(() => {
    refresh();
    if (!enabled) return;
    const t = setInterval(refresh, 15000);
    return () => clearInterval(t);
  }, [refresh, enabled]);

  return { friends, loading, refresh };
}

// ── useFriendRequests ────────────────────────────────────────────────────────

export function useFriendRequests(enabled = true) {
  const userId = useUserId();
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!userId || !enabled) return;
    setLoading(true);
    try {
      const r = await fetch(`${BASE}/friends/requests`, { headers: buildHeaders(userId) });
      if (r.ok) setRequests(await r.json());
    } catch {} finally {
      setLoading(false);
    }
  }, [userId, enabled]);

  useEffect(() => {
    refresh();
    if (!enabled) return;
    const t = setInterval(refresh, 10000);
    return () => clearInterval(t);
  }, [refresh, enabled]);

  const accept = async (requestId: number) => {
    if (!userId) return;
    await fetch(`${BASE}/friends/request/${requestId}/accept`, {
      method: "POST",
      headers: buildHeaders(userId),
    });
    refresh();
  };

  const reject = async (requestId: number) => {
    if (!userId) return;
    await fetch(`${BASE}/friends/request/${requestId}/reject`, {
      method: "POST",
      headers: buildHeaders(userId),
    });
    refresh();
  };

  return { requests, loading, refresh, accept, reject };
}

// ── useSendFriendRequest ─────────────────────────────────────────────────────

export function useSendFriendRequest() {
  const userId = useUserId();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (receiverId: string): Promise<number | false> => {
    if (!userId) return false;
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(`${BASE}/friends/send`, {
        method: "POST",
        headers: buildHeaders(userId),
        body: JSON.stringify({ receiverId }),
      });
      if (!r.ok) {
        // 409 means a friendship / pending request already exists — treat it
        // as a silent success so no error message surfaces to the user.
        if (r.status === 409) return -1;
        const d = await r.json();
        setError(d.error || "Failed to send request");
        return false;
      }
      const data = await r.json();
      return data.id as number;
    } catch {
      setError("Network error");
      return false;
    } finally {
      setLoading(false);
    }
  };

  return { send, loading, error, clearError: () => setError(null) };
}

// ── useSearchUsers ───────────────────────────────────────────────────────────

export function useSearchUsers() {
  const userId = useUserId();
  const [results, setResults] = useState<SocialUser[]>([]);
  const [loading, setLoading] = useState(false);

  const search = useCallback(async (q: string) => {
    if (!q.trim()) { setResults([]); return; }
    setLoading(true);
    try {
      const r = await fetch(`${BASE}/users/search?q=${encodeURIComponent(q)}`, {
        headers: buildHeaders(userId),
      });
      if (r.ok) setResults(await r.json());
    } catch {} finally {
      setLoading(false);
    }
  }, [userId]);

  return { results, loading, search, clearResults: () => setResults([]) };
}

// ── useJam ───────────────────────────────────────────────────────────────────

export function useCurrentJam(enabled = true) {
  const userId = useUserId();
  const [jam, setJam] = useState<JamState | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!userId || !enabled) return;
    try {
      const r = await fetch(`${BASE}/jams/current`, { headers: buildHeaders(userId) });
      if (r.ok) {
        const data = await r.json();
        setJam(data ?? null);
      } else if (r.status === 404) {
        setJam(null);
      }
    } catch {}
  }, [userId, enabled]);

  useEffect(() => {
    refresh();
    if (!enabled) return;
    const t = setInterval(refresh, 3000);
    return () => clearInterval(t);
  }, [refresh, enabled]);

  return { jam, loading, refresh };
}

export function useJamActions() {
  const userId = useUserId();

  const startJam = async (): Promise<JamState | null> => {
    if (!userId) return null;
    try {
      const r = await fetch(`${BASE}/jams`, {
        method: "POST",
        headers: buildHeaders(userId),
      });
      if (r.ok) return r.json();
    } catch {}
    return null;
  };

  const joinJam = async (jamId: string): Promise<JamState | null> => {
    if (!userId) return null;
    try {
      const r = await fetch(`${BASE}/jams/${jamId}/join`, {
        method: "POST",
        headers: buildHeaders(userId),
      });
      if (r.ok) return r.json();
    } catch {}
    return null;
  };

  const leaveJam = async (jamId: string) => {
    if (!userId) return;
    try {
      await fetch(`${BASE}/jams/${jamId}/leave`, {
        method: "POST",
        headers: buildHeaders(userId),
      });
    } catch {}
  };

  const updateJamState = async (jamId: string, state: {
    currentSong?: object;
    currentProgress?: number;
    isPlaying?: boolean;
  }) => {
    if (!userId) return;
    try {
      await fetch(`${BASE}/jams/${jamId}/state`, {
        method: "PUT",
        headers: buildHeaders(userId),
        body: JSON.stringify(state),
      });
    } catch {}
  };

  return { startJam, joinJam, leaveJam, updateJamState };
}

export function useRemoveFriend() {
  const userId = useUserId();

  return async (friendId: string) => {
    if (!userId) return;
    await fetch(`${BASE}/friends/${friendId}`, {
      method: "DELETE",
      headers: buildHeaders(userId),
    });
  };
}

// ── useUserProfile ────────────────────────────────────────────────────────────

export interface UserPublicProfile {
  id: string;
  displayName: string;
  username: string;
  avatarUrl: string;
  bio?: string | null;
  location?: string | null;
  musicGenres?: string[];
  favoriteArtists?: string | null;
  listeningMood?: string | null;
  spotifyUrl?: string | null;
  instagramUrl?: string | null;
  twitterUrl?: string | null;
  soundcloudUrl?: string | null;
  youtubeUrl?: string | null;
  websiteUrl?: string | null;
  birthdate?: string | null;
  createdAt?: string | null;
  currentSong?: {
    title?: string;
    artist?: string;
    coverUrl?: string;
    albumName?: string;
  } | null;
}

export interface UserPublicPlaylist {
  id: number;
  name: string;
  coverUrl: string;
  description: string;
}

export interface UserProfileData {
  profile: UserPublicProfile;
  friendshipStatus: "none" | "friends" | "pending_sent" | "pending_received";
  friendshipId: number | null;
  playlists: UserPublicPlaylist[];
}

export function useUserProfile(targetId: string | null) {
  const userId = useUserId();
  const [data, setData] = useState<UserProfileData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!targetId) { setData(null); return; }
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(`${BASE}/users/${targetId}/profile`, {
        headers: buildHeaders(userId),
      });
      if (r.ok) setData(await r.json());
      else setError("Could not load profile");
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  }, [targetId, userId]);

  useEffect(() => { refresh(); }, [refresh]);

  return { data, loading, error, refresh };
}

export function useUserProfileByUsername(username: string | null) {
  const userId = useUserId();
  const [data, setData] = useState<UserProfileData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!username) { setData(null); return; }
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(`${BASE}/users/by-username/${encodeURIComponent(username)}/profile`, {
        headers: buildHeaders(userId),
      });
      if (r.ok) setData(await r.json());
      else setError("Could not load profile");
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  }, [username, userId]);

  useEffect(() => { refresh(); }, [refresh]);

  return { data, loading, error, refresh };
}

// ── useCancelFriendRequest ────────────────────────────────────────────────────

export function useCancelFriendRequest() {
  const userId = useUserId();

  return async (friendshipId: number) => {
    if (!userId) return;
    await fetch(`${BASE}/friends/request/${friendshipId}/reject`, {
      method: "POST",
      headers: buildHeaders(userId),
    });
  };
}
