import { Router, type IRouter } from "express";
import bcrypt from "bcryptjs";
import { db, adminAccountsTable, adminSessionsTable, adminLogTable, adminRolesTable } from "@workspace/db";
import { eq, and, gt, desc, count, like, or } from "drizzle-orm";
import os from "os";

const router: IRouter = Router();
const SERVER_START = Date.now();

function getIp(req: any): string {
  return (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.ip || "";
}

async function getAdminFromRequest(req: any): Promise<any | null> {
  const token = (req.headers.authorization || "").replace("Bearer ", "").trim();
  if (!token) return null;
  const now = new Date();
  const [session] = await db.select().from(adminSessionsTable)
    .where(and(eq(adminSessionsTable.id, token), gt(adminSessionsTable.expiresAt, now))).limit(1);
  if (!session) return null;
  const [admin] = await db.select().from(adminAccountsTable)
    .where(eq(adminAccountsTable.id, session.adminId)).limit(1);
  return admin?.isActive ? admin : null;
}

async function requireAdminSession(req: any, res: any, next: any) {
  const admin = await getAdminFromRequest(req);
  if (!admin) { res.status(401).json({ error: "Unauthorized" }); return; }
  req.adminUser = admin;
  next();
}

async function resolvePermissions(admin: any): Promise<Record<string, string[]>> {
  if (admin.role === "master") return {};
  if (admin.customRoleId) {
    const [role] = await db.select().from(adminRolesTable).where(eq(adminRolesTable.id, admin.customRoleId)).limit(1);
    if (role) {
      try { return JSON.parse(role.permissions || "{}"); } catch {}
    }
  }
  try { return JSON.parse(admin.permissions || "{}"); } catch { return {}; }
}

async function hasPermission(admin: any, resource: string, action: string): Promise<boolean> {
  if (admin.role === "master") return true;
  const perms = await resolvePermissions(admin);
  return Array.isArray(perms[resource]) && perms[resource].includes(action);
}

async function writeAdminLog(action: string, targetId: string | null, details: object, ip: string, adminId?: string) {
  await db.insert(adminLogTable).values({
    action,
    targetUserId: targetId ?? undefined,
    details: JSON.stringify({ ...details, adminId }),
    ipAddress: ip,
    createdAt: new Date(),
  });
}

// ── Roles ───────────────────────────────────────────────────────────────────

// GET /api/admin/panel/roles
router.get("/admin/panel/roles", requireAdminSession, async (req: any, res) => {
  if (!(await hasPermission(req.adminUser, "admins", "read"))) { res.status(403).json({ error: "Forbidden" }); return; }
  try {
    const roles = await db.select().from(adminRolesTable).orderBy(adminRolesTable.name);
    res.json({ roles });
  } catch {
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/admin/panel/roles
router.post("/admin/panel/roles", requireAdminSession, async (req: any, res) => {
  if (!(await hasPermission(req.adminUser, "admins", "write"))) { res.status(403).json({ error: "Forbidden" }); return; }
  try {
    const { name, description = "", color = "#6366f1", permissions = {} } = req.body;
    if (!name || name.trim().length < 2) { res.status(400).json({ error: "Role name must be at least 2 characters" }); return; }

    const { v4: uuid } = await import("uuid");
    const id = uuid();
    await db.insert(adminRolesTable).values({
      id,
      name: name.trim(),
      description,
      color,
      permissions: JSON.stringify(permissions),
      isBuiltin: false,
      createdByAdminId: req.adminUser.id,
    });

    await writeAdminLog("create_role", id, { name, color }, getIp(req), req.adminUser.id);
    res.json({ ok: true, id });
  } catch (err: any) {
    if (err?.message?.includes("UNIQUE")) { res.status(409).json({ error: "Role name already taken" }); return; }
    res.status(500).json({ error: "Internal server error" });
  }
});

// PATCH /api/admin/panel/roles/:id
router.patch("/admin/panel/roles/:id", requireAdminSession, async (req: any, res) => {
  if (!(await hasPermission(req.adminUser, "admins", "write"))) { res.status(403).json({ error: "Forbidden" }); return; }
  try {
    const { id } = req.params;
    const [role] = await db.select().from(adminRolesTable).where(eq(adminRolesTable.id, id)).limit(1);
    if (!role) { res.status(404).json({ error: "Role not found" }); return; }
    if (role.isBuiltin) { res.status(403).json({ error: "Cannot modify built-in roles" }); return; }

    const { name, description, color, permissions } = req.body;
    const updates: any = { updatedAt: new Date() };
    const changes: any = {};
    if (name !== undefined) { updates.name = name.trim(); changes.name = name; }
    if (description !== undefined) { updates.description = description; }
    if (color !== undefined) { updates.color = color; }
    if (permissions !== undefined) { updates.permissions = JSON.stringify(permissions); changes.permissions = permissions; }

    await db.update(adminRolesTable).set(updates).where(eq(adminRolesTable.id, id));
    await writeAdminLog("update_role", id, changes, getIp(req), req.adminUser.id);
    res.json({ ok: true });
  } catch (err: any) {
    if (err?.message?.includes("UNIQUE")) { res.status(409).json({ error: "Role name already taken" }); return; }
    res.status(500).json({ error: "Internal server error" });
  }
});

// DELETE /api/admin/panel/roles/:id
router.delete("/admin/panel/roles/:id", requireAdminSession, async (req: any, res) => {
  if (!(await hasPermission(req.adminUser, "admins", "delete"))) { res.status(403).json({ error: "Forbidden" }); return; }
  try {
    const { id } = req.params;
    const [role] = await db.select().from(adminRolesTable).where(eq(adminRolesTable.id, id)).limit(1);
    if (!role) { res.status(404).json({ error: "Role not found" }); return; }
    if (role.isBuiltin) { res.status(403).json({ error: "Cannot delete built-in roles" }); return; }

    // Unassign from any admins using this role
    await db.update(adminAccountsTable)
      .set({ customRoleId: null, updatedAt: new Date() })
      .where(eq(adminAccountsTable.customRoleId, id));

    await db.delete(adminRolesTable).where(eq(adminRolesTable.id, id));
    await writeAdminLog("delete_role", id, { name: role.name }, getIp(req), req.adminUser.id);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── Admin Accounts ─────────────────────────────────────────────────────────

// GET /api/admin/panel/admins
router.get("/admin/panel/admins", requireAdminSession, async (req: any, res) => {
  if (!(await hasPermission(req.adminUser, "admins", "read"))) { res.status(403).json({ error: "Forbidden" }); return; }
  try {
    const admins = await db.select({
      id: adminAccountsTable.id,
      email: adminAccountsTable.email,
      username: adminAccountsTable.username,
      role: adminAccountsTable.role,
      permissions: adminAccountsTable.permissions,
      customRoleId: adminAccountsTable.customRoleId,
      isActive: adminAccountsTable.isActive,
      createdAt: adminAccountsTable.createdAt,
      lastLoginAt: adminAccountsTable.lastLoginAt,
      lastLoginIp: adminAccountsTable.lastLoginIp,
      createdByAdminId: adminAccountsTable.createdByAdminId,
    }).from(adminAccountsTable).orderBy(desc(adminAccountsTable.createdAt));

    // Attach role info for display
    const roles = await db.select().from(adminRolesTable);
    const roleMap = new Map(roles.map(r => [r.id, r]));

    const enriched = admins.map(a => ({
      ...a,
      customRole: a.customRoleId ? roleMap.get(a.customRoleId) || null : null,
    }));

    res.json({ admins: enriched });
  } catch {
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/admin/panel/admins
router.post("/admin/panel/admins", requireAdminSession, async (req: any, res) => {
  if (!(await hasPermission(req.adminUser, "admins", "write"))) { res.status(403).json({ error: "Forbidden" }); return; }
  try {
    const { email, username, password, customRoleId, permissions = {} } = req.body;
    if (!email || !username || !password) { res.status(400).json({ error: "email, username, and password are required" }); return; }
    if (password.length < 8) { res.status(400).json({ error: "Password must be at least 8 characters" }); return; }

    // Validate custom role if provided
    if (customRoleId) {
      const [role] = await db.select().from(adminRolesTable).where(eq(adminRolesTable.id, customRoleId)).limit(1);
      if (!role) { res.status(400).json({ error: "Role not found" }); return; }
    }

    const { v4: uuid } = await import("uuid");
    const id = uuid();
    const passwordHash = await bcrypt.hash(password, 12);

    await db.insert(adminAccountsTable).values({
      id,
      email: email.toLowerCase().trim(),
      username: username.toLowerCase().trim(),
      passwordHash,
      role: "admin",
      permissions: JSON.stringify(permissions),
      customRoleId: customRoleId || null,
      isActive: true,
      createdByAdminId: req.adminUser.id,
    });

    await writeAdminLog("create_admin", id, { email, username, customRoleId }, getIp(req), req.adminUser.id);
    res.json({ ok: true, id });
  } catch (err: any) {
    if (err?.message?.includes("UNIQUE")) { res.status(409).json({ error: "Email or username already taken" }); return; }
    res.status(500).json({ error: "Internal server error" });
  }
});

// PATCH /api/admin/panel/admins/:id
router.patch("/admin/panel/admins/:id", requireAdminSession, async (req: any, res) => {
  if (!(await hasPermission(req.adminUser, "admins", "write"))) { res.status(403).json({ error: "Forbidden" }); return; }
  try {
    const { id } = req.params;
    const [target] = await db.select().from(adminAccountsTable).where(eq(adminAccountsTable.id, id)).limit(1);
    if (!target) { res.status(404).json({ error: "Admin not found" }); return; }
    if (target.role === "master" && req.adminUser.role !== "master") {
      res.status(403).json({ error: "Only master can modify the master account" }); return;
    }

    const { email, username, password, permissions, customRoleId, isActive } = req.body;
    const updates: any = { updatedAt: new Date() };
    const changes: any = {};

    // Only master can change email/username
    if (req.adminUser.role === "master") {
      if (email !== undefined) { updates.email = email.toLowerCase().trim(); changes.email = email; }
      if (username !== undefined) { updates.username = username.toLowerCase().trim(); changes.username = username; }
    }
    if (password !== undefined && password.length >= 8) {
      updates.passwordHash = await bcrypt.hash(password, 12);
      changes.passwordReset = true;
    }
    if (permissions !== undefined) { updates.permissions = JSON.stringify(permissions); changes.permissions = "updated"; }
    if (customRoleId !== undefined) {
      // Validate if setting a role
      if (customRoleId) {
        const [role] = await db.select().from(adminRolesTable).where(eq(adminRolesTable.id, customRoleId)).limit(1);
        if (!role) { res.status(400).json({ error: "Role not found" }); return; }
        changes.customRoleId = customRoleId;
      }
      updates.customRoleId = customRoleId || null;
    }
    if (isActive !== undefined && target.role !== "master") { updates.isActive = isActive; changes.isActive = isActive; }

    await db.update(adminAccountsTable).set(updates).where(eq(adminAccountsTable.id, id));
    if (password) {
      await db.delete(adminSessionsTable).where(eq(adminSessionsTable.adminId, id));
    }
    await writeAdminLog("update_admin", id, changes, getIp(req), req.adminUser.id);
    res.json({ ok: true });
  } catch (err: any) {
    if (err?.message?.includes("UNIQUE")) { res.status(409).json({ error: "Email or username already taken" }); return; }
    res.status(500).json({ error: "Internal server error" });
  }
});

// DELETE /api/admin/panel/admins/:id
router.delete("/admin/panel/admins/:id", requireAdminSession, async (req: any, res) => {
  if (!(await hasPermission(req.adminUser, "admins", "delete"))) { res.status(403).json({ error: "Forbidden" }); return; }
  try {
    const { id } = req.params;
    const [target] = await db.select().from(adminAccountsTable).where(eq(adminAccountsTable.id, id)).limit(1);
    if (!target) { res.status(404).json({ error: "Admin not found" }); return; }
    if (target.role === "master") { res.status(403).json({ error: "Cannot delete the master account" }); return; }
    if (target.id === req.adminUser.id) { res.status(403).json({ error: "Cannot delete your own account" }); return; }

    await db.delete(adminSessionsTable).where(eq(adminSessionsTable.adminId, id));
    await db.delete(adminAccountsTable).where(eq(adminAccountsTable.id, id));
    await writeAdminLog("delete_admin", id, { username: target.username }, getIp(req), req.adminUser.id);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: "Internal server error" });
  }
});

// ── System Status ──────────────────────────────────────────────────────────

// GET /api/admin/system/status
router.get("/admin/system/status", requireAdminSession, async (req: any, res) => {
  if (!(await hasPermission(req.adminUser, "system", "read"))) { res.status(403).json({ error: "Forbidden" }); return; }
  try {
    const uptimeMs = Date.now() - SERVER_START;
    const mem = process.memoryUsage();
    const cpus = os.cpus();
    const loadAvg = os.loadavg();
    const [{ sessionCount }] = await db.select({ sessionCount: count() }).from(adminSessionsTable);

    res.json({
      uptime: uptimeMs,
      uptimeSeconds: Math.floor(uptimeMs / 1000),
      memory: { heapUsed: mem.heapUsed, heapTotal: mem.heapTotal, rss: mem.rss, external: mem.external },
      system: {
        platform: os.platform(),
        arch: os.arch(),
        nodeVersion: process.version,
        cpuCount: cpus.length,
        cpuModel: cpus[0]?.model || "Unknown",
        loadAvg,
        totalMemory: os.totalmem(),
        freeMemory: os.freemem(),
        hostname: os.hostname(),
      },
      adminSessions: sessionCount,
      pid: process.pid,
      env: process.env.NODE_ENV || "development",
    });
  } catch {
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/admin/system/restart
router.post("/admin/system/restart", requireAdminSession, async (req: any, res) => {
  if (!(await hasPermission(req.adminUser, "system", "restart"))) { res.status(403).json({ error: "Forbidden" }); return; }
  try {
    await writeAdminLog("system_restart", null, { triggeredBy: req.adminUser.username }, getIp(req), req.adminUser.id);
    res.json({ ok: true, message: "Server restart initiated" });
    setTimeout(() => process.exit(0), 500);
  } catch {
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
