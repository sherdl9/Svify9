export const RESERVED_WORDS = new Set([
  "admin", "administrator", "root", "api", "www", "svify", "support", "help",
  "me", "about", "settings", "explore", "search", "login", "logout", "signup",
  "register", "profile", "user", "users", "undefined", "null", "none", "test",
  "official", "staff", "moderator", "mod", "system", "server", "bot", "app",
  "home", "feed", "library", "queue", "playlist", "playlists", "album", "albums",
  "artist", "artists", "song", "songs", "contact", "privacy", "terms", "legal",
  "security", "account", "accounts", "dashboard", "static", "assets", "public",
  "notifications", "notification", "inbox", "messages", "message", "jam", "jams",
  "following", "followers", "likes", "liked", "trending", "discover", "new",
]);

export function validateUsername(username: string): string | null {
  if (!username) return null;
  if (username.length < 3) return "Must be at least 3 characters.";
  if (username.length > 30) return "Must be 30 characters or fewer.";
  if (!/^[a-zA-Z0-9._]+$/.test(username)) return "Only letters, numbers, periods (.) and underscores (_) are allowed.";
  if (RESERVED_WORDS.has(username.toLowerCase())) return "That username is reserved.";
  return null;
}
