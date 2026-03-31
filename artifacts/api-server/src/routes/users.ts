import { Router, type IRouter } from "express";
import { db, usersTable, friendshipsTable, playlistsTable, sessionsTable } from "@workspace/db";
import { eq, or, like, and, ne, gt } from "drizzle-orm";
import { sql } from "drizzle-orm";

const RESERVED_WORDS = new Set([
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

function validateUsername(username: string): string | null {
  if (!username) return null;
  if (username.length < 3) return "Must be at least 3 characters.";
  if (username.length > 30) return "Must be 30 characters or fewer.";
  if (!/^[a-zA-Z0-9._]+$/.test(username)) return "Only letters, numbers, periods, and underscores are allowed.";
  if (RESERVED_WORDS.has(username.toLowerCase())) return "That username is reserved.";
  return null;
}

const router: IRouter = Router();

router.post("/users/register", async (req, res) => {
  try {
    const { userId, displayName, username, avatarUrl } = req.body;
    if (!userId) { res.status(400).json({ error: "userId required" }); return; }

    const cleanUsername = (username || "").trim();

    // Check if the username is already taken by another user
    let safeUsername = cleanUsername;
    if (cleanUsername) {
      const existing = await db
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(and(eq(usersTable.username, cleanUsername), ne(usersTable.id, userId)))
        .limit(1);

      if (existing.length > 0) {
        // Username taken — keep whatever they currently have in DB
        const current = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
        safeUsername = current[0]?.username ?? "";
      }
    }

    const [user] = await db
      .insert(usersTable)
      .values({ id: userId, displayName: displayName || "", username: safeUsername, avatarUrl: avatarUrl || "", lastSeenAt: new Date() })
      .onConflictDoUpdate({
        target: usersTable.id,
        set: {
          displayName: displayName || "",
          username: safeUsername,
          avatarUrl: avatarUrl || "",
          lastSeenAt: new Date(),
        },
      })
      .returning();

    res.json(user);
  } catch (err: any) {
    // Unique constraint violation on username — return 409 with the current user row
    if (err?.code === "23505" && err?.constraint?.includes("username")) {
      try {
        const { userId } = req.body;
        const current = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
        if (current[0]) { res.status(409).json({ error: "username_taken", user: current[0] }); return; }
      } catch { /* fall through */ }
      res.status(409).json({ error: "username_taken" });
      return;
    }
    req.log.error({ err }, "Error registering user");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/users/heartbeat", async (req, res) => {
  try {
    const userId = req.headers["x-user-id"] as string;
    if (!userId) { res.status(400).json({ error: "x-user-id header required" }); return; }

    const { currentSong } = req.body as { currentSong?: object | null };
    const update: Record<string, unknown> = { lastSeenAt: new Date() };
    if (currentSong !== undefined) {
      update.currentSongData = currentSong ? JSON.stringify(currentSong) : null;
    }

    await db.update(usersTable).set(update as any).where(eq(usersTable.id, userId));
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/users/check-username", async (req, res) => {
  try {
    const username = ((req.query.username as string) || "").trim().toLowerCase();
    const excludeUserId = req.headers["x-user-id"] as string | undefined;

    if (!username) {
      res.json({ available: false, reason: "empty" });
      return;
    }

    const formatErr = validateUsername(username);
    if (formatErr) {
      res.json({ available: false, reason: "invalid_format", message: formatErr });
      return;
    }

    const whereClause = excludeUserId
      ? and(eq(usersTable.username, username), ne(usersTable.id, excludeUserId))
      : eq(usersTable.username, username);

    const existing = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(whereClause)
      .limit(1);

    res.json({ available: existing.length === 0 });
  } catch (err) {
    req.log.error({ err }, "Error checking username");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/users/search", async (req, res) => {
  try {
    const q = (req.query.q as string || "").trim();
    const myId = req.headers["x-user-id"] as string;
    if (!q) { res.json([]); return; }

    const users = await db
      .select()
      .from(usersTable)
      .where(
        and(
          or(
            like(usersTable.username, `%${q}%`),
            like(usersTable.displayName, `%${q}%`),
          ),
          myId ? ne(usersTable.id, myId) : sql`true`,
        )
      )
      .limit(10);

    if (!myId || users.length === 0) { res.json(users); return; }

    // Enrich each result with friendship status
    const friendships = await db.select().from(friendshipsTable).where(
      and(
        or(
          and(eq(friendshipsTable.requesterId, myId), sql`${friendshipsTable.receiverId} IN (${sql.join(users.map(u => sql`${u.id}`), sql`, `)})`),
          and(eq(friendshipsTable.receiverId, myId), sql`${friendshipsTable.requesterId} IN (${sql.join(users.map(u => sql`${u.id}`), sql`, `)})`),
        )
      )
    );

    const friendshipMap = new Map(
      friendships.map(f => [
        f.requesterId === myId ? f.receiverId : f.requesterId,
        f,
      ])
    );

    const enriched = users.map(u => {
      const f = friendshipMap.get(u.id);
      let friendshipStatus: "none" | "friends" | "pending_sent" | "pending_received" = "none";
      let friendshipId: number | null = null;
      if (f) {
        friendshipId = f.id;
        if (f.status === "accepted") friendshipStatus = "friends";
        else if (f.requesterId === myId) friendshipStatus = "pending_sent";
        else friendshipStatus = "pending_received";
      }
      return { ...u, friendshipStatus, friendshipId };
    });

    res.json(enriched);
  } catch (err) {
    req.log.error({ err }, "Error searching users");
    res.status(500).json({ error: "Internal server error" });
  }
});

// Helper — parse and trim the change log for a given window
function parseChangeLog(raw: string | null | undefined, windowMs: number): number[] {
  const cutoff = Date.now() - windowMs;
  try {
    const arr = JSON.parse(raw || "[]");
    if (!Array.isArray(arr)) return [];
    return arr.filter((t: unknown) => typeof t === "number" && t > cutoff);
  } catch {
    return [];
  }
}

const USERNAME_CHANGE_LIMIT = 2;
const USERNAME_CHANGE_WINDOW_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

// GET /api/users/me/username-quota — how many changes remain in the 14-day window
router.get("/users/me/username-quota", async (req, res) => {
  try {
    const userId = req.headers["x-user-id"] as string;
    if (!userId) { res.status(400).json({ error: "x-user-id header required" }); return; }

    const [user] = await db.select({ usernameChangeLog: usersTable.usernameChangeLog })
      .from(usersTable).where(eq(usersTable.id, userId)).limit(1);

    const recentChanges = parseChangeLog(user?.usernameChangeLog, USERNAME_CHANGE_WINDOW_MS);
    const used = recentChanges.length;
    const remaining = Math.max(0, USERNAME_CHANGE_LIMIT - used);

    // Earliest timestamp that will fall out of the window next
    const oldestInWindow = recentChanges.length > 0 ? Math.min(...recentChanges) : null;
    const resetsAt = oldestInWindow ? new Date(oldestInWindow + USERNAME_CHANGE_WINDOW_MS).toISOString() : null;

    res.json({ used, remaining, limit: USERNAME_CHANGE_LIMIT, windowDays: 14, resetsAt });
  } catch (err) {
    req.log.error({ err }, "Error fetching username quota");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/users/profile-sync — syncs rich profile data to our DB (Bearer token auth)
router.post("/users/profile-sync", async (req, res) => {
  try {
    // Support Bearer token auth (new) and x-user-id fallback (legacy)
    let userId: string | null = null;
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7);
      const now = new Date();
      const [session] = await db.select({ userId: sessionsTable.userId }).from(sessionsTable)
        .where(and(eq(sessionsTable.id, token), gt(sessionsTable.expiresAt, now))).limit(1);
      userId = session?.userId ?? null;
    } else {
      userId = req.headers["x-user-id"] as string ?? null;
    }
    if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

    const {
      displayName, username, avatarUrl,
      bio, location, musicGenres, favoriteArtists, listeningMood,
      spotifyUrl, instagramUrl, twitterUrl, soundcloudUrl, youtubeUrl, websiteUrl,
      birthdate, isSetupComplete,
    } = req.body;

    // Fetch the current row to detect a username change
    const [existing] = await db.select({ username: usersTable.username, usernameChangeLog: usersTable.usernameChangeLog })
      .from(usersTable).where(eq(usersTable.id, userId)).limit(1);

    const incomingUsername = (username || "").trim().toLowerCase();
    const currentUsername = (existing?.username || "").trim().toLowerCase();
    const isUsernameChange = incomingUsername && incomingUsername !== currentUsername;

    let updatedChangeLog: string | undefined;

    if (isUsernameChange) {
      // Validate format first
      const formatErr = validateUsername(incomingUsername);
      if (formatErr) {
        res.status(400).json({ error: formatErr, reason: "invalid_format" });
        return;
      }

      // Enforce rate limit
      const recentChanges = parseChangeLog(existing?.usernameChangeLog, USERNAME_CHANGE_WINDOW_MS);
      if (recentChanges.length >= USERNAME_CHANGE_LIMIT) {
        const oldestInWindow = Math.min(...recentChanges);
        const resetsAt = new Date(oldestInWindow + USERNAME_CHANGE_WINDOW_MS).toISOString();
        res.status(429).json({
          error: `You can only change your username ${USERNAME_CHANGE_LIMIT} times within 14 days.`,
          reason: "username_rate_limit",
          resetsAt,
        });
        return;
      }

      recentChanges.push(Date.now());
      updatedChangeLog = JSON.stringify(recentChanges);
    }

    await db.update(usersTable).set({
      displayName: displayName || "",
      username: username || "",
      avatarUrl: avatarUrl || "",
      bio: bio || null,
      location: location || null,
      musicGenres: musicGenres ? JSON.stringify(musicGenres) : null,
      favoriteArtists: favoriteArtists || null,
      listeningMood: listeningMood || null,
      spotifyUrl: spotifyUrl || null,
      instagramUrl: instagramUrl || null,
      twitterUrl: twitterUrl || null,
      soundcloudUrl: soundcloudUrl || null,
      youtubeUrl: youtubeUrl || null,
      websiteUrl: websiteUrl || null,
      birthdate: birthdate || null,
      ...(updatedChangeLog !== undefined ? { usernameChangeLog: updatedChangeLog } : {}),
      ...(isSetupComplete !== undefined ? { isSetupComplete: Boolean(isSetupComplete) } : {}),
    }).where(eq(usersTable.id, userId));

    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Error syncing profile");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/users/by-username/:username/profile — public profile looked up by username
router.get("/users/by-username/:username/profile", async (req, res) => {
  try {
    const targetUsername = decodeURIComponent(req.params.username).toLowerCase();
    const myId = req.headers["x-user-id"] as string | undefined;

    const [user] = await db.select().from(usersTable).where(eq(usersTable.username, targetUsername)).limit(1);
    if (!user) { res.status(404).json({ error: "User not found" }); return; }

    let friendshipStatus: "none" | "friends" | "pending_sent" | "pending_received" = "none";
    let friendshipId: number | null = null;
    if (myId && myId !== user.id) {
      const [row] = await db.select().from(friendshipsTable).where(
        or(
          and(eq(friendshipsTable.requesterId, myId), eq(friendshipsTable.receiverId, user.id)),
          and(eq(friendshipsTable.requesterId, user.id), eq(friendshipsTable.receiverId, myId)),
        )
      ).limit(1);
      if (row) {
        friendshipId = row.id;
        if (row.status === "accepted") friendshipStatus = "friends";
        else if (row.requesterId === myId) friendshipStatus = "pending_sent";
        else friendshipStatus = "pending_received";
      }
    }

    const playlists = await db.select({
      id: playlistsTable.id,
      name: playlistsTable.name,
      coverUrl: playlistsTable.coverUrl,
      description: playlistsTable.description,
    }).from(playlistsTable).where(
      and(eq(playlistsTable.userId, user.id), eq(playlistsTable.isPublic, true))
    ).limit(20);

    const currentSong = user.currentSongData ? (() => { try { return JSON.parse(user.currentSongData!); } catch { return null; } })() : null;

    const profile = {
      id: user.id,
      displayName: user.displayName,
      username: user.username,
      avatarUrl: user.avatarUrl,
      bio: user.bio,
      location: user.location,
      musicGenres: user.musicGenres ? (() => { try { return JSON.parse(user.musicGenres!); } catch { return []; } })() : [],
      favoriteArtists: user.favoriteArtists,
      listeningMood: user.listeningMood,
      spotifyUrl: user.spotifyUrl,
      instagramUrl: user.instagramUrl,
      twitterUrl: user.twitterUrl,
      soundcloudUrl: user.soundcloudUrl,
      youtubeUrl: user.youtubeUrl,
      websiteUrl: user.websiteUrl,
      birthdate: user.birthdate,
      createdAt: user.createdAt,
      currentSong,
    };

    res.json({ profile, friendshipStatus, friendshipId, playlists });
  } catch (err) {
    req.log.error({ err }, "Error fetching user profile by username");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/users/:id/profile — public profile + friendship status + public playlists
router.get("/users/:id/profile", async (req, res) => {
  try {
    const targetId = req.params.id;
    const myId = req.headers["x-user-id"] as string | undefined;

    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, targetId)).limit(1);
    if (!user) { res.status(404).json({ error: "User not found" }); return; }

    // Determine friendship status
    let friendshipStatus: "none" | "friends" | "pending_sent" | "pending_received" = "none";
    let friendshipId: number | null = null;
    if (myId && myId !== targetId) {
      const [row] = await db.select().from(friendshipsTable).where(
        or(
          and(eq(friendshipsTable.requesterId, myId), eq(friendshipsTable.receiverId, targetId)),
          and(eq(friendshipsTable.requesterId, targetId), eq(friendshipsTable.receiverId, myId)),
        )
      ).limit(1);

      if (row) {
        friendshipId = row.id;
        if (row.status === "accepted") {
          friendshipStatus = "friends";
        } else if (row.requesterId === myId) {
          friendshipStatus = "pending_sent";
        } else {
          friendshipStatus = "pending_received";
        }
      }
    }

    // Fetch their public playlists
    const playlists = await db.select({
      id: playlistsTable.id,
      name: playlistsTable.name,
      coverUrl: playlistsTable.coverUrl,
      description: playlistsTable.description,
    }).from(playlistsTable).where(
      and(eq(playlistsTable.userId, targetId), eq(playlistsTable.isPublic, true))
    ).limit(20);

    const currentSong = user.currentSongData ? (() => { try { return JSON.parse(user.currentSongData!); } catch { return null; } })() : null;

    const profile = {
      id: user.id,
      displayName: user.displayName,
      username: user.username,
      avatarUrl: user.avatarUrl,
      bio: user.bio,
      location: user.location,
      musicGenres: user.musicGenres ? (() => { try { return JSON.parse(user.musicGenres!); } catch { return []; } })() : [],
      favoriteArtists: user.favoriteArtists,
      listeningMood: user.listeningMood,
      spotifyUrl: user.spotifyUrl,
      instagramUrl: user.instagramUrl,
      twitterUrl: user.twitterUrl,
      soundcloudUrl: user.soundcloudUrl,
      youtubeUrl: user.youtubeUrl,
      websiteUrl: user.websiteUrl,
      birthdate: user.birthdate,
      createdAt: user.createdAt,
      currentSong,
    };

    res.json({ profile, friendshipStatus, friendshipId, playlists });
  } catch (err) {
    req.log.error({ err }, "Error fetching user profile");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
