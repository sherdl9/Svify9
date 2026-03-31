import { useState, useEffect, useCallback, useRef } from "react";
import { useLocation } from "wouter";
import { QRCodeSVG } from "qrcode.react";
import {
  Radio, Users, Link2, Copy, Check, ThumbsUp, Plus,
  LogOut, Loader2, Music2, Trash2, Search, QrCode, ChevronDown, ChevronUp, X
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useJamStore } from "@/store/useJamStore";
import { useJamActions, useCurrentJam, useFriends, useSearchUsers } from "@/hooks/useSocial";
import { useAuthStore } from "@/store/useAuthStore";
import { usePlayerStore } from "@/store/usePlayerStore";
import { useLocalMusicStore } from "@/store/useLocalMusicStore";
import { getAudioBlob } from "@/lib/localMusicDB";
import { Play } from "lucide-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

interface QueueItem {
  id: string;
  songId: string;
  title: string;
  artistName: string;
  albumTitle?: string;
  coverUrl: string;
  duration?: number;
  audioUrl?: string;
  artistId?: string;
  albumId?: string;
  votes: number;
  votedBy: string[];
  addedBy: string;
}

function Avatar({ url, name, size = 8 }: { url?: string; name: string; size?: number }) {
  const cls = `w-${size} h-${size} rounded-full flex-shrink-0 flex items-center justify-center overflow-hidden`;
  if (url) return <img src={url} alt={name} className={`${cls} object-cover`} />;
  return (
    <div className={`${cls} bg-primary`}>
      <span className="text-black font-bold text-xs">{name.charAt(0).toUpperCase()}</span>
    </div>
  );
}

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };
  return (
    <button
      onClick={copy}
      className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold transition"
    >
      {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
      {copied ? "Copied!" : label}
    </button>
  );
}

interface PickerSong {
  id: string | number;
  title: string;
  artistName: string;
  coverUrl: string;
  audioUrl: string | null;
  albumTitle?: string;
  duration?: number;
  artistId?: number;
  albumId?: number;
  isLocal?: boolean;
}

