import { useParams, useLocation } from "wouter";
import {
  ArrowLeft, MapPin, Music2, Headphones, Globe,
  Instagram, Twitter, Youtube, Link2, ListMusic,
  UserPlus, UserMinus, UserCheck, Loader2, Calendar, Clock, X, Share2, Check,
} from "lucide-react";
import {
  useUserProfileByUsername,
  useSendFriendRequest,
  useRemoveFriend,
  useCancelFriendRequest,
} from "@/hooks/useSocial";
import { useAuthStore } from "@/store/useAuthStore";
import { useSocialStore } from "@/store/useSocialStore";
import { useState } from "react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

function calcAge(birthdate: string): number | null {
  try {
    const birth = new Date(birthdate);
    const now = new Date();
    let age = now.getFullYear() - birth.getFullYear();
    const m = now.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age--;
    return age >= 0 && age < 120 ? age : null;
  } catch {
    return null;
  }
}

function timeAgo(dateStr: string): string {
  try {
    const ms = Date.now() - new Date(dateStr).getTime();
    const days = Math.floor(ms / 86400000);
    if (days < 30) return `${days}d ago`;
    const months = Math.floor(days / 30);
    if (months < 12) return `${months} month${months !== 1 ? "s" : ""} ago`;
    const years = Math.floor(months / 12);
    return `${years} year${years !== 1 ? "s" : ""} ago`;
  } catch {
    return "";
  }
}

