import { Router, type IRouter } from "express";
import bcrypt from "bcryptjs";
import { v4 as uuidv4 } from "uuid";
import { db, usersTable, sessionsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "../middleware/requireAuth";
import { sendAutomatedEmail } from "../lib/mailService";

const router: IRouter = Router();

const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const RESET_TOKEN_DURATION_MS = 60 * 60 * 1000; // 1 hour

function getIp(req: any): string {
  return (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.ip || "";
}

// POST /api/auth/register
router.post("/auth/register", async (req, res) => {
  try {
    const { email, password, displayName } = req.body as {
      email?: string; password?: string; displayName?: string;
    };

    if (!email || !password || !displayName) {
      res.status(400).json({ error: "email, password, and displayName are required" });
      return;
    }

    const emailLower = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLower)) {
      res.status(400).json({ error: "Invalid email address" });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: "Password must be at least 8 characters" });
      return;
    }
    if (!/[A-Z]/.test(password)) {
      res.status(400).json({ error: "Password must contain at least one uppercase letter" });
      return;
    }
    if (!/[0-9]/.test(password)) {
      res.status(400).json({ error: "Password must contain at least one number" });
      return;
    }

    // Check email taken
    const [existing] = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.email, emailLower))
      .limit(1);

    if (existing) {
      res.status(400).json({ error: "An account with this email already exists" });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const userId = uuidv4();

    await db.insert(usersTable).values({
      id: userId,
      email: emailLower,
      passwordHash,
      displayName: displayName.trim(),
      username: "",
      avatarUrl: "",
      role: "user",
      isPremium: false,
      status: "active",
      isSetupComplete: false,
      usernameChangeLog: "[]",
    });

    // Create session
    const token = uuidv4();
    const ip = getIp(req);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + SESSION_DURATION_MS);

    await db.insert(sessionsTable).values({
      id: token,
      userId,
      ipAddress: ip,
      userAgent: req.headers["user-agent"] || "",
      createdAt: now,
      expiresAt,
    });

    // Update lastIp
    await db.update(usersTable).set({ lastIp: ip }).where(eq(usersTable.id, userId));

    // Fire welcome email (non-blocking)
    sendAutomatedEmail("welcome", emailLower, {
      displayName: displayName.trim(),
      email: emailLower,
    });

    res.json({
      token,
      user: {
        id: userId,
        email: emailLower,
        displayName: displayName.trim(),
        username: "",
        avatarUrl: "",
        isPremium: false,
        status: "active",
        role: "user",
        isSetupComplete: false,
      },
    });
  } catch (err) {
    req.log.error({ err }, "Register error");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/auth/login
router.post("/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body as { email?: string; password?: string };

    if (!email || !password) {
      res.status(400).json({ error: "email and password are required" });
      return;
    }

    const emailLower = email.trim().toLowerCase();

    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.email, emailLower))
      .limit(1);

    if (!user || !user.passwordHash) {
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: "Invalid email or password" });
      return;
    }

    if (user.status === "suspended") {
      const until = user.suspendedUntil ? ` until ${user.suspendedUntil.toLocaleDateString()}` : "";
      res.status(403).json({
        error: `Your account has been suspended${until}.${user.suspensionReason ? " Reason: " + user.suspensionReason : ""}`,
        reason: "suspended",
      });
      return;
    }

    // Create session
    const token = uuidv4();
    const ip = getIp(req);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + SESSION_DURATION_MS);

    await db.insert(sessionsTable).values({
      id: token,
      userId: user.id,
      ipAddress: ip,
      userAgent: req.headers["user-agent"] || "",
      createdAt: now,
      expiresAt,
    });

    await db.update(usersTable)
      .set({ lastIp: ip, lastSeenAt: now })
      .where(eq(usersTable.id, user.id));

    const musicGenres = (() => { try { return JSON.parse(user.musicGenres || "[]"); } catch { return []; } })();

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        username: user.username,
        avatarUrl: user.avatarUrl,
        isPremium: user.isPremium,
        status: user.status,
        role: user.role,
        isSetupComplete: user.isSetupComplete,
        bio: user.bio,
        location: user.location,
        musicGenres,
        favoriteArtists: user.favoriteArtists,
        listeningMood: user.listeningMood,
        spotifyUrl: user.spotifyUrl,
        instagramUrl: user.instagramUrl,
        twitterUrl: user.twitterUrl,
        soundcloudUrl: user.soundcloudUrl,
        youtubeUrl: user.youtubeUrl,
        websiteUrl: user.websiteUrl,
        birthdate: user.birthdate,
      },
    });
  } catch (err) {
    req.log.error({ err }, "Login error");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/auth/logout
router.post("/auth/logout", requireAuth, async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
    if (token) {
      await db.delete(sessionsTable).where(eq(sessionsTable.id, token));
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/auth/me
router.get("/auth/me", requireAuth, async (req, res) => {
  try {
    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, req.userId!))
      .limit(1);

    if (!user) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    const musicGenres = (() => { try { return JSON.parse(user.musicGenres || "[]"); } catch { return []; } })();

    res.json({
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      username: user.username,
      avatarUrl: user.avatarUrl,
      isPremium: user.isPremium,
      status: user.status,
      role: user.role,
      isSetupComplete: user.isSetupComplete,
      bio: user.bio,
      location: user.location,
      musicGenres,
      favoriteArtists: user.favoriteArtists,
      listeningMood: user.listeningMood,
      spotifyUrl: user.spotifyUrl,
      instagramUrl: user.instagramUrl,
      twitterUrl: user.twitterUrl,
      soundcloudUrl: user.soundcloudUrl,
      youtubeUrl: user.youtubeUrl,
      websiteUrl: user.websiteUrl,
      birthdate: user.birthdate,
      warnCount: user.warnCount,
    });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/auth/forgot-password
router.post("/auth/forgot-password", async (req, res) => {
  try {
    const { email } = req.body as { email?: string };
    if (!email) {
      res.status(400).json({ error: "Email is required" });
      return;
    }

    const emailLower = email.trim().toLowerCase();
    const [user] = await db
      .select({ id: usersTable.id, displayName: usersTable.displayName })
      .from(usersTable)
      .where(eq(usersTable.email, emailLower))
      .limit(1);

    // Always respond OK to prevent email enumeration
    if (!user) {
      res.json({ ok: true });
      return;
    }

    const resetToken = uuidv4();
    const resetTokenExpiresAt = new Date(Date.now() + RESET_TOKEN_DURATION_MS);

    await db.update(usersTable)
      .set({ resetToken, resetTokenExpiresAt })
      .where(eq(usersTable.id, user.id));

    req.log.info({ resetToken, userId: user.id }, "Password reset token generated");

    // Fire password reset email (non-blocking)
    const domain = process.env.REPLIT_DEV_DOMAIN || process.env.REPLIT_DOMAINS?.split(",")[0]?.trim() || "localhost";
    sendAutomatedEmail("password_reset", emailLower, {
      displayName: user.displayName || "",
      email: emailLower,
      resetToken,
      resetLink: `https://${domain}/reset-password?token=${resetToken}`,
    });

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/auth/reset-password
router.post("/auth/reset-password", async (req, res) => {
  try {
    const { token, password } = req.body as { token?: string; password?: string };

    if (!token || !password) {
      res.status(400).json({ error: "token and password are required" });
      return;
    }

    if (password.length < 8 || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
      res.status(400).json({ error: "Password does not meet requirements" });
      return;
    }

    const now = new Date();
    const [user] = await db
      .select({ id: usersTable.id, resetTokenExpiresAt: usersTable.resetTokenExpiresAt })
      .from(usersTable)
      .where(eq(usersTable.resetToken, token))
      .limit(1);

    if (!user || !user.resetTokenExpiresAt || user.resetTokenExpiresAt < now) {
      res.status(400).json({ error: "Reset link is invalid or has expired" });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);

    await db.update(usersTable)
      .set({ passwordHash, resetToken: null, resetTokenExpiresAt: null })
      .where(eq(usersTable.id, user.id));

    // Invalidate all existing sessions
    await db.delete(sessionsTable).where(eq(sessionsTable.userId, user.id));

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/auth/change-email (authenticated)
router.post("/auth/change-email", requireAuth, async (req, res): Promise<void> => {
  try {
    const { newEmail, currentPassword } = req.body as { newEmail?: string; currentPassword?: string };

    if (!newEmail || !currentPassword) {
      res.status(400).json({ error: "newEmail and currentPassword are required" });
      return;
    }

    const normalizedEmail = newEmail.toLowerCase().trim();
    const emailRe = /^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/;
    if (!emailRe.test(normalizedEmail)) {
      res.status(400).json({ error: "Invalid email address format" });
      return;
    }

    const [user] = await db
      .select({ passwordHash: usersTable.passwordHash, email: usersTable.email })
      .from(usersTable)
      .where(eq(usersTable.id, req.userId!))
      .limit(1);

    if (!user || !await bcrypt.compare(currentPassword, user.passwordHash)) {
      res.status(401).json({ error: "Current password is incorrect" });
      return;
    }

    if (user.email.toLowerCase() === normalizedEmail) {
      res.status(400).json({ error: "That is already your current email address" });
      return;
    }

    // Check uniqueness
    const [existing] = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.email, normalizedEmail))
      .limit(1);

    if (existing) {
      res.status(409).json({ error: "That email address is already in use" });
      return;
    }

    await db.update(usersTable).set({ email: normalizedEmail }).where(eq(usersTable.id, req.userId!));
    res.json({ ok: true, email: normalizedEmail });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/auth/change-password (authenticated)
router.post("/auth/change-password", requireAuth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body as {
      currentPassword?: string; newPassword?: string;
    };

    if (!currentPassword || !newPassword) {
      res.status(400).json({ error: "currentPassword and newPassword are required" });
      return;
    }

    if (newPassword.length < 8 || !/[A-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      res.status(400).json({ error: "New password does not meet requirements" });
      return;
    }

    const [user] = await db
      .select({ passwordHash: usersTable.passwordHash })
      .from(usersTable)
      .where(eq(usersTable.id, req.userId!))
      .limit(1);

    if (!user || !await bcrypt.compare(currentPassword, user.passwordHash)) {
      res.status(401).json({ error: "Current password is incorrect" });
      return;
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await db.update(usersTable).set({ passwordHash }).where(eq(usersTable.id, req.userId!));

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
