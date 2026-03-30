import TopBar from "@/components/TopBar";
import { useAuthStore } from "@/store/useAuthStore";
import { useLocation } from "wouter";
import { Settings, Music2, MapPin, Globe, Instagram, Twitter, Youtube } from "lucide-react";

export default function Profile() {
  const { profile, user } = useAuthStore();
  const [, navigate] = useLocation();

  const displayName = profile?.displayName || user?.displayName || "Svify User";
  const username = profile?.username || "";
  const bio = profile?.bio || "";
  const location = profile?.location || "";
  const avatarUrl = profile?.avatarUrl || null;
  const genres = profile?.musicGenres || [];

  const socials = [
    { icon: Instagram, url: profile?.instagramUrl, label: "Instagram" },
    { icon: Twitter, url: profile?.twitterUrl, label: "Twitter" },
    { icon: Youtube, url: profile?.youtubeUrl, label: "YouTube" },
    { icon: Globe, url: profile?.websiteUrl, label: "Website" },
  ].filter(s => s.url);

  return (
    <>
      <div className="hidden md:block"><TopBar /></div>

      {/* Gradient banner */}
      <div className="relative w-full h-52 md:h-64 bg-gradient-to-b from-primary/40 via-primary/10 to-transparent flex-shrink-0">
        <div className="absolute inset-0 bg-gradient-to-b from-indigo-800/30 to-transparent" />
      </div>

      <div className="px-4 md:px-8 -mt-20 md:-mt-24 pb-12 relative z-10">
        {/* Avatar + name row */}
        <div className="flex flex-col md:flex-row items-center md:items-end gap-4 md:gap-6 mb-6">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={displayName}
              className="w-28 h-28 md:w-36 md:h-36 rounded-full object-cover shadow-2xl border-4 border-background flex-shrink-0"
            />
          ) : (
            <div className="w-28 h-28 md:w-36 md:h-36 rounded-full bg-primary flex items-center justify-center shadow-2xl border-4 border-background flex-shrink-0">
              <span className="text-5xl md:text-6xl font-bold text-black">
                {displayName.charAt(0).toUpperCase()}
              </span>
            </div>
          )}

          <div className="text-center md:text-left flex-1 min-w-0">
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-1">Profile</p>
            <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight mb-1 truncate">{displayName}</h1>
            {username && (
              <p className="text-sm text-muted-foreground">@{username}</p>
            )}
            {location && (
              <p className="flex items-center gap-1 text-sm text-muted-foreground mt-1 justify-center md:justify-start">
                <MapPin className="w-3.5 h-3.5" />
                {location}
              </p>
            )}
          </div>

          {/* Edit button */}
          <button
            onClick={() => navigate("/profile-setup")}
            className="flex items-center gap-2 px-5 py-2 rounded-full border border-white/30 text-sm font-semibold hover:border-white hover:text-white text-white/80 transition flex-shrink-0"
          >
            <Settings className="w-4 h-4" />
            Edit profile
          </button>
        </div>

        {/* Bio */}
        {bio && (
          <p className="text-sm text-white/80 mb-6 max-w-xl leading-relaxed">{bio}</p>
        )}

        {/* Music genres */}
        {genres.length > 0 && (
          <div className="mb-6">
            <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2">
              <Music2 className="w-4 h-4" /> Favorite Genres
            </h2>
            <div className="flex flex-wrap gap-2">
              {genres.map(genre => (
                <span
                  key={genre}
                  className="px-3 py-1 bg-white/10 text-sm font-medium rounded-full text-foreground"
                >
                  {genre}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Social links */}
        {socials.length > 0 && (
          <div className="mb-6">
            <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-3">Links</h2>
            <div className="flex flex-wrap gap-3">
              {socials.map(({ icon: Icon, url, label }) => (
                <a
                  key={label}
                  href={url!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 transition text-sm font-medium"
                >
                  <Icon className="w-4 h-4" />
                  {label}
                </a>
              ))}
            </div>
          </div>
        )}

        {/* Empty state */}
        {!bio && genres.length === 0 && socials.length === 0 && (
          <div className="mt-4 p-6 rounded-xl border border-dashed border-white/10 text-center">
            <p className="text-muted-foreground text-sm mb-3">Your profile is looking a bit empty.</p>
            <button
              onClick={() => navigate("/profile-setup")}
              className="px-5 py-2 bg-white text-black text-sm font-bold rounded-full hover:bg-gray-200 transition"
            >
              Complete your profile
            </button>
          </div>
        )}
      </div>
    </>
  );
}
