import { useState } from "react";
import {
  X, MapPin, Music2, Headphones, ArrowLeft, UserPlus, UserMinus, UserCheck,
  Instagram, Twitter, Youtube, Globe, Link2, Loader2, ListMusic,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  useUserProfile, useSendFriendRequest, useRemoveFriend, useCancelFriendRequest,
} from "@/hooks/useSocial";

interface Props {
  userId: string | null;
  onClose: () => void;
  onFriendshipChange?: () => void;
}

function Avatar({ url, name, size = 24 }: { url?: string | null; name: string; size?: number }) {
  const cls = `w-${size} h-${size} rounded-full flex-shrink-0 flex items-center justify-center overflow-hidden`;
  if (url) return <img src={url} alt={name} className={`${cls} object-cover`} />;
  return (
    <div className={`${cls} bg-primary`}>
      <span className="text-black font-bold text-3xl">{name.charAt(0).toUpperCase()}</span>
    </div>
  );
}

function SocialLink({ href, icon: Icon, label, color }: {
  href: string; icon: React.ElementType; label: string; color: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 transition text-xs font-medium"
    >
      <Icon className={`w-3.5 h-3.5 ${color}`} />
      {label}
    </a>
  );
}

export default function UserProfilePanel({ userId, onClose, onFriendshipChange }: Props) {
  const { data, loading, error, refresh } = useUserProfile(userId);
  const { send, loading: sending } = useSendFriendRequest();
  const removeFriend = useRemoveFriend();
  const cancelRequest = useCancelFriendRequest();
  const [actionLoading, setActionLoading] = useState(false);

  const profile = data?.profile;
  const friendshipStatus = data?.friendshipStatus ?? "none";
  const friendshipId = data?.friendshipId ?? null;
  const playlists = data?.playlists ?? [];

  const handleAddFriend = async () => {
    if (!userId) return;
    setActionLoading(true);
    await send(userId);
    await refresh();
    onFriendshipChange?.();
    setActionLoading(false);
  };

  const handleRemoveFriend = async () => {
    if (!userId) return;
    setActionLoading(true);
    await removeFriend(userId);
    await refresh();
    onFriendshipChange?.();
    setActionLoading(false);
  };

  const handleCancelRequest = async () => {
    if (!friendshipId) return;
    setActionLoading(true);
    await cancelRequest(friendshipId);
    await refresh();
    onFriendshipChange?.();
    setActionLoading(false);
  };

  const displayName = profile?.displayName || profile?.username || "Unknown";

  const socials = profile ? [
    { href: profile.spotifyUrl, icon: Music2, label: "Spotify", color: "text-[#1DB954]" },
    { href: profile.instagramUrl, icon: Instagram, label: "Instagram", color: "text-pink-400" },
    { href: profile.twitterUrl, icon: Twitter, label: "Twitter", color: "text-sky-400" },
    { href: profile.soundcloudUrl, icon: Link2, label: "SoundCloud", color: "text-orange-400" },
    { href: profile.youtubeUrl, icon: Youtube, label: "YouTube", color: "text-red-500" },
    { href: profile.websiteUrl, icon: Globe, label: "Website", color: "text-muted-foreground" },
  ].filter(s => !!s.href) : [];

  return (
    <div className="absolute inset-0 bg-[#121212] flex flex-col z-10">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-4 border-b border-white/10 flex-shrink-0">
        <button
          onClick={onClose}
          className="w-7 h-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-white/10 transition"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <h2 className="font-bold text-base truncate">
          {profile ? (profile.displayName || profile.username) : "Profile"}
        </h2>
        <button
          onClick={onClose}
          className="ml-auto w-7 h-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-white/10 transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto">
        {loading && (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        )}

        {error && (
          <div className="text-center px-6 py-10 text-sm text-muted-foreground">{error}</div>
        )}

        {profile && (
          <>
            {/* Banner gradient + avatar */}
            <div className="relative">
              <div className="h-24 bg-gradient-to-b from-primary/30 via-primary/10 to-transparent" />
              <div className="px-4 -mt-12 pb-4 flex items-end gap-4">
                <Avatar url={profile.avatarUrl} name={displayName} size={20} />
                <div className="flex-1 min-w-0 pb-1">
                  <p className="font-bold text-lg leading-tight truncate">{profile.displayName || profile.username}</p>
                  {profile.username && (
                    <p className="text-xs text-muted-foreground">@{profile.username}</p>
                  )}
                  {profile.location && (
                    <p className="flex items-center gap-1 text-xs text-muted-foreground mt-0.5">
                      <MapPin className="w-3 h-3" />
                      {profile.location}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Friend action buttons */}
            <div className="px-4 pb-4">
              {friendshipStatus === "none" && (
                <button
                  onClick={handleAddFriend}
                  disabled={actionLoading || sending}
                  className="flex items-center gap-2 px-4 py-2 bg-primary text-black text-sm font-bold rounded-full hover:scale-105 transition disabled:opacity-50"
                >
                  {(actionLoading || sending) ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                  Add Friend
                </button>
              )}
              {friendshipStatus === "friends" && (
                <button
                  onClick={handleRemoveFriend}
                  disabled={actionLoading}
                  className="flex items-center gap-2 px-4 py-2 border border-white/20 text-white/80 text-sm font-semibold rounded-full hover:border-red-400/60 hover:text-red-400 transition disabled:opacity-50"
                >
                  {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserMinus className="w-4 h-4" />}
                  Remove Friend
                </button>
              )}
              {friendshipStatus === "pending_sent" && (
                <button
                  onClick={handleCancelRequest}
                  disabled={actionLoading}
                  className="flex items-center gap-2 px-4 py-2 border border-white/20 text-white/80 text-sm font-semibold rounded-full hover:border-red-400/60 hover:text-red-400 transition disabled:opacity-50"
                >
                  {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
                  Request Sent · Cancel
                </button>
              )}
              {friendshipStatus === "pending_received" && (
                <p className="text-xs text-muted-foreground italic">This person sent you a friend request.</p>
              )}
            </div>

            <div className="px-4 space-y-5 pb-8">
              {/* Bio */}
              {profile.bio && (
                <p className="text-sm text-white/80 leading-relaxed">{profile.bio}</p>
              )}

              {/* Genres */}
              {(profile.musicGenres ?? []).length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-1.5">
                    <Music2 className="w-3.5 h-3.5" /> Favorite Genres
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {(profile.musicGenres ?? []).map(g => (
                      <span key={g} className="px-2.5 py-0.5 bg-white/10 text-xs font-medium rounded-full">
                        {g}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Favorite artists */}
              {profile.favoriteArtists && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5 flex items-center gap-1.5">
                    <Music2 className="w-3.5 h-3.5" /> Favorite Artists
                  </h3>
                  <p className="text-sm text-white/80">{profile.favoriteArtists}</p>
                </div>
              )}

              {/* Listening mood */}
              {profile.listeningMood && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5 flex items-center gap-1.5">
                    <Headphones className="w-3.5 h-3.5" /> Listening Vibe
                  </h3>
                  <span className="px-3 py-1 bg-primary/20 text-primary text-xs font-medium rounded-full border border-primary/30">
                    {profile.listeningMood}
                  </span>
                </div>
              )}

              {/* Social links */}
              {socials.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">Links</h3>
                  <div className="flex flex-wrap gap-2">
                    {socials.map(s => (
                      <SocialLink key={s.label} href={s.href!} icon={s.icon} label={s.label} color={s.color} />
                    ))}
                  </div>
                </div>
              )}

              {/* Public playlists */}
              {playlists.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-1.5">
                    <ListMusic className="w-3.5 h-3.5" /> Public Playlists
                  </h3>
                  <div className="space-y-2">
                    {playlists.map(pl => (
                      <div key={pl.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-white/5 transition">
                        <div className="w-10 h-10 rounded bg-white/10 flex-shrink-0 overflow-hidden">
                          {pl.coverUrl ? (
                            <img src={pl.coverUrl} alt={pl.name} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <ListMusic className="w-4 h-4 text-muted-foreground" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{pl.name}</p>
                          {pl.description && (
                            <p className="text-xs text-muted-foreground truncate">{pl.description}</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Empty state */}
              {!profile.bio && (profile.musicGenres ?? []).length === 0 && !profile.favoriteArtists && socials.length === 0 && playlists.length === 0 && (
                <p className="text-xs text-muted-foreground text-center py-4">
                  This user hasn't filled in their profile yet.
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
