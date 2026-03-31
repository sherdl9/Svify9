import { Router, type IRouter } from "express";
import bcrypt from "bcryptjs";
import { db, adminMailboxesTable, adminMailTable, usersTable, emailTemplatesTable } from "@workspace/db";
import { eq, desc, and, count } from "drizzle-orm";
import { requireAdmin } from "../middleware/requireAdmin";
import { sendBulkMail, getSmtpConfig, testSmtpConnection } from "../lib/mailService";

const router: IRouter = Router();

const EMAIL_RE = /^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/;

function uuid() { return crypto.randomUUID(); }

function detectDomain(req: any): string {
  if (process.env.REPLIT_DEV_DOMAIN) return process.env.REPLIT_DEV_DOMAIN;
  if (process.env.REPLIT_DOMAINS) return process.env.REPLIT_DOMAINS.split(",")[0].trim();
  const host = (req.headers["x-forwarded-host"] || req.headers.host || "") as string;
  return host.replace(/:\d+$/, "") || "localhost";
}

// GET /api/admin/mail/domain
router.get("/admin/mail/domain", requireAdmin, (req, res): void => {
  res.json({ domain: detectDomain(req) });
});

async function mailboxWithStats(mb: any) {
  const [{ total }] = await db.select({ total: count() }).from(adminMailTable).where(eq(adminMailTable.mailboxId, mb.id));
  const [{ unread }] = await db.select({ unread: count() }).from(adminMailTable)
    .where(and(eq(adminMailTable.mailboxId, mb.id), eq(adminMailTable.isRead, false), eq(adminMailTable.folder, "inbox")));
  const msgs = await db.select({ bt: adminMailTable.bodyText, bh: adminMailTable.bodyHtml }).from(adminMailTable).where(eq(adminMailTable.mailboxId, mb.id));
  const storageUsedBytes = msgs.reduce((acc, m) => acc + (m.bt?.length ?? 0) + (m.bh?.length ?? 0), 0);
  const { passwordHash, ...safe } = mb;
  return { ...safe, messageCount: total, unreadCount: unread, storageUsedKb: Math.ceil(storageUsedBytes / 1024), hasPassword: !!mb.passwordHash };
}

