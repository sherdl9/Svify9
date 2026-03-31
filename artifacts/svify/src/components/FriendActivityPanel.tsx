import { useState, useRef, useEffect } from "react";
import { useLocation } from "wouter";
import { X, UserPlus, Search, Check, Music2, Users, Loader2, Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  useFriends, useSearchUsers, useSendFriendRequest, useCancelFriendRequest,
  useJamActions, useCurrentJam, useRemoveFriend,
} from "@/hooks/useSocial";
import { useJamStore } from "@/store/useJamStore";
import { usePlayerStore } from "@/store/usePlayerStore";
import { useSocialStore } from "@/store/useSocialStore";
import type { FriendUser } from "@/hooks/useSocial";

interface Props {
  open: boolean;
  onClose: () => void;
}

function Avatar({ url, name, size = 10 }: { url?: string; name: string; size?: number }) {
  const cls = `w-${size} h-${size} rounded-full flex-shrink-0 flex items-center justify-center overflow-hidden`;
  if (url) return <img src={url} alt={name} className={`${cls} object-cover`} />;
  return (
    <div className={`${cls} bg-primary`}>
      <span className="text-black font-bold text-sm">{name.charAt(0).toUpperCase()}</span>
    </div>
  );
}

function FriendRow({
  friend, onJoinJam, onViewProfile,
}: {
  friend: FriendUser;
  onJoinJam: (jamId: string) => void;
  onViewProfile: (username: string) => void;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3 hover:bg-white/5 transition group rounded-lg">
      <button
        onClick={() => onViewProfile(friend.username)}
        className="relative flex-shrink-0 focus:outline-none"
        title={`View ${friend.displayName || friend.username}'s profile`}
      >
        <Avatar url={friend.avatarUrl} name={friend.displayName || friend.username} />
        <span className={cn(
          "absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-[#121212]",
          friend.isOnline ? "bg-green-400" : "bg-gray-500"
        )} />
      </button>

      <div className="flex-1 min-w-0">
        <button
          onClick={() => onViewProfile(friend.username)}
          className="text-sm font-semibold text-foreground truncate max-w-full hover:underline focus:outline-none text-left"
        >
          {friend.displayName || friend.username}
        </button>
        {friend.currentSong ? (
          <div className="flex items-center gap-2 mt-1">
            {friend.currentSong.coverUrl && (
              <img
                src={friend.currentSong.coverUrl}
                alt=""
                className="w-7 h-7 rounded object-cover flex-shrink-0"
              />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <Music2 className="w-3 h-3 text-primary flex-shrink-0" />
                <p className="text-xs text-primary font-medium truncate">{friend.currentSong.title}</p>
              </div>
              <p className="text-xs text-muted-foreground truncate">{friend.currentSong.artistName}</p>
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            {friend.isOnline ? "Online" : "Offline"}
          </p>
        )}
      </div>

      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
        {friend.jamId && (
          <button
            onClick={() => onJoinJam(friend.jamId!)}
            title="Join Jam"
            className="px-2 py-1 bg-primary/20 text-primary text-xs font-bold rounded-full hover:bg-primary/30 transition whitespace-nowrap"
          >
            Join Jam
          </button>
        )}
      </div>
    </div>
  );
}

function AddFriendSection({
  onAdded, friendIds, onViewProfile,
}: {
  onAdded: () => void;
  friendIds: Set<string>;
  onViewProfile: (username: string) => void;
}) {
  const [query, setQuery] = useState("");
  // sentMap holds friendshipId for requests we sent this session; keyed by userId
  const [sentMap, setSentMap] = useState<Map<string, number>>(new Map());
  const [cancellingIds, setCancellingIds] = useState<Set<string>>(new Set());
  const { results, loading, search } = useSearchUsers();
  const { send, loading: sending, error } = useSendFriendRequest();
  const cancelRequest = useCancelFriendRequest();
  const { pendingSent, addPendingSent, removePendingSent } = useSocialStore();
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Seed sentMap from persisted store whenever results change
  // so re-opening the panel shows the correct state
  useEffect(() => {
    setSentMap(prev => {
      const next = new Map(prev);
      results.forEach(u => {
        // server told us we already sent a request
        if (u.friendshipStatus === "pending_sent" && u.friendshipId != null) {
          next.set(u.id, u.friendshipId);
        }
        // or our in-memory store knows about it
        if (!next.has(u.id) && pendingSent[u.id]) {
          next.set(u.id, pendingSent[u.id].friendshipId);
        }
      });
      return next;
    });
  }, [results, pendingSent]);

  const handleInput = (v: string) => {
    setQuery(v);
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(() => search(v), 400);
  };

  const handleSend = async (userId: string) => {
    const u = results.find(r => r.id === userId);
    const result = await send(userId);
    if (result !== false) {
      if (result > 0) {
        setSentMap(prev => new Map([...prev, [userId, result]]));
        if (u) {
          addPendingSent({
            id: u.id,
            username: u.username,
            displayName: u.displayName || u.username,
            avatarUrl: u.avatarUrl,
            friendshipId: result,
          });
        }
      }
      onAdded();
    }
  };

  const handleCancel = async (userId: string) => {
    const friendshipId = sentMap.get(userId);
    if (!friendshipId || friendshipId < 0) return;
    setCancellingIds(prev => new Set([...prev, userId]));
    await cancelRequest(friendshipId);
    removePendingSent(userId);
    setSentMap(prev => {
      const next = new Map(prev);
      next.delete(userId);
      return next;
    });
    setCancellingIds(prev => {
      const next = new Set(prev);
      next.delete(userId);
      return next;
    });
    onAdded();
  };

  return (
    <div className="border-t border-white/10 pt-4 mx-4">
      <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-3">Add Friend</p>
      <div className="relative mb-3">
        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input
          value={query}
          onChange={e => handleInput(e.target.value)}
          placeholder="Search by username or name…"
          className="w-full bg-white/10 rounded-full py-2 pl-8 pr-3 text-sm placeholder:text-muted-foreground outline-none focus:bg-white/15 transition"
        />
        {loading && <Loader2 className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground animate-spin" />}
      </div>

      {error && <p className="text-xs text-red-400 mb-2">{error}</p>}

      <div className="space-y-1 max-h-48 overflow-y-auto">
        {results.map(u => {
          const isFriend = friendIds.has(u.id);
          const isSent = sentMap.has(u.id);
          const isReceivedPending = !isFriend && !isSent && u.friendshipStatus === "pending_received";
          return (
            <div key={u.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-white/5 transition">
              <button
                onClick={() => onViewProfile(u.username)}
                className="focus:outline-none"
                title={`View ${u.displayName || u.username}'s profile`}
              >
                <Avatar url={u.avatarUrl} name={u.displayName || u.username} size={8} />
              </button>
              <div className="flex-1 min-w-0">
                <button
                  onClick={() => onViewProfile(u.username)}
                  className="text-sm font-semibold truncate max-w-full hover:underline focus:outline-none text-left block"
                >
                  {u.displayName || u.username}
                </button>
                <p className="text-xs text-muted-foreground truncate">@{u.username}</p>
              </div>

              {isFriend ? (
                <div className="flex items-center gap-1 text-muted-foreground text-xs font-semibold">
                  <Check className="w-3.5 h-3.5" /> Friends
                </div>
              ) : isSent ? (
                <button
                  onClick={() => handleCancel(u.id)}
                  disabled={cancellingIds.has(u.id)}
                  title="Cancel friend request"
                  className="flex items-center gap-1 px-3 py-1 border border-primary/40 text-primary text-xs font-semibold rounded-full hover:border-red-400 hover:text-red-400 hover:bg-red-400/10 transition disabled:opacity-50"
                >
                  {cancellingIds.has(u.id) ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <X className="w-3 h-3" />
                  )}
                  Cancel
                </button>
              ) : isReceivedPending ? (
                <div className="flex items-center gap-1 text-yellow-400 text-xs font-semibold border border-yellow-400/30 bg-yellow-400/10 px-2.5 py-1 rounded-full">
                  <Clock className="w-3 h-3" /> Pending
                </div>
              ) : (
                <button
                  onClick={() => handleSend(u.id)}
                  disabled={sending}
                  className="flex items-center gap-1 px-3 py-1 bg-white text-black text-xs font-bold rounded-full hover:scale-105 transition disabled:opacity-50"
                >
                  <UserPlus className="w-3 h-3" /> Add
                </button>
              )}
            </div>
          );
        })}
        {query && !loading && results.length === 0 && (
          <p className="text-xs text-muted-foreground text-center py-3">No users found</p>
        )}
      </div>
    </div>
  );
}

export default function FriendActivityPanel({ open, onClose }: Props) {
  const { friends, loading, refresh } = useFriends(open);
  const { jam, role } = useJamStore();
  const { startJam, joinJam, leaveJam } = useJamActions();
  const { setJam, clearJam } = useJamStore();
  const { jam: currentJam } = useCurrentJam(open);
  const currentSong = usePlayerStore(s => s.currentSong);
  const { playSong } = usePlayerStore();
  const { pendingSent, removePendingSent, pruneFriends } = useSocialStore();
  const cancelRequest = useCancelFriendRequest();

  const [, navigate] = useLocation();
  const [showAddFriend, setShowAddFriend] = useState(false);
  const [jamLoading, setJamLoading] = useState(false);
  const [cancellingIds, setCancellingIds] = useState<Set<string>>(new Set());

  // Auto-prune pending entries that became actual friends
  useEffect(() => {
    if (friends.length > 0) {
      pruneFriends(friends.map(f => f.id));
    }
  }, [friends, pruneFriends]);

  const pendingList = Object.values(pendingSent).filter(
    p => !friends.some(f => f.id === p.id)
  );

  const handleCancelPending = async (userId: string, friendshipId: number) => {
    setCancellingIds(prev => new Set([...prev, userId]));
    await cancelRequest(friendshipId);
    removePendingSent(userId);
    setCancellingIds(prev => {
      const next = new Set(prev);
      next.delete(userId);
      return next;
    });
  };

  const handleViewProfile = (username: string) => {
    onClose();
    navigate(`/${encodeURIComponent(username)}`);
  };

  const online = friends.filter(f => f.isOnline);
  const offline = friends.filter(f => !f.isOnline);

  const handleStartJam = async () => {
    setJamLoading(true);
    try {
      const newJam = await startJam();
      if (newJam) setJam(newJam);
    } finally {
      setJamLoading(false);
    }
  };

  const handleLeaveJam = async () => {
    if (!jam) return;
    await leaveJam(jam.id);
    clearJam();
  };

  const handleJoinJam = async (jamId: string) => {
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
      }
    } finally {
      setJamLoading(false);
    }
  };

  return (
    <div
      className={cn(
        "fixed top-0 right-0 h-full w-full md:w-[320px] bg-[#121212] border-l border-white/10 z-50 flex flex-col shadow-2xl transition-transform duration-300",
        open ? "translate-x-0" : "translate-x-full"
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-white/10 flex-shrink-0">
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-foreground" />
          <h2 className="font-bold text-base">Friend Activity</h2>
        </div>
        <button
          onClick={onClose}
          className="w-7 h-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-white/10 transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto py-3 space-y-1 relative">
        {/* Jam section */}
        <div className="mx-4 mb-4 p-3 rounded-xl bg-white/5 border border-white/10">
          {jam ? (
            <div>
              <div className="flex items-center gap-2 mb-2">
                <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                <p className="text-sm font-bold text-primary">
                  {role === "host" ? "Your Jam is live" : `Jamming with ${jam.host?.displayName}`}
                </p>
              </div>

              {jam.currentSong && (
                <div className="flex items-center gap-2 mb-3">
                  <img src={jam.currentSong.coverUrl} alt="" className="w-8 h-8 rounded object-cover" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{jam.currentSong.title}</p>
                    <p className="text-xs text-muted-foreground truncate">{jam.currentSong.artistName}</p>
                  </div>
                </div>
              )}

              {jam.members.length > 0 && (
                <div className="flex items-center gap-1 mb-3">
                  {jam.members.map(m => (
                    <Avatar key={m.id} url={m.avatarUrl} name={m.displayName} size={6} />
                  ))}
                  <p className="text-xs text-muted-foreground ml-1">
                    {jam.members.length} listening
                  </p>
                </div>
              )}

              <button
                onClick={handleLeaveJam}
                className="w-full py-1.5 text-xs font-bold text-red-400 border border-red-400/30 rounded-full hover:bg-red-400/10 transition"
              >
                {role === "host" ? "End Jam" : "Leave Jam"}
              </button>
            </div>
          ) : (
            <div>
              <p className="text-xs text-muted-foreground mb-2">
                Start a Jam to listen with friends in real time
              </p>
              <button
                onClick={handleStartJam}
                disabled={jamLoading || !currentSong}
                className="w-full py-2 text-xs font-bold bg-primary text-black rounded-full hover:scale-105 transition disabled:opacity-40 disabled:hover:scale-100"
              >
                {jamLoading ? "Starting…" : currentSong ? "Start a Jam" : "Play a song first"}
              </button>
            </div>
          )}
        </div>

        {/* Pending sent requests */}
        {pendingList.length > 0 && (
          <div className={online.length || offline.length ? "mb-3" : ""}>
            <p className="px-4 pb-1 text-xs font-bold text-muted-foreground uppercase tracking-wider">
              Pending — {pendingList.length}
            </p>
            {pendingList.map(p => (
              <div
                key={p.id}
                className="flex items-center gap-3 px-4 py-3 hover:bg-white/5 transition group rounded-lg"
              >
                <button
                  onClick={() => { onClose(); navigate(`/${encodeURIComponent(p.username)}`); }}
                  className="relative flex-shrink-0 focus:outline-none"
                >
                  <Avatar url={p.avatarUrl} name={p.displayName || p.username} />
                  <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-[#121212] bg-yellow-400" />
                </button>
                <div className="flex-1 min-w-0">
                  <button
                    onClick={() => { onClose(); navigate(`/${encodeURIComponent(p.username)}`); }}
                    className="text-sm font-semibold text-foreground truncate max-w-full hover:underline focus:outline-none text-left"
                  >
                    {p.displayName || p.username}
                  </button>
                  <div className="flex items-center gap-1 mt-0.5">
                    <Clock className="w-3 h-3 text-yellow-400" />
                    <span className="text-xs text-yellow-400">Request sent</span>
                  </div>
                </div>
                <button
                  onClick={() => handleCancelPending(p.id, p.friendshipId)}
                  disabled={cancellingIds.has(p.id)}
                  title="Cancel request"
                  className="opacity-0 group-hover:opacity-100 flex items-center gap-1 px-2.5 py-1 border border-white/20 text-muted-foreground text-xs rounded-full hover:border-red-400/50 hover:text-red-400 transition disabled:opacity-40"
                >
                  {cancellingIds.has(p.id) ? <Loader2 className="w-3 h-3 animate-spin" /> : <X className="w-3 h-3" />}
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Online friends */}
        {online.length > 0 && (
          <div>
            <p className="px-4 pb-1 text-xs font-bold text-muted-foreground uppercase tracking-wider">
              Online — {online.length}
            </p>
            {online.map(f => (
              <FriendRow key={f.id} friend={f} onJoinJam={handleJoinJam} onViewProfile={handleViewProfile} />
            ))}
          </div>
        )}

        {/* Offline friends */}
        {offline.length > 0 && (
          <div className={online.length ? "mt-3" : ""}>
            <p className="px-4 pb-1 text-xs font-bold text-muted-foreground uppercase tracking-wider">
              Offline — {offline.length}
            </p>
            {offline.map(f => (
              <FriendRow key={f.id} friend={f} onJoinJam={handleJoinJam} onViewProfile={handleViewProfile} />
            ))}
          </div>
        )}

        {loading && friends.length === 0 && (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          </div>
        )}

        {!loading && friends.length === 0 && (
          <div className="text-center px-6 py-6">
            <Users className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
            <p className="text-sm font-semibold text-foreground mb-1">No friends yet</p>
            <p className="text-xs text-muted-foreground">Search for friends to add them</p>
          </div>
        )}

        {/* Add Friend */}
        <div className="pt-2 pb-4">
          {showAddFriend ? (
            <AddFriendSection
              onAdded={refresh}
              friendIds={new Set(friends.map(f => f.id))}
              onViewProfile={handleViewProfile}
            />
          ) : (
            <div className="mx-4">
              <button
                onClick={() => setShowAddFriend(true)}
                className="w-full flex items-center justify-center gap-2 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground border border-white/10 rounded-full hover:border-white/20 hover:bg-white/5 transition"
              >
                <UserPlus className="w-4 h-4" />
                Add Friend
              </button>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