function QueueSection({ jamId, userId }: { jamId: string; userId: string }) {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [voting, setVoting] = useState<string | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [pickerSearch, setPickerSearch] = useState("");
  const [apiSongs, setApiSongs] = useState<PickerSong[]>([]);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [adding, setAdding] = useState<string | number | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const localSongs = useLocalMusicStore(s => s.songs);
  const role = useJamStore(s => s.role);
  const playSong = usePlayerStore(s => s.playSong);

  const fetchQueue = useCallback(async () => {
    try {
      const r = await fetch(`${BASE}/api/jams/${jamId}/queue`, {
        headers: { "x-user-id": userId },
      });
      if (r.ok) setQueue(await r.json());
    } catch {}
  }, [jamId, userId]);

  useEffect(() => {
    fetchQueue();
    const id = setInterval(fetchQueue, 5000);
    return () => clearInterval(id);
  }, [fetchQueue]);

  useEffect(() => {
    if (!showPicker) return;
    setTimeout(() => searchRef.current?.focus(), 50);
    const handler = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setShowPicker(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [showPicker]);

  useEffect(() => {
    if (!showPicker) return;
    const timer = setTimeout(async () => {
      setPickerLoading(true);
      try {
        const url = pickerSearch.trim()
          ? `${BASE}/api/songs?search=${encodeURIComponent(pickerSearch)}`
          : `${BASE}/api/songs`;
        const r = await fetch(url, { headers: { "x-user-id": userId } });
        if (r.ok) {
          const data = await r.json();
          setApiSongs(data.map((s: any) => ({
            id: s.id,
            title: s.title,
            artistName: s.artistName,
            coverUrl: s.coverUrl,
            audioUrl: s.audioUrl,
            albumTitle: s.albumTitle,
            duration: s.duration,
            artistId: s.artistId,
            albumId: s.albumId,
          })));
        }
      } catch {} finally {
        setPickerLoading(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [pickerSearch, showPicker, userId]);

  const filteredLocal = localSongs.filter(s =>
    !pickerSearch.trim() ||
    s.title.toLowerCase().includes(pickerSearch.toLowerCase()) ||
    s.artistName.toLowerCase().includes(pickerSearch.toLowerCase())
  );

  const addSong = async (song: PickerSong) => {
    setAdding(song.id);
    try {
      let audioUrl = song.audioUrl;

      // If local song, upload the blob to the server so it's playable for everyone
      if (song.isLocal) {
        const blob = await getAudioBlob(String(song.id));
        if (blob) {
          const uploadRes = await fetch(`${BASE}/api/jams/${jamId}/queue-audio/${encodeURIComponent(String(song.id))}`, {
            method: "POST",
            headers: { "Content-Type": "audio/mpeg", "x-user-id": userId },
            body: blob,
          });
          if (uploadRes.ok) {
            const data = await uploadRes.json();
            audioUrl = data.audioUrl;
          }
        }
      }

      await fetch(`${BASE}/api/jams/${jamId}/queue`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-user-id": userId },
        body: JSON.stringify({
          songId: song.id,
          title: song.title,
          artistName: song.artistName,
          albumTitle: song.albumTitle ?? "",
          coverUrl: song.coverUrl,
          duration: song.duration ?? 0,
          audioUrl,
          artistId: song.artistId,
          albumId: song.albumId,
        }),
      });
      await fetchQueue();
      setShowPicker(false);
      setPickerSearch("");
    } catch {} finally {
      setAdding(null);
    }
  };

  const playQueueItem = async (item: QueueItem) => {
    if (!item.audioUrl) return;
    setPlaying(item.id);
    try {
      playSong({
        id: item.songId,
        title: item.title,
        artistName: item.artistName,
        albumTitle: item.albumTitle,
        coverUrl: item.coverUrl,
        duration: item.duration,
        audioUrl: item.audioUrl,
        isLocal: false,
        liked: false,
        artistId: item.artistId ? Number(item.artistId) : undefined,
        albumId: item.albumId ? Number(item.albumId) : undefined,
      });
      // Remove from queue so it doesn't replay
      await fetch(`${BASE}/api/jams/${jamId}/queue/${item.id}`, {
        method: "DELETE",
        headers: { "x-user-id": userId },
      });
      await fetchQueue();
    } finally {
      setPlaying(null);
    }
  };

  const vote = async (itemId: string) => {
    setVoting(itemId);
    try {
      await fetch(`${BASE}/api/jams/${jamId}/queue/${itemId}/vote`, {
        method: "POST",
        headers: { "x-user-id": userId },
      });
      await fetchQueue();
    } catch {} finally {
      setVoting(null);
    }
  };

  const remove = async (itemId: string) => {
    try {
      await fetch(`${BASE}/api/jams/${jamId}/queue/${itemId}`, {
        method: "DELETE",
        headers: { "x-user-id": userId },
      });
      await fetchQueue();
    } catch {}
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Song Queue</p>
        <div className="relative" ref={pickerRef}>
          <button
            onClick={() => setShowPicker(v => !v)}
            className="flex items-center gap-1 px-3 py-1 bg-primary/20 hover:bg-primary/30 text-primary text-xs font-semibold rounded-full transition"
          >
            <Plus className="w-3 h-3" />
            Add Song
          </button>

          {showPicker && (
            <div className="absolute right-0 top-8 z-50 w-72 bg-card border border-white/10 rounded-xl shadow-2xl overflow-hidden">
              <div className="flex items-center gap-2 p-2 border-b border-white/10">
                <Search className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                <input
                  ref={searchRef}
                  value={pickerSearch}
                  onChange={e => setPickerSearch(e.target.value)}
                  placeholder="Search your library..."
                  className="flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground"
                />
                {pickerSearch && (
                  <button onClick={() => setPickerSearch("")} className="text-muted-foreground hover:text-foreground">
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <div className="max-h-64 overflow-y-auto">
                {filteredLocal.length > 0 && (
                  <>
                    <p className="px-3 pt-2 pb-1 text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Your Library</p>
                    {filteredLocal.slice(0, 5).map(s => (
                      <button
                        key={s.id}
                        onClick={() => addSong({ id: s.id, title: s.title, artistName: s.artistName, coverUrl: s.coverDataUrl, audioUrl: null, albumTitle: s.albumTitle, duration: s.duration, isLocal: true })}
                        disabled={adding === s.id}
                        className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-white/8 transition text-left disabled:opacity-50"
                      >
                        <img src={s.coverDataUrl} alt={s.title} className="w-8 h-8 rounded-md object-cover flex-shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold truncate">{s.title}</p>
                          <p className="text-[10px] text-muted-foreground truncate">{s.artistName}</p>
                        </div>
                        {adding === s.id && <Loader2 className="w-3 h-3 animate-spin text-primary flex-shrink-0" />}
                      </button>
                    ))}
                  </>
                )}

                {pickerLoading ? (
                  <div className="flex items-center justify-center py-4">
                    <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                  </div>
                ) : apiSongs.length > 0 ? (
                  <>
                    <p className="px-3 pt-2 pb-1 text-[10px] font-bold text-muted-foreground uppercase tracking-wider">All Songs</p>
                    {apiSongs.slice(0, 8).map(s => (
                      <button
                        key={s.id}
                        onClick={() => addSong(s)}
                        disabled={adding === s.id}
                        className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-white/8 transition text-left disabled:opacity-50"
                      >
                        <img src={s.coverUrl} alt={s.title} className="w-8 h-8 rounded-md object-cover flex-shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold truncate">{s.title}</p>
                          <p className="text-[10px] text-muted-foreground truncate">{s.artistName}</p>
                        </div>
                        {adding === s.id && <Loader2 className="w-3 h-3 animate-spin text-primary flex-shrink-0" />}
                      </button>
                    ))}
                  </>
                ) : !filteredLocal.length ? (
                  <div className="py-6 text-center text-xs text-muted-foreground">No songs found</div>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </div>

      {queue.length === 0 ? (
        <div className="text-center py-6 text-muted-foreground text-sm">
          <Music2 className="w-8 h-8 mx-auto mb-2 opacity-30" />
          <p>No songs in the queue yet</p>
          <p className="text-xs mt-1">Add a song to vote on what plays next</p>
        </div>
      ) : (
        <div className="space-y-2">
          {[...queue].sort((a, b) => b.votes - a.votes).map((item, idx) => {
            const hasVoted = item.votedBy.includes(userId);
            const canPlay = !!item.audioUrl;
            return (
              <div
                key={item.id}
                className={cn(
                  "flex items-center gap-3 p-2 rounded-xl transition group",
                  canPlay ? "bg-white/5 hover:bg-white/8" : "bg-white/3 opacity-70"
                )}
              >
                <span className="text-xs text-muted-foreground w-4 text-center font-bold">{idx + 1}</span>
                <img src={item.coverUrl} alt={item.title} className="w-10 h-10 rounded-md object-cover flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate">{item.title}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {item.artistName}
                    {!canPlay && <span className="ml-1 text-[10px] text-yellow-500/70">(no audio)</span>}
                  </p>
                </div>
                {role === "host" && item.audioUrl && (
                  <button
                    onClick={() => playQueueItem(item)}
                    disabled={playing === item.id}
                    title="Play this song now"
                    className="opacity-0 group-hover:opacity-100 p-1.5 rounded-full bg-primary/20 hover:bg-primary/40 text-primary transition disabled:opacity-50"
                  >
                    {playing === item.id
                      ? <Loader2 className="w-3 h-3 animate-spin" />
                      : <Play className="w-3 h-3 fill-primary" />}
                  </button>
                )}
                <button
                  onClick={() => vote(item.id)}
                  disabled={voting === item.id}
                  className={cn(
                    "flex items-center gap-1 px-2 py-1 rounded-full text-xs font-bold transition",
                    hasVoted
                      ? "bg-primary text-black"
                      : "bg-white/10 hover:bg-white/20 text-foreground"
                  )}
                >
                  {voting === item.id
                    ? <Loader2 className="w-3 h-3 animate-spin" />
                    : <ThumbsUp className="w-3 h-3" />}
                  {item.votes}
                </button>
                {(item.addedBy === userId) && (
                  <button
                    onClick={() => remove(item.id)}
                    className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-red-400 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function InviteFriendsSection({ jamId }: { jamId: string }) {
  const { friends } = useFriends(true);
  const { results, loading: searching, search } = useSearchUsers();
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [, navigate] = useLocation();

  const handleSearch = (v: string) => {
    setQuery(v);
    clearTimeout((handleSearch as any)._t);
    (handleSearch as any)._t = setTimeout(() => search(v), 400);
  };

  const onlineFriends = friends.filter(f => f.isOnline);

  return (
    <div className="space-y-3">
      <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Invite Friends</p>

      {onlineFriends.length > 0 && (
        <div className="space-y-1">
          {onlineFriends.map(f => (
            <div key={f.id} className="flex items-center gap-2 p-2 rounded-xl bg-white/5">
              <Avatar url={f.avatarUrl} name={f.displayName || f.username} />
              <div className="flex-1 min-w-0">
                <button
                  onClick={() => navigate(`/${encodeURIComponent(f.username)}`)}
                  className="text-sm font-semibold truncate hover:underline text-left w-full"
                >
                  {f.displayName || f.username}
                </button>
                <p className="text-xs text-green-400">Online</p>
              </div>
              {f.jamId ? (
                <span className="text-xs text-muted-foreground">In another jam</span>
              ) : (
                <button
                  onClick={() => {
                    try {
                      navigator.clipboard.writeText(`${window.location.origin}${BASE}?jam=${jamId}`);
                    } catch {}
                  }}
                  className="px-3 py-1 bg-primary/20 hover:bg-primary/30 text-primary text-xs font-bold rounded-full transition"
                >
                  Copy invite
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <button
        onClick={() => setSearchOpen(s => !s)}
        className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition"
      >
        <Search className="w-3 h-3" />
        Search users to invite
        {searchOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
      </button>

      {searchOpen && (
        <div>
          <input
            value={query}
            onChange={e => handleSearch(e.target.value)}
            placeholder="Search by username…"
            className="w-full bg-white/10 rounded-full py-2 px-4 text-sm placeholder:text-muted-foreground outline-none focus:bg-white/15 transition mb-2"
          />
          {searching && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground mx-auto" />}
          <div className="space-y-1 max-h-40 overflow-y-auto">
            {results.map(u => (
              <div key={u.id} className="flex items-center gap-2 p-2 rounded-xl bg-white/5">
                <Avatar url={u.avatarUrl} name={u.displayName || u.username} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate">{u.displayName || u.username}</p>
                  <p className="text-xs text-muted-foreground">@{u.username}</p>
                </div>
                <button
                  onClick={() => {
                    try {
                      navigator.clipboard.writeText(`${window.location.origin}${BASE}?jam=${jamId}`);
                    } catch {}
                  }}
                  className="px-2 py-1 bg-white/10 hover:bg-white/20 text-xs font-semibold rounded-full transition"
                >
                  Copy link
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface JamTabProps {
  autoJamId?: string | null;
  onAutoJoinDone?: () => void;
}

export default function JamTab({ autoJamId, onAutoJoinDone }: JamTabProps = {}) {
  const { jam, role } = useJamStore();
  const { startJam, joinJam, leaveJam } = useJamActions();
  const { setJam, clearJam } = useJamStore();
  const { jam: currentJam } = useCurrentJam(true);
  const { playSong } = usePlayerStore();
  const currentSong = usePlayerStore(s => s.currentSong);
  const user = useAuthStore(s => s.user);
  const userId = user?.id ?? "";

  const [jamLoading, setJamLoading] = useState(false);
  const [joinInput, setJoinInput] = useState("");
  const [joinError, setJoinError] = useState("");
  const [showQR, setShowQR] = useState(false);

  useEffect(() => {
    if (currentJam && !jam) setJam(currentJam);
  }, [currentJam, jam, setJam]);

  // Auto-join when opened via invite link (?jam=id in URL)
  useEffect(() => {
    if (!autoJamId || jam) return;
    (async () => {
      setJamLoading(true);
      try {
        const j = await joinJam(autoJamId);
        if (j) {
          setJam(j);
          if (j.currentSong) {
            playSong({
              id: j.currentSong.id,
              title: j.currentSong.title,
              artistName: j.currentSong.artistName,
              albumTitle: j.currentSong.albumTitle ?? "",
              coverUrl: j.currentSong.coverUrl,
              duration: j.currentSong.duration,
              audioUrl: j.currentSong.audioUrl,
              artistId: j.currentSong.artistId,
              albumId: j.currentSong.albumId,
            });
          }
        } else {
          setJoinError("Jam not found or has already ended.");
          setJoinInput(autoJamId);
        }
      } finally {
        setJamLoading(false);
        onAutoJoinDone?.();
      }
    })();
  }, [autoJamId]);

  const inviteLink = jam ? `${window.location.origin}${BASE}?jam=${jam.id}` : "";

  const handleStart = async () => {
    setJamLoading(true);
    try {
      const j = await startJam();
      if (j) setJam(j);
    } finally {
      setJamLoading(false);
    }
  };

  const handleLeave = async () => {
    if (!jam) return;
    await leaveJam(jam.id);
    clearJam();
  };

  const handleJoinByLink = async () => {
    setJoinError("");
    const raw = joinInput.trim();
    if (!raw) return;
    let jamId = raw;
    try {
      const url = new URL(raw);
      const param = url.searchParams.get("jam");
      if (param) jamId = param;
    } catch {}
    setJamLoading(true);
    try {
      const j = await joinJam(jamId);
      if (j) {
        setJam(j);
        if (j.currentSong) {
          playSong({
            id: j.currentSong.id,
            title: j.currentSong.title,
            artistName: j.currentSong.artistName,
            albumTitle: j.currentSong.albumTitle,
            coverUrl: j.currentSong.coverUrl,
            duration: j.currentSong.duration,
            audioUrl: j.currentSong.audioUrl,
            artistId: j.currentSong.artistId,
            albumId: j.currentSong.albumId,
          });
        }
        setJoinInput("");
      } else {
        setJoinError("Jam not found or has ended.");
      }
    } catch {
      setJoinError("Could not join — check the link and try again.");
    } finally {
      setJamLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 py-2">

      {/* Active Jam Header */}
      {jam ? (
        <div className="rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/20 p-4 space-y-4">
          {/* Status */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-primary animate-pulse" />
              <p className="text-sm font-bold text-primary">
                {role === "host" ? "Your Jam is live" : `Jamming with ${jam.host?.displayName}`}
              </p>
            </div>
            <button
              onClick={handleLeave}
              className="flex items-center gap-1 px-3 py-1 text-xs font-bold text-red-400 border border-red-400/30 rounded-full hover:bg-red-400/10 transition"
            >
              <LogOut className="w-3 h-3" />
              {role === "host" ? "End" : "Leave"}
            </button>
          </div>

          {/* Currently playing */}
          {jam.currentSong && (
            <div className="flex items-center gap-3 bg-white/5 rounded-xl p-2">
              <img src={jam.currentSong.coverUrl} alt="" className="w-12 h-12 rounded-lg object-cover" />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground font-medium">Now playing</p>
                <p className="text-sm font-bold truncate">{jam.currentSong.title}</p>
                <p className="text-xs text-muted-foreground truncate">{jam.currentSong.artistName}</p>
              </div>
            </div>
          )}

          {/* Members */}
          {jam.members.length > 0 && (
            <div className="flex items-center gap-2">
              <div className="flex -space-x-2">
                {jam.members.slice(0, 5).map(m => (
                  <Avatar key={m.id} url={m.avatarUrl} name={m.displayName} size={7} />
                ))}
              </div>
              <p className="text-xs text-muted-foreground">{jam.members.length} listening</p>
            </div>
          )}

          {/* Invite section */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 bg-black/20 rounded-xl px-3 py-2">
              <Link2 className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
              <p className="text-xs text-muted-foreground truncate flex-1">{inviteLink}</p>
              <CopyButton text={inviteLink} label="Copy" />
            </div>

            <button
              onClick={() => setShowQR(s => !s)}
              className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition"
            >
              <QrCode className="w-3.5 h-3.5" />
              {showQR ? "Hide QR code" : "Show QR code"}
            </button>

            {showQR && (
              <div className="flex justify-center p-4 bg-white rounded-2xl">
                <QRCodeSVG value={inviteLink} size={180} />
              </div>
            )}
          </div>
        </div>
      ) : (
        /* No active jam — start or join */
        <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-4">
          <div className="flex items-center gap-2 mb-1">
            <Radio className="w-4 h-4 text-primary" />
            <p className="text-sm font-bold">Start a Jam</p>
          </div>
          <p className="text-xs text-muted-foreground">Listen together with friends in real time. Start a Jam, share the link, and vibe.</p>
          <button
            onClick={handleStart}
            disabled={jamLoading || !currentSong}
            className="w-full py-2.5 bg-primary text-black text-sm font-bold rounded-full hover:scale-[1.02] transition disabled:opacity-40 disabled:hover:scale-100"
          >
            {jamLoading ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : currentSong ? "Start a Jam" : "Play a song first"}
          </button>

          <div className="relative flex items-center gap-2">
            <div className="flex-1 h-px bg-white/10" />
            <span className="text-xs text-muted-foreground">or join one</span>
            <div className="flex-1 h-px bg-white/10" />
          </div>

          <div className="space-y-2">
            <div className="flex gap-2">
              <input
                value={joinInput}
                onChange={e => { setJoinInput(e.target.value); setJoinError(""); }}
                placeholder="Paste invite link or Jam ID…"
                className="flex-1 bg-white/10 rounded-full py-2 px-4 text-sm placeholder:text-muted-foreground outline-none focus:bg-white/15 transition"
                onKeyDown={e => e.key === "Enter" && handleJoinByLink()}
              />
              <button
                onClick={handleJoinByLink}
                disabled={jamLoading || !joinInput.trim()}
                className="px-4 py-2 bg-white text-black text-xs font-bold rounded-full hover:bg-white/90 transition disabled:opacity-40"
              >
                {jamLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Join"}
              </button>
            </div>
            {joinError && <p className="text-xs text-red-400">{joinError}</p>}
          </div>
        </div>
      )}

      {/* Queue — only when in a jam */}
      {jam && (
        <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
          <QueueSection jamId={jam.id} userId={userId} />
        </div>
      )}

      {/* Friends to invite — only when in a jam */}
      {jam && (
        <div className="rounded-2xl bg-white/5 border border-white/10 p-4">
          <InviteFriendsSection jamId={jam.id} />
        </div>
      )}

      {/* How it works — only when not in a jam */}
      {!jam && (
        <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-3">
          <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">How Jam works</p>
          <div className="space-y-3">
            {[
              { icon: <Radio className="w-4 h-4 text-primary" />, text: "Host starts a Jam and shares the link or QR code" },
              { icon: <Users className="w-4 h-4 text-primary" />, text: "Friends join via link and listen in sync" },
              { icon: <ThumbsUp className="w-4 h-4 text-primary" />, text: "Everyone adds songs to the queue and votes — most votes plays next" },
            ].map((step, i) => (
              <div key={i} className="flex items-start gap-3">
                <div className="mt-0.5">{step.icon}</div>
                <p className="text-sm text-muted-foreground">{step.text}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
