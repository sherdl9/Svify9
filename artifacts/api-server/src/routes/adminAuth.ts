import { Router, type IRouter } from "express";
import bcrypt from "bcryptjs";
import { db, adminAccountsTable, adminSessionsTable } from "@workspace/db";
import { eq, and, gt } from "drizzle-orm";

const router: IRouter = Router();

function getIp(req: any): string {
  return (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() || req.ip || "";
}

async function createAdminSession(adminId: string, ip: string, ua: string) {
  const { v4: uuid } = await import("uuid");
  const token = uuid();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
  await db.insert(adminSessionsTable).values({ id: token, adminId, ipAddress: ip, userAgent: ua, expiresAt });
  return token;
}

// POST /api/admin/auth/login
router.post("/admin/auth/login", async (req, res) => {
  try {
    const { login, password } = req.body;
    if (!login || !password) { res.status(400).json({ error: "login and password are required" }); return; }

    const credential = login.toLowerCase().trim();
    const admins = await db.select().from(adminAccountsTable)
      .where(eq(adminAccountsTable.email, credential))
      .limit(1);

    let admin = admins[0];

    // also try username
    if (!admin) {
      const byUsername = await db.select().from(adminAccountsTable)
        .where(eq(adminAccountsTable.username, credential))
        .limit(1);
      admin = byUsername[0];
    }

    if (!admin) { res.status(401).json({ error: "Invalid credentials" }); return; }
    if (!admin.isActive) { res.status(403).json({ error: "Account is disabled" }); return; }

    const valid = await bcrypt.compare(password, admin.passwordHash);
    if (!valid) { res.status(401).json({ error: "Invalid credentials" }); return; }

    const token = await createAdminSession(admin.id, getIp(req), req.headers["user-agent"] || "");

    await db.update(adminAccountsTable).set({
      lastLoginAt: new Date(),
      lastLoginIp: getIp(req),
    }).where(eq(adminAccountsTable.id, admin.id));

    const { passwordHash, resetToken, ...safeAdmin } = admin;
    res.json({ ok: true, token, admin: safeAdmin });
  } catch (err) {
    req.log.error({ err }, "Admin auth login error");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/admin/auth/logout
router.post("/admin/auth/logout", async (req, res) => {
  try {
    const token = (req.headers.authorization || "").replace("Bearer ", "").trim();
    if (token) await db.delete(adminSessionsTable).where(eq(adminSessionsTable.id, token));
    res.json({ ok: true });
  } catch {
    res.json({ ok: true });
  }
});

// GET /api/admin/auth/me
router.get("/admin/auth/me", async (req, res) => {
  try {
    const token = (req.headers.authorization || "").replace("Bearer ", "").trim();
    if (!token) { res.status(401).json({ error: "Unauthorized" }); return; }

    const now = new Date();
    const [session] = await db.select()
      .from(adminSessionsTable)
      .where(and(eq(adminSessionsTable.id, token), gt(adminSessionsTable.expiresAt, now)))
      .limit(1);

    if (!session) { res.status(401).json({ error: "Session expired or invalid" }); return; }

    const [admin] = await db.select().from(adminAccountsTable)
      .where(eq(adminAccountsTable.id, session.adminId))
      .limit(1);

    if (!admin || !admin.isActive) { res.status(401).json({ error: "Admin account not found or disabled" }); return; }

    const { passwordHash, resetToken, ...safeAdmin } = admin;
    res.json({ admin: safeAdmin });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/admin/auth/change-password
router.post("/admin/auth/change-password", async (req, res) => {
  try {
    const token = (req.headers.authorization || "").replace("Bearer ", "").trim();
    if (!token) { res.status(401).json({ error: "Unauthorized" }); return; }

    const now = new Date();
    const [session] = await db.select()
      .from(adminSessionsTable)
      .where(and(eq(adminSessionsTable.id, token), gt(adminSessionsTable.expiresAt, now)))
      .limit(1);
    if (!session) { res.status(401).json({ error: "Session expired" }); return; }

    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) { res.status(400).json({ error: "currentPassword and newPassword required" }); return; }
    if (newPassword.length < 8) { res.status(400).json({ error: "Password must be at least 8 characters" }); return; }

    const [admin] = await db.select().from(adminAccountsTable).where(eq(adminAccountsTable.id, session.adminId)).limit(1);
    if (!admin) { res.status(404).json({ error: "Admin not found" }); return; }

    const valid = await bcrypt.compare(currentPassword, admin.passwordHash);
    if (!valid) { res.status(400).json({ error: "Current password is incorrect" }); return; }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await db.update(adminAccountsTable).set({ passwordHash, updatedAt: new Date() }).where(eq(adminAccountsTable.id, admin.id));

    // Revoke all other sessions
    await db.delete(adminSessionsTable)
      .where(and(eq(adminSessionsTable.adminId, admin.id)));

    // Create new session
    const newToken = await createAdminSession(admin.id, getIp(req), req.headers["user-agent"] || "");
    res.json({ ok: true, token: newToken });
  } catch (err) {
    req.log.error({ err }, "Change password error");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/admin/auth/forgot-password
router.post("/admin/auth/forgot-password", async (req, res) => {
  try {
    const { login } = req.body;
    if (!login) { res.status(400).json({ error: "login is required" }); return; }

    const credential = login.toLowerCase().trim();
    let admins = await db.select().from(adminAccountsTable).where(eq(adminAccountsTable.email, credential)).limit(1);
    let admin = admins[0];
    if (!admin) {
      const byUsername = await db.select().from(adminAccountsTable).where(eq(adminAccountsTable.username, credential)).limit(1);
      admin = byUsername[0];
    }

    // Always return 200 to prevent enumeration
    if (!admin) { res.json({ ok: true, emailSent: true, message: "If this account exists, a reset link has been sent to its email address." }); return; }

    const { v4: uuid } = await import("uuid");
    const resetToken = uuid();
    const resetTokenExpiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000); // 2 hours

    await db.update(adminAccountsTable).set({ resetToken, resetTokenExpiresAt }).where(eq(adminAccountsTable.id, admin.id));

    const domain = process.env.REPLIT_DEV_DOMAIN || process.env.REPLIT_DOMAINS?.split(",")[0]?.trim() || req.get("host") || "localhost";
    const resetLink = `https://${domain}/admin/?reset=${resetToken}`;

    // ── Try to send via SMTP ────────────────────────────────────────────
    const { sendMail, getSmtpConfig } = await import("../lib/mailService");
    const smtpCfg = await getSmtpConfig();

    const adminEmail = admin.email?.trim();
    const hasRealEmail = adminEmail && !adminEmail.endsWith(".local");

    if (smtpCfg && hasRealEmail) {
      const result = await sendMail({
        from: smtpCfg.from,
        fromName: "Svify Admin",
        to: adminEmail!,
        subject: "Admin Panel — Password Reset",
        text: `Hello ${admin.username},\n\nYou requested a password reset for your Svify admin account.\n\nClick the link below to set a new password (valid for 2 hours):\n\n${resetLink}\n\nIf you did not request this, you can safely ignore this email.\n\n— Svify`,
        html: `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px">
  <h2 style="color:#111;margin-bottom:8px">Password Reset</h2>
  <p style="color:#555;margin-bottom:20px">Hello <strong>${admin.username}</strong>,</p>
  <p style="color:#555;margin-bottom:20px">You requested a password reset for your Svify admin account. Click the button below to set a new password. This link is valid for <strong>2 hours</strong>.</p>
  <a href="${resetLink}" style="display:inline-block;background:#16a34a;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;margin-bottom:20px">Reset My Password</a>
  <p style="color:#999;font-size:12px">Or copy this link:<br><code style="background:#f3f4f6;padding:4px 8px;border-radius:4px;font-size:11px">${resetLink}</code></p>
  <hr style="border:none;border-top:1px solid #eee;margin:24px 0">
  <p style="color:#bbb;font-size:12px">If you did not request this, ignore this email. Your password will not change.</p>
</div>`,
      });

      if (result.ok) {
        res.json({ ok: true, emailSent: true, message: `Reset link sent to ${adminEmail}` });
        return;
      }
    }

    // ── SMTP not configured or admin has no real email — return token as fallback ──
    const reason = !smtpCfg
      ? "SMTP is not configured"
      : !hasRealEmail
        ? "No real email address is set on this admin account"
        : "SMTP delivery failed";

    res.json({
      ok: true,
      emailSent: false,
      smtpFallback: true,
      message: `${reason} — copy this reset link and open it in your browser:`,
      resetToken,
      resetLink,
    });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/admin/auth/reset-password
router.post("/admin/auth/reset-password", async (req, res) => {
  try {
    const { token, newPassword } = req.body;
    if (!token || !newPassword) { res.status(400).json({ error: "token and newPassword are required" }); return; }
    if (newPassword.length < 8) { res.status(400).json({ error: "Password must be at least 8 characters" }); return; }

    const now = new Date();
    const [admin] = await db.select().from(adminAccountsTable)
      .where(and(eq(adminAccountsTable.resetToken, token), gt(adminAccountsTable.resetTokenExpiresAt as any, now)))
      .limit(1);

    if (!admin) { res.status(400).json({ error: "Invalid or expired reset token" }); return; }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await db.update(adminAccountsTable).set({
      passwordHash,
      resetToken: null,
      resetTokenExpiresAt: null,
      updatedAt: new Date(),
    }).where(eq(adminAccountsTable.id, admin.id));

    // Revoke all sessions
    await db.delete(adminSessionsTable).where(eq(adminSessionsTable.adminId, admin.id));

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
