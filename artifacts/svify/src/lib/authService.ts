const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

export const MUSIC_GENRES = [
  "Pop", "Hip-Hop", "R&B", "Rock", "Electronic", "Dance",
  "Indie", "Jazz", "Classical", "Latin", "Metal", "Country",
  "Folk", "Reggae", "Soul", "Alternative", "Punk", "Blues"
];

export const LISTENING_MOODS = [
  "Chill & Relaxed", "Energetic & Hype", "Focus & Study",
  "Workout", "Late Night Vibes", "Party Mode", "Sad Hour", "Happy & Uplifted"
];

export interface SvifyUser {
  id: string;
  email: string;
  displayName: string;
  username: string;
  avatarUrl: string;
  isPremium: boolean;
  status: string;
  role: string;
  isSetupComplete: boolean;
  warnCount?: number;
}

export interface UserProfile {
  userId: string;
  displayName: string;
  username: string;
  bio: string;
  avatarUrl: string;
  avatarFileId: string;
  musicGenres: string[];
  favoriteArtists: string;
  listeningMood: string;
  spotifyUrl: string;
  instagramUrl: string;
  twitterUrl: string;
  soundcloudUrl: string;
  youtubeUrl: string;
  websiteUrl: string;
  location: string;
  birthdate: string;
  isSetupComplete: boolean;
}

const TOKEN_KEY = "svify_token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

export function authHeaders(): Record<string, string> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function signUp(email: string, password: string, name: string): Promise<SvifyUser> {
  const res = await fetch(`${BASE}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, displayName: name }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Registration failed");
  setToken(data.token);
  return data.user as SvifyUser;
}

export async function login(email: string, password: string): Promise<SvifyUser> {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Login failed");
  setToken(data.token);
  return data.user as SvifyUser;
}

export async function logout(): Promise<void> {
  try {
    await fetch(`${BASE}/api/auth/logout`, {
      method: "POST",
      headers: authHeaders(),
    });
  } catch {}
  clearToken();
}

export async function getCurrentUser(): Promise<SvifyUser | null> {
  const token = getToken();
  if (!token) return null;
  try {
    const res = await fetch(`${BASE}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      clearToken();
      return null;
    }
    return await res.json() as SvifyUser;
  } catch {
    return null;
  }
}

export async function saveProfile(profile: Partial<UserProfile>): Promise<void> {
  const token = getToken();
  if (!token) return;

  await fetch(`${BASE}/api/users/profile-sync`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(profile),
  });
}

export async function sendPasswordRecovery(email: string): Promise<void> {
  const res = await fetch(`${BASE}/api/auth/forgot-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({})) as { error?: string };
    throw new Error(data.error || "Failed to send reset email");
  }
}

export async function resetPassword(token: string, password: string): Promise<void> {
  const res = await fetch(`${BASE}/api/auth/reset-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, password }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({})) as { error?: string };
    throw new Error(data.error || "Failed to reset password");
  }
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  const res = await fetch(`${BASE}/api/auth/change-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({})) as { error?: string };
    throw new Error(data.error || "Failed to change password");
  }
}

/**
 * Compress and resize the image using canvas, then return a base64 data URL.
 */
export async function uploadAvatar(file: File): Promise<{ fileId: string; url: string } | null> {
  try {
    const dataUrl = await compressImage(file, 256, 256, 0.75);
    return { fileId: "local", url: dataUrl };
  } catch (e) {
    console.warn("Avatar compression failed:", e);
    return null;
  }
}

function compressImage(file: File, maxW: number, maxH: number, quality: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const canvas = document.createElement("canvas");
      let { width, height } = img;

      if (width > maxW || height > maxH) {
        const ratio = Math.min(maxW / width, maxH / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Canvas unavailable"));
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = reject;
    img.src = objectUrl;
  });
}
