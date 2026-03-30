const DB_NAME = "svify-local-music";
const DB_VERSION = 2;
const SONGS_STORE = "songs";
const BLOBS_STORE = "blobs";
const MEMBERSHIPS_STORE = "memberships"; // { id: `${localSongId}:${playlistId}`, localSongId, playlistId }

export interface LocalSongMeta {
  id: string;
  title: string;
  artistName: string;
  albumTitle: string;
  coverDataUrl: string;
  duration: number;
  addedAt: number;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SONGS_STORE)) {
        db.createObjectStore(SONGS_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(BLOBS_STORE)) {
        db.createObjectStore(BLOBS_STORE);
      }
      if (!db.objectStoreNames.contains(MEMBERSHIPS_STORE)) {
        const ms = db.createObjectStore(MEMBERSHIPS_STORE, { keyPath: "id" });
        ms.createIndex("byPlaylist", "playlistId", { unique: false });
        ms.createIndex("bySong", "localSongId", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// ── Playlist membership operations ────────────────────────────────────────────

export async function addLocalSongToPlaylist(localSongId: string, playlistId: number): Promise<void> {
  const db = await openDB();
  const membership = { id: `${localSongId}:${playlistId}`, localSongId, playlistId };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(MEMBERSHIPS_STORE, "readwrite");
    tx.objectStore(MEMBERSHIPS_STORE).put(membership);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function removeLocalSongFromPlaylist(localSongId: string, playlistId: number): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(MEMBERSHIPS_STORE, "readwrite");
    tx.objectStore(MEMBERSHIPS_STORE).delete(`${localSongId}:${playlistId}`);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function getLocalSongIdsForPlaylist(playlistId: number): Promise<string[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(MEMBERSHIPS_STORE, "readonly");
    const index = tx.objectStore(MEMBERSHIPS_STORE).index("byPlaylist");
    const req = index.getAll(IDBKeyRange.only(playlistId));
    req.onsuccess = () => {
      db.close();
      resolve((req.result as { localSongId: string }[]).map(r => r.localSongId));
    };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

export async function getPlaylistIdsForLocalSong(localSongId: string): Promise<number[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(MEMBERSHIPS_STORE, "readonly");
    const index = tx.objectStore(MEMBERSHIPS_STORE).index("bySong");
    const req = index.getAll(IDBKeyRange.only(localSongId));
    req.onsuccess = () => {
      db.close();
      resolve((req.result as { playlistId: number }[]).map(r => r.playlistId));
    };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

export async function saveSong(meta: LocalSongMeta, audioBlob: Blob): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([SONGS_STORE, BLOBS_STORE], "readwrite");
    tx.objectStore(SONGS_STORE).put(meta);
    tx.objectStore(BLOBS_STORE).put(audioBlob, meta.id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function getAllSongs(): Promise<LocalSongMeta[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SONGS_STORE, "readonly");
    const req = tx.objectStore(SONGS_STORE).getAll();
    req.onsuccess = () => {
      db.close();
      resolve((req.result as LocalSongMeta[]).sort((a, b) => b.addedAt - a.addedAt));
    };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

export async function getAudioBlob(id: string): Promise<Blob | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(BLOBS_STORE, "readonly");
    const req = tx.objectStore(BLOBS_STORE).get(id);
    req.onsuccess = () => { db.close(); resolve(req.result as Blob | null); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}

export async function deleteSong(id: string): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([SONGS_STORE, BLOBS_STORE], "readwrite");
    tx.objectStore(SONGS_STORE).delete(id);
    tx.objectStore(BLOBS_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export function readAudioDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    audio.addEventListener("loadedmetadata", () => {
      URL.revokeObjectURL(url);
      resolve(Math.round(audio.duration) || 0);
    });
    audio.addEventListener("error", () => { URL.revokeObjectURL(url); resolve(0); });
    audio.src = url;
  });
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