export default function UserPublicProfile() {
  const { username } = useParams<{ username: string }>();
  const [, navigate] = useLocation();
  const { user } = useAuthStore();
  const myId = user?.id;
  const { addPendingSent, removePendingSent } = useSocialStore();

  const { data, loading, error, refresh } = useUserProfileByUsername(username ?? null);
  const { send, loading: sending } = useSendFriendRequest();
  const removeFriend = useRemoveFriend();
  const cancelRequest = useCancelFriendRequest();
  const [actionLoading, setActionLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const profile = data?.profile;
  const profileId = profile?.id ?? null;
  const friendshipStatus = data?.friendshipStatus ?? "none";
  const friendshipId = data?.friendshipId ?? null;
  const playlists = data?.playlists ?? [];

  const isOwnProfile = myId && profileId && myId === profileId;
  const displayName = profile?.displayName || profile?.username || "Unknown";

  const age = profile?.birthdate ? calcAge(profile.birthdate) : null;
  const accountAge = profile?.createdAt ? timeAgo(profile.createdAt) : null;

  const socials = profile ? [
    { href: profile.spotifyUrl, icon: Music2, label: "Spotify", color: "text-[#1DB954]" },
    { href: profile.instagramUrl, icon: Instagram, label: "Instagram", color: "text-pink-400" },
    { href: profile.twitterUrl, icon: Twitter, label: "Twitter / X", color: "text-sky-400" },
    { href: profile.soundcloudUrl, icon: Link2, label: "SoundCloud", color: "text-orange-400" },
    { href: profile.youtubeUrl, icon: Youtube, label: "YouTube", color: "text-red-500" },
    { href: profile.websiteUrl, icon: Globe, label: "Website", color: "text-muted-foreground" },
  ].filter(s => !!s.href) : [];

  const handleAddFriend = async () => {
    if (!profileId || !profile) return;
    setActionLoading(true);
    const result = await send(profileId);
    if (result && result > 0) {
      addPendingSent({
        id: profileId,
        username: profile.username,
        displayName: profile.displayName || profile.username,
        avatarUrl: profile.avatarUrl,
        friendshipId: result,
      });
    }
    await refresh();
    setActionLoading(false);
  };

  const handleRemoveFriend = async () => {
    if (!profileId) return;
    setActionLoading(true);
    removePendingSent(profileId);
    await removeFriend(profileId);
    await refresh();
    setActionLoading(false);
  };

  const handleCancelRequest = async () => {
    if (!friendshipId) return;
    setActionLoading(true);
    if (profileId) removePendingSent(profileId);
    await cancelRequest(friendshipId);
    await refresh();
    setActionLoading(false);
  };

  return (
    <div className="min-h-screen bg-[#121212]">
      {/* Back button */}
      <div className="sticky top-0 z-20 px-4 md:px-8 pt-4 pb-2 flex items-center gap-3">
        <button
          onClick={() => window.history.back()}
          className="w-9 h-9 rounded-full bg-black/60 flex items-center justify-center hover:bg-black transition backdrop-blur-sm"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
      </div>

      {/* Loading */}
      {loading && (
        <div className="flex flex-col items-center justify-center py-32 gap-4">
          <Loader2 className="w-10 h-10 animate-spin text-primary" />
          <p className="text-muted-foreground text-sm">Loading profile…</p>
        </div>
      )}

      {/* Error */}
      {!loading && error && (
        <div className="flex flex-col items-center justify-center py-32 gap-4 px-8 text-center">
          <p className="text-muted-foreground">Couldn't load this profile.</p>
          <button
            onClick={refresh}
            className="px-5 py-2 bg-primary text-black text-sm font-bold rounded-full"
          >
            Try again
          </button>
        </div>
      )}

      {/* Profile content */}
      {!loading && !error && profile && (
        <>
          {/* Gradient hero */}
          <div className="relative w-full h-48 md:h-64 bg-gradient-to-b from-primary/50 via-primary/15 to-transparent -mt-14 pt-14">
            <div className="absolute inset-0 bg-gradient-to-b from-indigo-900/30 to-transparent" />
          </div>

          <div className="px-4 md:px-8 -mt-20 md:-mt-28 pb-16 relative z-10">
            {/* Avatar + name row */}
            <div className="flex flex-col md:flex-row items-center md:items-end gap-4 md:gap-6 mb-6">
              {/* Avatar */}
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={displayName}
                  className="w-28 h-28 md:w-40 md:h-40 rounded-full object-cover shadow-2xl border-4 border-background flex-shrink-0"
                />
              ) : (
                <div className="w-28 h-28 md:w-40 md:h-40 rounded-full bg-primary flex items-center justify-center shadow-2xl border-4 border-background flex-shrink-0">
                  <span className="text-5xl md:text-6xl font-bold text-black">
                    {displayName.charAt(0).toUpperCase()}
                  </span>
                </div>
              )}

              <div className="text-center md:text-left flex-1 min-w-0">
                <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-1">Profile</p>
                <h1 className="text-3xl md:text-6xl font-extrabold tracking-tight mb-1 truncate">{displayName}</h1>
                {profile.username && (
                  <p className="text-sm text-muted-foreground">@{profile.username}</p>
                )}

                {/* Meta badges */}
                <div className="flex flex-wrap items-center gap-3 mt-2 justify-center md:justify-start">
                  {profile.location && (
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      <MapPin className="w-3 h-3" /> {profile.location}
                    </span>
                  )}
                  {age !== null && (
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Calendar className="w-3 h-3" /> {age} years old
                    </span>
                  )}
                  {accountAge && (
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Clock className="w-3 h-3" /> Joined {accountAge}
                    </span>
                  )}
                </div>
              </div>

              {/* Friend action buttons (only for other users) */}
              {!isOwnProfile && myId && (
                <div className="flex-shrink-0">
                  {friendshipStatus === "none" && (
                    <button
                      onClick={handleAddFriend}
                      disabled={actionLoading || sending}
                      className="flex items-center gap-2 px-5 py-2 rounded-full bg-primary text-black text-sm font-bold hover:bg-primary/90 transition disabled:opacity-60"
                    >
                      {(actionLoading || sending) ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                      Add Friend
                    </button>
                  )}
                  {friendshipStatus === "friends" && (
                    <button
                      onClick={handleRemoveFriend}
                      disabled={actionLoading}
                      className="group flex items-center gap-2 px-5 py-2 rounded-full border border-white/30 text-white/80 text-sm font-semibold hover:border-red-400 hover:text-red-400 hover:bg-red-400/10 transition disabled:opacity-60"
                    >
                      {actionLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <UserMinus className="w-4 h-4 group-hover:hidden" />
                          <X className="w-4 h-4 hidden group-hover:block" />
                        </>
                      )}
                      <span className="group-hover:hidden">Friends</span>
                      <span className="hidden group-hover:inline">Remove Friend</span>
                    </button>
                  )}
                  {friendshipStatus === "pending_sent" && (
                    <button
                      onClick={handleCancelRequest}
                      disabled={actionLoading}
                      className="group flex items-center gap-2 px-5 py-2 rounded-full border border-primary/50 text-primary text-sm font-semibold hover:border-red-400 hover:text-red-400 hover:bg-red-400/10 transition disabled:opacity-60"
                    >
                      {actionLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <UserCheck className="w-4 h-4 group-hover:hidden" />
                          <X className="w-4 h-4 hidden group-hover:block" />
                        </>
                      )}
                      <span className="group-hover:hidden">Request Sent</span>
                      <span className="hidden group-hover:inline">Cancel Request</span>
                    </button>
                  )}
                  {friendshipStatus === "pending_received" && (
                    <button
                      onClick={handleAddFriend}
                      disabled={actionLoading}
                      className="flex items-center gap-2 px-5 py-2 rounded-full bg-primary text-black text-sm font-bold hover:bg-primary/90 transition disabled:opacity-60"
                    >
                      {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
                      Accept Request
                    </button>
                  )}
                </div>
              )}

              {/* Own profile — edit + share buttons */}
              {isOwnProfile && (
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    onClick={() => navigate("/profile-setup")}
                    className="px-5 py-2 rounded-full border border-white/30 text-sm font-semibold hover:border-white hover:text-white text-white/80 transition"
                  >
                    Edit profile
                  </button>
                  <button
                    onClick={() => {
                      const link = `${window.location.origin}/${profile?.username ?? username}`;
                      navigator.clipboard.writeText(link).then(() => {
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      });
                    }}
                    title="Copy profile link"
                    className="w-9 h-9 rounded-full border border-white/30 flex items-center justify-center text-white/70 hover:border-white hover:text-white transition"
                  >
                    {copied ? <Check className="w-4 h-4 text-green-400" /> : <Share2 className="w-4 h-4" />}
                  </button>
                </div>
              )}
            </div>

            {/* Bio */}
            {profile.bio && (
              <p className="text-sm text-white/80 mb-6 max-w-xl leading-relaxed">{profile.bio}</p>
            )}

            {/* Currently playing */}
            {profile.currentSong && (
              <div className="mb-6 flex items-center gap-3 p-3 rounded-xl bg-white/5 border border-white/10 max-w-sm">
                {profile.currentSong.coverUrl ? (
                  <img
                    src={profile.currentSong.coverUrl}
                    alt={profile.currentSong.title}
                    className="w-10 h-10 rounded object-cover flex-shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded bg-white/10 flex-shrink-0 flex items-center justify-center">
                    <Music2 className="w-4 h-4 text-muted-foreground" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider mb-0.5">Now Playing</p>
                  <p className="text-sm font-semibold truncate">{profile.currentSong.title || "Unknown"}</p>
                  {profile.currentSong.artist && (
                    <p className="text-xs text-muted-foreground truncate">{profile.currentSong.artist}</p>
                  )}
                </div>
                {/* Animated bars */}
                <div className="flex-shrink-0 flex items-end gap-0.5 h-5 ml-auto">
                  {[1, 2, 3].map(i => (
                    <div
                      key={i}
                      className="w-1 bg-primary rounded-full animate-pulse"
                      style={{ height: `${40 + i * 20}%`, animationDelay: `${i * 0.15}s` }}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Music genres / interests */}
            {(profile.musicGenres ?? []).length > 0 && (
              <div className="mb-6">
                <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2">
                  <Music2 className="w-4 h-4" /> Favorite Genres
                </h2>
                <div className="flex flex-wrap gap-2">
                  {(profile.musicGenres ?? []).map(genre => (
                    <span
                      key={genre}
                      className="px-3 py-1 bg-white/10 text-sm font-medium rounded-full"
                    >
                      {genre}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Favorite artists */}
            {profile.favoriteArtists && (
              <div className="mb-6">
                <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-2">
                  <Headphones className="w-4 h-4" /> Favorite Artists
                </h2>
                <p className="text-sm text-white/80">{profile.favoriteArtists}</p>
              </div>
            )}

            {/* Listening mood */}
            {profile.listeningMood && (
              <div className="mb-6">
                <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-2">
                  Listening Mood
                </h2>
                <span className="px-3 py-1 rounded-full bg-primary/20 text-primary text-sm font-medium border border-primary/30">
                  {profile.listeningMood}
                </span>
              </div>
            )}

            {/* Social links */}
            {socials.length > 0 && (
              <div className="mb-6">
                <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-3">Links</h2>
                <div className="flex flex-wrap gap-2">
                  {socials.map(({ href, icon: Icon, label, color }) => (
                    <a
                      key={label}
                      href={href!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 transition text-sm font-medium"
                    >
                      <Icon className={`w-4 h-4 ${color}`} />
                      {label}
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Public playlists */}
            {playlists.length > 0 && (
              <div className="mb-6">
                <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2">
                  <ListMusic className="w-4 h-4" /> Public Playlists
                </h2>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                  {playlists.map(pl => (
                    <button
                      key={pl.id}
                      onClick={() => navigate(`/playlist/${pl.id}`)}
                      className="flex flex-col gap-2 p-3 rounded-lg bg-white/5 hover:bg-white/10 transition text-left"
                    >
                      <div className="w-full aspect-square rounded-md bg-white/10 overflow-hidden flex-shrink-0">
                        {pl.coverUrl ? (
                          <img src={pl.coverUrl} alt={pl.name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <ListMusic className="w-6 h-6 text-muted-foreground" />
                          </div>
                        )}
                      </div>
                      <p className="text-sm font-semibold truncate">{pl.name}</p>
                      {pl.description && (
                        <p className="text-xs text-muted-foreground line-clamp-2">{pl.description}</p>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Empty state */}
            {!profile.bio && (profile.musicGenres ?? []).length === 0 && !profile.favoriteArtists && socials.length === 0 && playlists.length === 0 && !profile.currentSong && (
              <div className="py-12 text-center">
                <p className="text-muted-foreground text-sm">
                  {isOwnProfile ? "Your profile is looking a bit empty." : "This user hasn't filled in their profile yet."}
                </p>
                {isOwnProfile && (
                  <button
                    onClick={() => navigate("/profile-setup")}
                    className="mt-3 px-5 py-2 bg-white text-black text-sm font-bold rounded-full hover:bg-gray-200 transition"
                  >
                    Complete your profile
                  </button>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