// GET /api/admin/mail/mailboxes
router.get("/admin/mail/mailboxes", requireAdmin, async (req, res): Promise<void> => {
  try {
    const mailboxes = await db.select().from(adminMailboxesTable).orderBy(adminMailboxesTable.createdAt);
    const result = await Promise.all(mailboxes.map(mailboxWithStats));
    res.json(result);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// POST /api/admin/mail/mailboxes
router.post("/admin/mail/mailboxes", requireAdmin, async (req, res): Promise<void> => {
  try {
    const { name, address, description, password, storageLimitMb = 500 } = req.body;
    if (!name?.trim() || !address?.trim()) { res.status(400).json({ error: "Name and address are required" }); return; }
    if (!EMAIL_RE.test(address)) { res.status(400).json({ error: "Invalid email address format" }); return; }
    const existing = await db.select({ id: adminMailboxesTable.id }).from(adminMailboxesTable).where(eq(adminMailboxesTable.address, address.toLowerCase())).limit(1);
    if (existing.length) { res.status(409).json({ error: "Email address already exists" }); return; }
    const passwordHash = password ? await bcrypt.hash(password, 12) : null;
    const [mb] = await db.insert(adminMailboxesTable).values({
      id: uuid(), name: name.trim(), address: address.toLowerCase().trim(),
      description: description?.trim() || null, passwordHash, storageLimitMb: Number(storageLimitMb),
    }).returning();
    const { passwordHash: ph, ...safe } = mb;
    res.json({ ...safe, messageCount: 0, unreadCount: 0, storageUsedKb: 0, hasPassword: !!ph });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// PATCH /api/admin/mail/mailboxes/:id
router.patch("/admin/mail/mailboxes/:id", requireAdmin, async (req, res): Promise<void> => {
  try {
    const { name, address, description, password, storageLimitMb, isActive } = req.body;
    const updates: any = {};
    if (name !== undefined) updates.name = name.trim();
    if (description !== undefined) updates.description = description?.trim() || null;
    if (storageLimitMb !== undefined) updates.storageLimitMb = Number(storageLimitMb);
    if (isActive !== undefined) updates.isActive = isActive;
    if (address !== undefined) {
      if (!EMAIL_RE.test(address)) { res.status(400).json({ error: "Invalid email address format" }); return; }
      const existing = await db.select({ id: adminMailboxesTable.id }).from(adminMailboxesTable)
        .where(eq(adminMailboxesTable.address, address.toLowerCase())).limit(1);
      if (existing.length && existing[0].id !== req.params.id) { res.status(409).json({ error: "Email address already exists" }); return; }
      updates.address = address.toLowerCase().trim();
    }
    if (password !== undefined) {
      if (password.length < 6) { res.status(400).json({ error: "Password must be at least 6 characters" }); return; }
      updates.passwordHash = await bcrypt.hash(password, 12);
    }
    if (!Object.keys(updates).length) { res.status(400).json({ error: "Nothing to update" }); return; }
    await db.update(adminMailboxesTable).set(updates).where(eq(adminMailboxesTable.id, req.params.id as string));
    const [mb] = await db.select().from(adminMailboxesTable).where(eq(adminMailboxesTable.id, req.params.id as string)).limit(1);
    if (!mb) { res.status(404).json({ error: "Not found" }); return; }
    res.json(await mailboxWithStats(mb));
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// DELETE /api/admin/mail/mailboxes/:id
router.delete("/admin/mail/mailboxes/:id", requireAdmin, async (req, res): Promise<void> => {
  try {
    await db.delete(adminMailTable).where(eq(adminMailTable.mailboxId, req.params.id as string));
    await db.delete(adminMailboxesTable).where(eq(adminMailboxesTable.id, req.params.id as string));
    res.json({ ok: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// PATCH /api/admin/mail/mailboxes/:id/reset-password
router.patch("/admin/mail/mailboxes/:id/reset-password", requireAdmin, async (req, res): Promise<void> => {
  try {
    const { newPassword } = req.body;
    if (!newPassword || newPassword.length < 6) { res.status(400).json({ error: "Password must be at least 6 characters" }); return; }
    const hash = await bcrypt.hash(newPassword, 12);
    await db.update(adminMailboxesTable).set({ passwordHash: hash }).where(eq(adminMailboxesTable.id, req.params.id as string));
    res.json({ ok: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// GET /api/admin/mail/messages?mailboxId=&folder=
router.get("/admin/mail/messages", requireAdmin, async (req, res): Promise<void> => {
  try {
    const { mailboxId, folder = "inbox" } = req.query as { mailboxId?: string; folder?: string };
    if (!mailboxId) { res.status(400).json({ error: "mailboxId required" }); return; }
    const msgs = await db.select().from(adminMailTable)
      .where(and(eq(adminMailTable.mailboxId, mailboxId), eq(adminMailTable.folder, folder)))
      .orderBy(desc(adminMailTable.createdAt));
    res.json(msgs);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// GET /api/admin/mail/messages/:id — also marks as read
router.get("/admin/mail/messages/:id", requireAdmin, async (req, res): Promise<void> => {
  try {
    const [msg] = await db.select().from(adminMailTable).where(eq(adminMailTable.id, req.params.id as string)).limit(1);
    if (!msg) { res.status(404).json({ error: "Not found" }); return; }
    if (!msg.isRead) await db.update(adminMailTable).set({ isRead: true }).where(eq(adminMailTable.id, req.params.id as string));
    res.json({ ...msg, isRead: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// GET /api/admin/mail/smtp/status — check if SMTP is configured
router.get("/admin/mail/smtp/status", requireAdmin, async (req, res): Promise<void> => {
  try {
    const cfg = await getSmtpConfig();
    if (!cfg) {
      res.json({ configured: false, message: "SMTP is not configured. Go to Config → Email (SMTP) to set it up." });
      return;
    }
    res.json({ configured: true, host: cfg.host, port: cfg.port, user: cfg.user, from: cfg.from });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// POST /api/admin/mail/smtp/test — send a test email via SMTP
router.post("/admin/mail/smtp/test", requireAdmin, async (req, res): Promise<void> => {
  try {
    const { to } = req.body;
    if (!to) { res.status(400).json({ error: "Recipient email (to) is required" }); return; }
    const cfg = await getSmtpConfig();
    if (!cfg) { res.status(400).json({ error: "SMTP is not configured", smtpMissing: true }); return; }
    const connErr = await testSmtpConnection(cfg);
    if (connErr) { res.status(400).json({ error: `SMTP connection failed: ${connErr}` }); return; }
    const { sendMail } = await import("../lib/mailService");
    const result = await sendMail({
      from: cfg.from,
      fromName: "Svify Admin",
      to,
      subject: "Svify SMTP Test",
      text: "If you receive this email, your SMTP configuration is working correctly.",
    });
    if (!result.ok) { res.status(500).json({ error: result.error }); return; }
    res.json({ ok: true, message: `Test email sent to ${to}` });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// POST /api/admin/mail/send — send announcement/promo to users
router.post("/admin/mail/send", requireAdmin, async (req, res): Promise<void> => {
  try {
    const { mailboxId, subject, bodyText, bodyHtml, recipientType, customEmails, specificUserIds } = req.body;
    if (!mailboxId || !subject || (!bodyText && !bodyHtml)) { res.status(400).json({ error: "mailboxId, subject and body are required" }); return; }
    const [mailbox] = await db.select().from(adminMailboxesTable).where(eq(adminMailboxesTable.id, mailboxId)).limit(1);
    if (!mailbox) { res.status(404).json({ error: "Mailbox not found" }); return; }
    let toAddresses: string[] = [];
    if (recipientType === "all") {
      toAddresses = (await db.select({ email: usersTable.email }).from(usersTable)).map(u => u.email).filter(Boolean) as string[];
    } else if (recipientType === "premium") {
      toAddresses = (await db.select({ email: usersTable.email }).from(usersTable).where(eq(usersTable.isPremium, true))).map(u => u.email).filter(Boolean) as string[];
    } else if (recipientType === "specific" && specificUserIds?.length) {
      const users = await db.select({ email: usersTable.email, id: usersTable.id }).from(usersTable);
      toAddresses = users.filter(u => specificUserIds.includes(u.id)).map(u => u.email).filter(Boolean) as string[];
    } else if (recipientType === "custom" && customEmails) {
      toAddresses = (customEmails as string).split(/[\n,;]+/).map((e: string) => e.trim()).filter(Boolean);
    }

    // ── Actually send via SMTP ──────────────────────────────────────────────
    const smtpResult = await sendBulkMail({
      mailbox: { address: mailbox.address, name: mailbox.name },
      toAddresses,
      subject,
      bodyText: bodyText || undefined,
      bodyHtml: bodyHtml || undefined,
    });

    // Record in DB
    const folder = (smtpResult.smtpMissing || smtpResult.failed > 0) ? "drafts" : "sent";
    const [record] = await db.insert(adminMailTable).values({
      id: uuid(), mailboxId, folder,
      fromAddress: mailbox.address, fromName: mailbox.name,
      toAddresses: JSON.stringify(toAddresses),
      subject, bodyText: bodyText || null, bodyHtml: bodyHtml || null,
      isRead: true, recipientType, recipientCount: toAddresses.length,
    }).returning();

    if (smtpResult.smtpMissing) {
      res.status(400).json({
        ok: false,
        smtpMissing: true,
        error: "SMTP is not configured — email was saved as a draft but not delivered. Go to Config → Email (SMTP) to set up your mail server.",
        record,
        recipientCount: toAddresses.length,
      });
      return;
    }

    if (!smtpResult.ok && smtpResult.error) {
      res.status(500).json({
        ok: false,
        error: `SMTP error: ${smtpResult.error}`,
        record,
        recipientCount: toAddresses.length,
      });
      return;
    }

    res.json({ ok: true, record, recipientCount: toAddresses.length, sent: smtpResult.sent });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// POST /api/admin/mail/draft
router.post("/admin/mail/draft", requireAdmin, async (req, res): Promise<void> => {
  try {
    const { mailboxId, subject, bodyText, bodyHtml, recipientType } = req.body;
    if (!mailboxId) { res.status(400).json({ error: "mailboxId required" }); return; }
    const [mailbox] = await db.select().from(adminMailboxesTable).where(eq(adminMailboxesTable.id, mailboxId)).limit(1);
    if (!mailbox) { res.status(404).json({ error: "Mailbox not found" }); return; }
    const [draft] = await db.insert(adminMailTable).values({
      id: uuid(), mailboxId, folder: "drafts",
      fromAddress: mailbox.address, fromName: mailbox.name,
      toAddresses: "[]", subject: subject || "(no subject)",
      bodyText: bodyText || null, bodyHtml: bodyHtml || null, isRead: true, recipientType,
    }).returning();
    res.json(draft);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// PATCH /api/admin/mail/messages/:id
router.patch("/admin/mail/messages/:id", requireAdmin, async (req, res): Promise<void> => {
  try {
    const { isRead, isStarred, folder } = req.body;
    const updates: any = {};
    if (isRead !== undefined) updates.isRead = isRead;
    if (isStarred !== undefined) updates.isStarred = isStarred;
    if (folder !== undefined) updates.folder = folder;
    if (!Object.keys(updates).length) { res.status(400).json({ error: "Nothing to update" }); return; }
    await db.update(adminMailTable).set(updates).where(eq(adminMailTable.id, req.params.id as string));
    const [msg] = await db.select().from(adminMailTable).where(eq(adminMailTable.id, req.params.id as string)).limit(1);
    res.json(msg);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// DELETE /api/admin/mail/messages/:id
router.delete("/admin/mail/messages/:id", requireAdmin, async (req, res): Promise<void> => {
  try {
    const [msg] = await db.select().from(adminMailTable).where(eq(adminMailTable.id, req.params.id as string)).limit(1);
    if (!msg) { res.status(404).json({ error: "Not found" }); return; }
    if (msg.folder === "trash") {
      await db.delete(adminMailTable).where(eq(adminMailTable.id, req.params.id as string));
    } else {
      await db.update(adminMailTable).set({ folder: "trash" }).where(eq(adminMailTable.id, req.params.id as string));
    }
    res.json({ ok: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// GET /api/admin/mail/users — for specific user targeting
router.get("/admin/mail/users", requireAdmin, async (req, res): Promise<void> => {
  try {
    const users = await db.select({
      id: usersTable.id, displayName: usersTable.displayName,
      username: usersTable.username, email: usersTable.email, isPremium: usersTable.isPremium,
    }).from(usersTable).orderBy(usersTable.displayName);
    res.json(users);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ── Email Templates ─────────────────────────────────────────────────────────

const TEMPLATE_DEFAULTS: Record<string, { subject: string; bodyText: string }> = {
  welcome: {
    subject: "Welcome to Svify, {{displayName}}!",
    bodyText: `Hi {{displayName}},

Welcome to Svify! Your account is ready to use.

You signed up with: {{email}}

Dive in and start discovering music you'll love.

— The Svify Team`,
  },
  password_reset: {
    subject: "Reset your Svify password",
    bodyText: `Hi {{displayName}},

We received a request to reset the password for your account ({{email}}).

Click the link below to reset your password (valid for 1 hour):
{{resetLink}}

If you didn't request this, you can safely ignore this email.

— The Svify Team`,
  },
};

const SYSTEM_TYPES = ["welcome", "password_reset"] as const;

// GET /api/admin/mail/templates
router.get("/admin/mail/templates", requireAdmin, async (req, res): Promise<void> => {
  try {
    const rows = await db.select().from(emailTemplatesTable);
    const systemResults = SYSTEM_TYPES.map(type => {
      const row = rows.find(r => r.type === type);
      const defaults = TEMPLATE_DEFAULTS[type];
      return row ?? { id: null, type, label: null, vars: null, mailboxId: null, isEnabled: false, subject: defaults.subject, bodyText: defaults.bodyText, updatedAt: null };
    });
    const customResults = rows.filter(r => !(SYSTEM_TYPES as readonly string[]).includes(r.type));
    res.json([...systemResults, ...customResults]);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// POST /api/admin/mail/templates
router.post("/admin/mail/templates", requireAdmin, async (req, res): Promise<void> => {
  try {
    const { type, label, vars, mailboxId, subject, bodyText, isEnabled } = req.body;
    if (!type?.trim()) { res.status(400).json({ error: "Template ID is required" }); return; }
    const slug = (type as string).trim().toLowerCase().replace(/[^a-z0-9_]/g, "_");
    if (!slug) { res.status(400).json({ error: "Template ID must contain valid characters" }); return; }
    if ((SYSTEM_TYPES as readonly string[]).includes(slug)) { res.status(409).json({ error: "Cannot create a template with a reserved ID" }); return; }
    const existing = await db.select({ id: emailTemplatesTable.id }).from(emailTemplatesTable).where(eq(emailTemplatesTable.type, slug)).limit(1);
    if (existing.length) { res.status(409).json({ error: "A template with this ID already exists" }); return; }
    const [row] = await db.insert(emailTemplatesTable).values({
      id: uuid(), type: slug,
      label: label?.trim() || null,
      vars: vars ? JSON.stringify(vars) : null,
      mailboxId: mailboxId || null,
      subject: subject ?? "", bodyText: bodyText ?? "",
      isEnabled: !!isEnabled,
    }).returning();
    res.json(row);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// PUT /api/admin/mail/templates/:type
router.put("/admin/mail/templates/:type", requireAdmin, async (req, res): Promise<void> => {
  try {
    const type = req.params.type as string;
    const { mailboxId, subject, bodyText, isEnabled, label, vars } = req.body;
    const existing = await db.select({ id: emailTemplatesTable.id }).from(emailTemplatesTable).where(eq(emailTemplatesTable.type, type)).limit(1);
    const updates: any = { mailboxId: mailboxId || null, subject, bodyText, isEnabled: !!isEnabled, updatedAt: new Date() };
    if (label !== undefined) updates.label = label?.trim() || null;
    if (vars !== undefined) updates.vars = vars ? JSON.stringify(vars) : null;
    if (existing.length) {
      await db.update(emailTemplatesTable).set(updates).where(eq(emailTemplatesTable.type, type));
    } else {
      await db.insert(emailTemplatesTable).values({ id: uuid(), type, ...updates });
    }
    const [row] = await db.select().from(emailTemplatesTable).where(eq(emailTemplatesTable.type, type)).limit(1);
    res.json(row);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// DELETE /api/admin/mail/templates/:type
router.delete("/admin/mail/templates/:type", requireAdmin, async (req, res): Promise<void> => {
  try {
    const type = req.params.type as string;
    if ((SYSTEM_TYPES as readonly string[]).includes(type)) { res.status(400).json({ error: "System templates cannot be deleted" }); return; }
    await db.delete(emailTemplatesTable).where(eq(emailTemplatesTable.type, type));
    res.json({ ok: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

export default router;
