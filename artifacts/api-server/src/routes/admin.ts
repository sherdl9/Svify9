import { Router, type IRouter } from "express";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { db, usersTable, sessionsTable, appSettingsTable, adminLogTable, adminAccountsTable, recentlyPlayedTable, playlistsTable, friendshipsTable } from "@workspace/db";
import { eq, desc, like, or, count, sql, and, inArray } from "drizzle-orm";
import { requireAdmin } from "../middleware/requireAdmin";
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from "fs";
import { resolve, relative, join, extname } from "path";
import { execSync } from "child_process";
import { openai } from "@workspace/integrations-openai-ai-server";

const router: IRouter = Router();

const SQL_PATH = resolve(process.cwd(), "../../svify.sql");
const DB_PATH = process.env.SQLITE_PATH || resolve(process.cwd(), "../../svify.db");

async function writeAdminLog(action: string, targetUserId: string | null, details: object, ip: string, adminId?: string) {
  await db.insert(adminLogTable).values({
    adminId: adminId ?? null,
    action,
    targetUserId: targetUserId ?? undefined,
    details: JSON.stringify(details),
    ipAddress: ip,
    createdAt: new Date(),
  });
}

function getAdminId(req: any): string | undefined {
  return req.adminUser?.id;
}

function getIp(req: any): string {
  return (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.ip || "";
}

// ── Users ──────────────────────────────────────────────────────────────────

// POST /api/admin/users — create a new user
router.post("/admin/users", requireAdmin, async (req, res) => {
  try {
    const { displayName, username, email, password, role = "user", isPremium = false, avatarUrl } = req.body;
    if (!email || !password) { res.status(400).json({ error: "email and password are required" }); return; }

    const existing = await db.select({ id: usersTable.id }).from(usersTable)
      .where(or(eq(usersTable.email, email.toLowerCase().trim()),
               username ? eq(usersTable.username, username.toLowerCase().trim()) : eq(usersTable.id, "")))
      .limit(1);
    if (existing.length > 0) { res.status(409).json({ error: "Email or username already taken" }); return; }

    const { v4: uuidv4 } = await import("uuid");
    const passwordHash = await bcrypt.hash(password, 12);
    const id = uuidv4();
    const safeUsername = (username?.toLowerCase().trim() || email.split("@")[0].toLowerCase()).replace(/[^a-z0-9_.-]/g, "");

    await db.insert(usersTable).values({
      id,
      displayName: displayName || safeUsername,
      username: safeUsername,
      email: email.toLowerCase().trim(),
      passwordHash,
      role: ["user", "admin"].includes(role) ? role : "user",
      isPremium: Boolean(isPremium),
      avatarUrl: avatarUrl || "",
      status: "active",
      createdAt: new Date(),
    });

    await writeAdminLog("create_user", id, { email, displayName, role }, getIp(req), getAdminId(req));
    const [newUser] = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
    const { passwordHash: ph, resetToken, ...safeUser } = newUser;
    res.status(201).json(safeUser);
  } catch (err) {
    req.log.error({ err }, "Admin create user error");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/admin/users
router.get("/admin/users", requireAdmin, async (req, res) => {
  try {
    const search = (req.query.search as string) || "";
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const offset = (page - 1) * limit;

    let query = db.select({
      id: usersTable.id,
      email: usersTable.email,
      displayName: usersTable.displayName,
      username: usersTable.username,
      avatarUrl: usersTable.avatarUrl,
      role: usersTable.role,
      isPremium: usersTable.isPremium,
      status: usersTable.status,
      suspendedUntil: usersTable.suspendedUntil,
      suspensionReason: usersTable.suspensionReason,
      warnCount: usersTable.warnCount,
      lastIp: usersTable.lastIp,
      isSetupComplete: usersTable.isSetupComplete,
      emailVerified: usersTable.emailVerified,
      lastSeenAt: usersTable.lastSeenAt,
      createdAt: usersTable.createdAt,
    }).from(usersTable);

    if (search) {
      query = query.where(or(
        like(usersTable.email, `%${search}%`),
        like(usersTable.displayName, `%${search}%`),
        like(usersTable.username, `%${search}%`),
      )) as typeof query;
    }

    const users = await query.limit(limit).offset(offset).orderBy(desc(usersTable.createdAt));
    const [{ total }] = await db.select({ total: count() }).from(usersTable);

    res.json({ users, total, page, limit, pages: Math.ceil(total / limit) });
  } catch (err) {
    req.log.error({ err }, "Admin list users error");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/admin/users/:id
router.get("/admin/users/:id", requireAdmin, async (req, res) => {
  try {
    const userId = req.params.id as string;
    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
    if (!user) { res.status(404).json({ error: "User not found" }); return; }

    // Active sessions
    const sessions = await db
      .select({ id: sessionsTable.id, ipAddress: sessionsTable.ipAddress, userAgent: sessionsTable.userAgent, createdAt: sessionsTable.createdAt, expiresAt: sessionsTable.expiresAt })
      .from(sessionsTable)
      .where(eq(sessionsTable.userId, user.id))
      .orderBy(desc(sessionsTable.createdAt))
      .limit(20);

    const { passwordHash, resetToken, ...safeUser } = user;
    res.json({ ...safeUser, sessions });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/admin/users/:id/activity
router.get("/admin/users/:id/activity", requireAdmin, async (req, res) => {
  try {
    const userId = req.params.id as string;
    const [user] = await db.select({ id: usersTable.id, warnCount: usersTable.warnCount, createdAt: usersTable.createdAt, lastSeenAt: usersTable.lastSeenAt })
      .from(usersTable).where(eq(usersTable.id, userId)).limit(1);
    if (!user) { res.status(404).json({ error: "User not found" }); return; }

    const [playCountRow] = await db.select({ total: count() }).from(recentlyPlayedTable).where(eq(recentlyPlayedTable.userId, userId));
    const [playlistCountRow] = await db.select({ total: count() }).from(playlistsTable).where(eq(playlistsTable.userId, userId));
    const [friendCountRow] = await db.select({ total: count() }).from(friendshipsTable)
      .where(sql`(${friendshipsTable.requesterId} = ${userId} OR ${friendshipsTable.receiverId} = ${userId}) AND ${friendshipsTable.status} = 'accepted'`);

    const recentlyPlayed = await db.select().from(recentlyPlayedTable)
      .where(eq(recentlyPlayedTable.userId, userId))
      .orderBy(desc(recentlyPlayedTable.playedAt))
      .limit(20);

    const adminLog = await db
      .select({
        id: adminLogTable.id,
        adminId: adminLogTable.adminId,
        action: adminLogTable.action,
        targetUserId: adminLogTable.targetUserId,
        details: adminLogTable.details,
        ipAddress: adminLogTable.ipAddress,
        createdAt: adminLogTable.createdAt,
        adminUsername: adminAccountsTable.username,
      })
      .from(adminLogTable)
      .leftJoin(adminAccountsTable, eq(adminLogTable.adminId, adminAccountsTable.id))
      .where(eq(adminLogTable.targetUserId, userId))
      .orderBy(desc(adminLogTable.createdAt))
      .limit(30);

    const playlists = await db.select({
      id: playlistsTable.id,
      name: playlistsTable.name,
      coverUrl: playlistsTable.coverUrl,
      description: playlistsTable.description,
      isPublic: playlistsTable.isPublic,
      createdAt: playlistsTable.createdAt,
    }).from(playlistsTable)
      .where(eq(playlistsTable.userId, userId))
      .orderBy(desc(playlistsTable.createdAt))
      .limit(50);

    res.json({
      stats: {
        playCount: playCountRow.total,
        playlistCount: playlistCountRow.total,
        friendCount: friendCountRow.total,
        warnCount: user.warnCount,
        memberSince: user.createdAt,
        lastSeen: user.lastSeenAt,
      },
      recentlyPlayed,
      playlists,
      adminLog,
    });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/admin/users/:id/activity/chart?range=hours|days|months|years
router.get("/admin/users/:id/activity/chart", requireAdmin, async (req, res) => {
  try {
    const userId = req.params.id as string;
    const range = (req.query.range as string) || "days";

    // All grouping uses SQLite's unixepoch (Drizzle stores timestamps as seconds)
    const fmtMap: Record<string, string> = {
      hours:  "%Y-%m-%d %H",
      days:   "%Y-%m-%d",
      months: "%Y-%m",
      years:  "%Y",
    };
    const fmt = fmtMap[range] ?? "%Y-%m-%d";

    // How far back to look
    const nowSec = Math.floor(Date.now() / 1000);
    const cutoffMap: Record<string, number> = {
      hours:  nowSec - 24 * 3600,
      days:   nowSec - 30 * 86400,
      months: nowSec - 365 * 86400,
      years:  0,
    };
    const cutoff = cutoffMap[range] ?? cutoffMap.days;

    const rows = await db.all<{ bucket: string; plays: number }>(
      sql`SELECT strftime(${fmt}, datetime(played_at, 'unixepoch')) AS bucket,
               COUNT(*) AS plays
          FROM recently_played
          WHERE user_id = ${userId}
            AND played_at >= ${cutoff}
          GROUP BY bucket
          ORDER BY bucket ASC`
    );

    // Fill in zero-buckets so chart is continuous
    const filled: { label: string; plays: number }[] = [];
    if (rows.length) {
      const labels = generateLabels(range, cutoff, nowSec, fmt);
      const map = new Map(rows.map(r => [r.bucket, r.plays]));
      for (const lbl of labels) filled.push({ label: lbl, plays: map.get(lbl) ?? 0 });
    }

    res.json({ range, data: filled.length ? filled : rows.map(r => ({ label: r.bucket, plays: r.plays })) });
  } catch (err) {
    console.error("Chart endpoint error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

function generateLabels(range: string, cutoffSec: number, nowSec: number, fmt: string): string[] {
  const labels: string[] = [];
  if (range === "hours") {
    for (let i = 0; i < 24; i++) {
      const d = new Date((nowSec - (23 - i) * 3600) * 1000);
      labels.push(`${d.getUTCFullYear()}-${p(d.getUTCMonth()+1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}`);
    }
  } else if (range === "days") {
    for (let i = 0; i < 30; i++) {
      const d = new Date((nowSec - (29 - i) * 86400) * 1000);
      labels.push(`${d.getUTCFullYear()}-${p(d.getUTCMonth()+1)}-${p(d.getUTCDate())}`);
    }
  } else if (range === "months") {
    for (let i = 0; i < 12; i++) {
      const d = new Date((nowSec - (11 - i) * 30 * 86400) * 1000);
      labels.push(`${d.getUTCFullYear()}-${p(d.getUTCMonth()+1)}`);
    }
  } else {
    const startYear = new Date(cutoffSec * 1000).getUTCFullYear() || new Date(nowSec * 1000).getUTCFullYear() - 4;
    const endYear = new Date(nowSec * 1000).getUTCFullYear();
    for (let y = startYear; y <= endYear; y++) labels.push(String(y));
  }
  return labels;
}

function p(n: number) { return String(n).padStart(2, "0"); }

// PATCH /api/admin/users/:id
router.patch("/admin/users/:id", requireAdmin, async (req, res) => {
  try {
    const id = req.params.id as string;
    const {
      displayName, username, email, avatarUrl, isPremium, status, suspensionReason, suspendedUntil,
      role, warnCount, resetPassword, newPassword,
    } = req.body;

    const updates: Partial<typeof usersTable.$inferInsert> = {};
    const changes: Record<string, any> = {};

    if (displayName !== undefined) { updates.displayName = displayName; changes.displayName = displayName; }
    if (username !== undefined) { updates.username = username.toLowerCase().trim(); changes.username = username; }
    if (email !== undefined) { updates.email = email.toLowerCase().trim(); changes.email = email; }
    if (avatarUrl !== undefined) { updates.avatarUrl = avatarUrl || ""; changes.avatarUrl = avatarUrl; }
    if ((req.body as any).emailVerified !== undefined) { updates.emailVerified = Boolean((req.body as any).emailVerified); changes.emailVerified = Boolean((req.body as any).emailVerified); }
    if (isPremium !== undefined) { updates.isPremium = isPremium; changes.isPremium = isPremium; }
    if (role !== undefined && ["user", "admin"].includes(role)) { updates.role = role; changes.role = role; }
    if (warnCount !== undefined) { updates.warnCount = Number(warnCount); changes.warnCount = Number(warnCount); }

    if (status !== undefined) {
      updates.status = status;
      changes.status = status;
      if (status === "suspended") {
        updates.suspensionReason = suspensionReason || null;
        updates.suspendedUntil = suspendedUntil ? new Date(suspendedUntil) : null;
        changes.suspensionReason = suspensionReason;
      } else if (status === "active") {
        updates.suspensionReason = null;
        updates.suspendedUntil = null;
      }
    }

    if (newPassword) {
      if (newPassword.length < 6) {
        res.status(400).json({ error: "Password must be at least 6 characters" });
        return;
      }
      updates.passwordHash = await bcrypt.hash(newPassword, 12);
      changes.passwordChanged = true;
    }

    if (resetPassword) {
      const { v4: uuidv4 } = await import("uuid");
      const resetToken = uuidv4();
      const resetTokenExpiresAt = new Date(Date.now() + 60 * 60 * 1000);
      updates.resetToken = resetToken;
      updates.resetTokenExpiresAt = resetTokenExpiresAt;
      changes.resetPasswordToken = resetToken;
    }

    if (Object.keys(updates).length === 0) {
      res.status(400).json({ error: "No valid fields to update" });
      return;
    }

    await db.update(usersTable).set(updates).where(eq(usersTable.id, id));
    await writeAdminLog("update_user", id, changes, getIp(req), getAdminId(req));

    const [updated] = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
    const { passwordHash, resetToken, ...safeUser } = updated;
    res.json(safeUser);
  } catch (err) {
    req.log.error({ err }, "Admin update user error");
    res.status(500).json({ error: "Internal server error" });
  }
});

// DELETE /api/admin/users/:id — delete account + all sessions
router.delete("/admin/users/:id", requireAdmin, async (req, res) => {
  try {
    const id = req.params.id as string;
    const [user] = await db.select({ displayName: usersTable.displayName, email: usersTable.email }).from(usersTable).where(eq(usersTable.id, id)).limit(1);
    if (!user) { res.status(404).json({ error: "User not found" }); return; }

    await db.delete(sessionsTable).where(eq(sessionsTable.userId, id));
    await db.delete(usersTable).where(eq(usersTable.id, id));
    await writeAdminLog("delete_user", id, { displayName: user.displayName, email: user.email }, getIp(req), getAdminId(req));

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// DELETE /api/admin/users/:id/sessions — revoke all sessions
router.delete("/admin/users/:id/sessions", requireAdmin, async (req, res) => {
  try {
    const uid = req.params.id as string;
    await db.delete(sessionsTable).where(eq(sessionsTable.userId, uid));
    await writeAdminLog("revoke_sessions", uid, {}, getIp(req), getAdminId(req));
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/admin/users/:id/warn
router.post("/admin/users/:id/warn", requireAdmin, async (req, res) => {
  try {
    const uid = req.params.id as string;
    const { reason } = req.body;
    const [user] = await db.select({ warnCount: usersTable.warnCount }).from(usersTable).where(eq(usersTable.id, uid)).limit(1);
    if (!user) { res.status(404).json({ error: "User not found" }); return; }

    const newCount = (user.warnCount || 0) + 1;
    await db.update(usersTable).set({ warnCount: newCount }).where(eq(usersTable.id, uid));
    await writeAdminLog("warn_user", uid, { reason, warnCount: newCount }, getIp(req), getAdminId(req));
    res.json({ ok: true, warnCount: newCount });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── App Settings ───────────────────────────────────────────────────────────

// GET /api/admin/settings
router.get("/admin/settings", requireAdmin, async (req, res) => {
  try {
    const settings = await db.select().from(appSettingsTable);
    const map: Record<string, string> = {};
    for (const s of settings) map[s.key] = s.value;
    res.json(map);
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// PUT /api/admin/settings/:key
router.put("/admin/settings/:key", requireAdmin, async (req, res) => {
  try {
    const key = req.params.key as string;
    const { value } = req.body;
    if (value === undefined) { res.status(400).json({ error: "value is required" }); return; }

    await db
      .insert(appSettingsTable)
      .values({ key, value: String(value), updatedAt: new Date() })
      .onConflictDoUpdate({ target: appSettingsTable.key, set: { value: String(value), updatedAt: new Date() } });

    await writeAdminLog("update_setting", null, { key, value }, getIp(req), getAdminId(req));
    res.json({ ok: true, key, value: String(value) });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/admin/settings/rotate-api-key — generate a new API bearer key
router.post("/admin/settings/rotate-api-key", requireAdmin, async (req, res) => {
  try {
    const key = `sk_${crypto.randomBytes(24).toString("hex")}`;
    await db.insert(appSettingsTable).values({ key: "api_key", value: key, updatedAt: new Date() })
      .onConflictDoUpdate({ target: appSettingsTable.key, set: { value: key, updatedAt: new Date() } });
    await writeAdminLog("rotate_api_key", null, {}, getIp(req), getAdminId(req));
    res.json({ ok: true, key });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/admin/settings/rotate-webhook-secret — generate a new webhook signing secret
router.post("/admin/settings/rotate-webhook-secret", requireAdmin, async (req, res) => {
  try {
    const secret = `wh_${crypto.randomBytes(24).toString("hex")}`;
    await db.insert(appSettingsTable).values({ key: "webhook_secret", value: secret, updatedAt: new Date() })
      .onConflictDoUpdate({ target: appSettingsTable.key, set: { value: secret, updatedAt: new Date() } });
    await writeAdminLog("rotate_webhook_secret", null, {}, getIp(req), getAdminId(req));
    res.json({ ok: true, secret });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── Admin Log ──────────────────────────────────────────────────────────────

// GET /api/admin/log
router.get("/admin/log", requireAdmin, async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(200, Number(req.query.limit) || 50);
    const offset = (page - 1) * limit;

    const rows = await db
      .select({
        id: adminLogTable.id,
        adminId: adminLogTable.adminId,
        action: adminLogTable.action,
        targetUserId: adminLogTable.targetUserId,
        details: adminLogTable.details,
        ipAddress: adminLogTable.ipAddress,
        createdAt: adminLogTable.createdAt,
        adminUsername: adminAccountsTable.username,
        adminDisplayName: adminAccountsTable.email,
      })
      .from(adminLogTable)
      .leftJoin(adminAccountsTable, eq(adminLogTable.adminId, adminAccountsTable.id))
      .orderBy(desc(adminLogTable.createdAt))
      .limit(limit)
      .offset(offset);

    const [{ total }] = await db.select({ total: count() }).from(adminLogTable);
    res.json({ logs: rows, total, page, limit });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── Database Management ────────────────────────────────────────────────────

// GET /api/admin/db/export — download svify.sql
router.get("/admin/db/export", requireAdmin, async (req, res) => {
  try {
    // Regenerate the dump first
    try {
      const dumpScript = resolve(process.cwd(), "../../lib/db/dump.mjs");
      execSync(`node ${dumpScript}`, { env: { ...process.env, SQLITE_PATH: DB_PATH } });
    } catch (e) {
      req.log.warn({ e }, "Dump script failed, serving existing svify.sql");
    }

    res.setHeader("Content-Type", "text/plain");
    res.setHeader("Content-Disposition", `attachment; filename="svify-${new Date().toISOString().split("T")[0]}.sql"`);
    res.sendFile(SQL_PATH);
  } catch (err) {
    res.status(500).json({ error: "Failed to export database" });
  }
});

// POST /api/admin/db/import — upload and apply a .sql file
router.post("/admin/db/import", requireAdmin, async (req, res) => {
  try {
    let sql = "";
    await new Promise<void>((resolve, reject) => {
      req.setEncoding("utf8");
      req.on("data", (chunk: string) => { sql += chunk; });
      req.on("end", resolve);
      req.on("error", reject);
    });

    if (!sql.trim()) {
      res.status(400).json({ error: "Empty SQL file" });
      return;
    }

    if (!sql.includes("BEGIN TRANSACTION") && !sql.includes("CREATE TABLE")) {
      res.status(400).json({ error: "File does not appear to be a valid Svify SQL dump" });
      return;
    }

    // Save and apply
    writeFileSync(SQL_PATH, sql, "utf8");

    const Database = (await import("better-sqlite3")).default;
    const sqliteDb = new Database(DB_PATH);
    sqliteDb.exec(sql);
    sqliteDb.close();

    await writeAdminLog("db_import", null, { bytes: sql.length }, getIp(req), getAdminId(req));
    res.json({ ok: true, bytes: sql.length });
  } catch (err: any) {
    req.log.error({ err }, "DB import error");
    res.status(500).json({ error: "Import failed: " + (err?.message || "Unknown error") });
  }
});

// POST /api/admin/db/vacuum — clean and vacuum the SQLite database
router.post("/admin/db/vacuum", requireAdmin, async (req, res) => {
  try {
    const Database = (await import("better-sqlite3")).default;
    const sqliteDb = new Database(DB_PATH);
    const before = sqliteDb.pragma("page_count", { simple: true }) as number * (sqliteDb.pragma("page_size", { simple: true }) as number);
    sqliteDb.exec("VACUUM");
    sqliteDb.exec("ANALYZE");
    const after = sqliteDb.pragma("page_count", { simple: true }) as number * (sqliteDb.pragma("page_size", { simple: true }) as number);
    sqliteDb.close();
    await writeAdminLog("db_vacuum", null, { bytesBefore: before, bytesAfter: after }, getIp(req), getAdminId(req));
    res.json({ ok: true, bytesBefore: before, bytesAfter: after });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/ftp/test — test FTP/FTPS/SFTP connection
router.post("/admin/ftp/test", requireAdmin, async (req, res): Promise<void> => {
  const { host, port, user, password, protocol } = req.body;
  if (!host || !user) {
    res.status(400).json({ error: "Host and username are required" });
    return;
  }
  try {
    if (protocol === "sftp") {
      res.status(400).json({ error: "SFTP test not supported server-side; verify your SSH credentials manually." });
      return;
    }
    const { Client } = await import("basic-ftp") as any;
    const client = new Client(10000);
    client.ftp.verbose = false;
    await client.access({
      host,
      port: Number(port) || 21,
      user,
      password,
      secure: protocol === "ftps",
      secureOptions: protocol === "ftps" ? { rejectUnauthorized: false } : undefined,
    });
    const list = await client.list("/");
    client.close();
    res.json({ ok: true, message: `Connected — ${list.length} item(s) at root` });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Connection failed" });
  }
});

// GET /api/admin/stats — quick overview
router.get("/admin/stats", requireAdmin, async (req, res) => {
  try {
    const [{ total }] = await db.select({ total: count() }).from(usersTable);
    const [{ premium }] = await db.select({ premium: count() }).from(usersTable).where(eq(usersTable.isPremium, true));
    const [{ suspended }] = await db.select({ suspended: count() }).from(usersTable).where(eq(usersTable.status, "suspended"));
    const [{ activeSessions }] = await db.select({ activeSessions: count() }).from(sessionsTable).where(
      eq(sessionsTable.expiresAt as any, new Date()) // just use raw count
    );
    const [{ sessionCount }] = await db.select({ sessionCount: count() }).from(sessionsTable);

    res.json({ totalUsers: total, premiumUsers: premium, suspendedUsers: suspended, activeSessions: sessionCount });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/admin/users/:id/friends — full friends list for a user
router.get("/admin/users/:id/friends", requireAdmin, async (req, res) => {
  try {
    const userId = req.params.id;

    const friendships = await db.select().from(friendshipsTable).where(
      and(
        or(eq(friendshipsTable.requesterId, userId), eq(friendshipsTable.receiverId, userId)),
        eq(friendshipsTable.status, "accepted"),
      )
    );

    if (friendships.length === 0) { res.json([]); return; }

    const friendIds = friendships.map(f => f.requesterId === userId ? f.receiverId : f.requesterId);

    const users = await db.select({
      id: usersTable.id,
      username: usersTable.username,
      displayName: usersTable.displayName,
      avatarUrl: usersTable.avatarUrl,
      email: usersTable.email,
      isPremium: usersTable.isPremium,
      status: usersTable.status,
      createdAt: usersTable.createdAt,
    }).from(usersTable).where(inArray(usersTable.id, friendIds));

    const friendshipMap = new Map(
      friendships.map(f => [
        f.requesterId === userId ? f.receiverId : f.requesterId,
        f.createdAt,
      ])
    );

    const result = users.map(u => ({
      ...u,
      friendsSince: friendshipMap.get(u.id) ?? null,
    }));

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── File Operations ─────────────────────────────────────────────────────────

const SVIFY_ROOT = resolve(process.cwd(), "../../artifacts/svify");
const ALLOWED_EXTS = new Set([".ts", ".tsx", ".js", ".jsx", ".css", ".json", ".md", ".html", ".svg"]);

function buildFileTree(dir: string, base: string): any[] {
  let entries: any[] = [];
  try {
    const items = readdirSync(dir);
    for (const item of items) {
      if (item.startsWith(".") || item === "node_modules" || item === "dist") continue;
      const full = join(dir, item);
      const rel = relative(base, full);
      const st = statSync(full);
      if (st.isDirectory()) {
        const children = buildFileTree(full, base);
        if (children.length > 0) entries.push({ name: item, path: rel, type: "dir", children });
      } else if (ALLOWED_EXTS.has(extname(item))) {
        entries.push({ name: item, path: rel, type: "file" });
      }
    }
  } catch {}
  return entries.sort((a, b) => {
    if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

router.get("/admin/files", requireAdmin, (_req, res) => {
  try {
    const srcDir = join(SVIFY_ROOT, "src");
    const tree = buildFileTree(srcDir, SVIFY_ROOT);
    res.json({ tree, root: "src" });
  } catch (err) {
    res.status(500).json({ error: "Failed to list files" });
  }
});

router.get("/admin/files/content", requireAdmin, (req, res) => {
  try {
    const filePath = req.query.path as string;
    if (!filePath) return res.status(400).json({ error: "Missing path" });
    const full = resolve(SVIFY_ROOT, filePath);
    if (!full.startsWith(SVIFY_ROOT)) return res.status(403).json({ error: "Forbidden" });
    if (!existsSync(full)) return res.status(404).json({ error: "Not found" });
    const content = readFileSync(full, "utf-8");
    res.json({ content, path: filePath });
  } catch (err) {
    res.status(500).json({ error: "Failed to read file" });
  }
});

router.post("/admin/files/write", requireAdmin, (req, res) => {
  try {
    const { path: filePath, content } = req.body as { path: string; content: string };
    if (!filePath || content === undefined) return res.status(400).json({ error: "Missing path or content" });
    const full = resolve(SVIFY_ROOT, filePath);
    if (!full.startsWith(SVIFY_ROOT)) return res.status(403).json({ error: "Forbidden" });
    writeFileSync(full, content, "utf-8");
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to write file" });
  }
});

// ── AI Chat Agent ────────────────────────────────────────────────────────────

router.post("/admin/ai/chat", requireAdmin, async (req, res) => {
  try {
    const { messages, fileContext, attachments } = req.body as {
      messages: { role: "user" | "assistant" | "system"; content: string }[];
      fileContext?: { path: string; content: string };
      attachments?: { name: string; mimeType: string; data: string; isImage: boolean }[];
    };

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    const systemMsg = fileContext
      ? `You are Svify Agent — an AI assistant embedded inside the Svify admin panel that helps developers modify the Svify music streaming app's source code.

You have access to the following file:
File: ${fileContext.path}

\`\`\`
${fileContext.content.slice(0, 8000)}
\`\`\`

When making code changes:
1. Return the COMPLETE updated file content (not a diff) inside a code block tagged with the language (e.g. \`\`\`tsx).
2. Briefly explain what you changed and why.
3. Make minimal, precise changes to accomplish the task.`
      : `You are Svify Agent — an AI assistant embedded inside the Svify admin panel. You help developers understand, modify, and debug the Svify music streaming app. Ask the user to select a file from the File Library if you need to view or edit code. You can analyze images and files that are attached.`;

    // Build history messages with possible multimodal content for the last user message
    const historyMessages: any[] = messages.slice(0, -1).map(m => ({ role: m.role, content: m.content }));
    const lastMsg = messages[messages.length - 1];

    // Build content array for last user message (may include images / file text)
    const lastContent: any[] = [];
    if (lastMsg?.content?.trim()) lastContent.push({ type: "text", text: lastMsg.content });

    // Attach text files as inline text, images as image_url
    if (attachments?.length) {
      for (const att of attachments) {
        if (att.isImage) {
          lastContent.push({
            type: "image_url",
            image_url: { url: `data:${att.mimeType};base64,${att.data}` },
          });
        } else {
          lastContent.push({
            type: "text",
            text: `\n\nAttached file "${att.name}":\n\`\`\`\n${att.data.slice(0, 6000)}\n\`\`\``,
          });
        }
      }
    }

    const chatMessages: any[] = [
      { role: "system", content: systemMsg },
      ...historyMessages,
      ...(lastMsg ? [{ role: lastMsg.role, content: lastContent.length === 1 && lastContent[0].type === "text" ? lastContent[0].text : lastContent }] : []),
    ];

    const stream = await openai.chat.completions.create({
      model: "gpt-5.2",
      max_completion_tokens: 8192,
      messages: chatMessages,
      stream: true,
    });

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) res.write(`data: ${JSON.stringify({ content })}\n\n`);
    }

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (err: any) {
    res.write(`data: ${JSON.stringify({ error: err.message ?? "AI error" })}\n\n`);
    res.end();
  }
});

export default router;
