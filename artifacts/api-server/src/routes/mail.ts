import { Router, type IRouter } from "express";
import { db, adminMailboxesTable, adminMailTable, usersTable } from "@workspace/db";
import { eq, desc, and, count } from "drizzle-orm";
import { requireAdmin } from "../middleware/requireAdmin";

const router: IRouter = Router();

function uuid() {
  return crypto.randomUUID();
}

// GET /api/admin/mail/mailboxes
router.get("/admin/mail/mailboxes", requireAdmin, async (req, res) => {
  try {
    const mailboxes = await db.select().from(adminMailboxesTable).orderBy(adminMailboxesTable.createdAt);
    const withCounts = await Promise.all(mailboxes.map(async mb => {
      const [{ unread }] = await db
        .select({ unread: count() })
        .from(adminMailTable)
        .where(and(eq(adminMailTable.mailboxId, mb.id), eq(adminMailTable.isRead, false), eq(adminMailTable.folder, "inbox")));
      return { ...mb, unreadCount: unread };
    }));
    res.json(withCounts);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/mail/mailboxes
router.post("/admin/mail/mailboxes", requireAdmin, async (req, res) => {
  try {
    const { name, address, description } = req.body;
    if (!name || !address) return res.status(400).json({ error: "name and address are required" });
    const existing = await db.select().from(adminMailboxesTable).where(eq(adminMailboxesTable.address, address)).limit(1);
    if (existing.length) return res.status(409).json({ error: "Address already in use" });
    const [mb] = await db.insert(adminMailboxesTable).values({ id: uuid(), name, address, description }).returning();
    res.json(mb);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/admin/mail/mailboxes/:id
router.delete("/admin/mail/mailboxes/:id", requireAdmin, async (req, res) => {
  try {
    await db.delete(adminMailTable).where(eq(adminMailTable.mailboxId, req.params.id));
    await db.delete(adminMailboxesTable).where(eq(adminMailboxesTable.id, req.params.id));
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/admin/mail/messages?mailboxId=&folder=
router.get("/admin/mail/messages", requireAdmin, async (req, res) => {
  try {
    const { mailboxId, folder = "inbox" } = req.query as { mailboxId?: string; folder?: string };
    if (!mailboxId) return res.status(400).json({ error: "mailboxId required" });
    const msgs = await db
      .select()
      .from(adminMailTable)
      .where(and(eq(adminMailTable.mailboxId, mailboxId), eq(adminMailTable.folder, folder)))
      .orderBy(desc(adminMailTable.createdAt));
    res.json(msgs);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/admin/mail/messages/:id  — also marks as read
router.get("/admin/mail/messages/:id", requireAdmin, async (req, res) => {
  try {
    const [msg] = await db.select().from(adminMailTable).where(eq(adminMailTable.id, req.params.id)).limit(1);
    if (!msg) return res.status(404).json({ error: "Not found" });
    if (!msg.isRead) {
      await db.update(adminMailTable).set({ isRead: true }).where(eq(adminMailTable.id, req.params.id));
    }
    res.json({ ...msg, isRead: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/mail/send — send announcement/promo to users
router.post("/admin/mail/send", requireAdmin, async (req, res) => {
  try {
    const { mailboxId, subject, bodyText, bodyHtml, recipientType, customEmails, specificUserIds } = req.body;
    if (!mailboxId || !subject || (!bodyText && !bodyHtml)) {
      return res.status(400).json({ error: "mailboxId, subject and body are required" });
    }

    const [mailbox] = await db.select().from(adminMailboxesTable).where(eq(adminMailboxesTable.id, mailboxId)).limit(1);
    if (!mailbox) return res.status(404).json({ error: "Mailbox not found" });

    let toAddresses: string[] = [];
    let recipientCount = 0;

    if (recipientType === "all") {
      const users = await db.select({ email: usersTable.email }).from(usersTable);
      toAddresses = users.map(u => u.email).filter(Boolean);
    } else if (recipientType === "premium") {
      const users = await db.select({ email: usersTable.email }).from(usersTable).where(eq(usersTable.isPremium, true));
      toAddresses = users.map(u => u.email).filter(Boolean);
    } else if (recipientType === "specific" && specificUserIds?.length) {
      const users = await db.select({ email: usersTable.email, id: usersTable.id }).from(usersTable);
      toAddresses = users.filter(u => specificUserIds.includes(u.id)).map(u => u.email).filter(Boolean);
    } else if (recipientType === "custom" && customEmails) {
      toAddresses = customEmails.split(/[\n,;]+/).map((e: string) => e.trim()).filter(Boolean);
    }

    recipientCount = toAddresses.length;

    const [sent] = await db.insert(adminMailTable).values({
      id: uuid(),
      mailboxId,
      folder: "sent",
      fromAddress: mailbox.address,
      fromName: mailbox.name,
      toAddresses: JSON.stringify(toAddresses),
      subject,
      bodyText: bodyText || null,
      bodyHtml: bodyHtml || null,
      isRead: true,
      recipientType,
      recipientCount,
    }).returning();

    res.json({ ok: true, sent, recipientCount });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/mail/draft
router.post("/admin/mail/draft", requireAdmin, async (req, res) => {
  try {
    const { mailboxId, subject, bodyText, bodyHtml, recipientType, customEmails } = req.body;
    if (!mailboxId) return res.status(400).json({ error: "mailboxId required" });
    const [mailbox] = await db.select().from(adminMailboxesTable).where(eq(adminMailboxesTable.id, mailboxId)).limit(1);
    if (!mailbox) return res.status(404).json({ error: "Mailbox not found" });

    const [draft] = await db.insert(adminMailTable).values({
      id: uuid(),
      mailboxId,
      folder: "drafts",
      fromAddress: mailbox.address,
      fromName: mailbox.name,
      toAddresses: JSON.stringify([]),
      subject: subject || "(no subject)",
      bodyText: bodyText || null,
      bodyHtml: bodyHtml || null,
      isRead: true,
      recipientType,
    }).returning();
    res.json(draft);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/admin/mail/messages/:id
router.patch("/admin/mail/messages/:id", requireAdmin, async (req, res) => {
  try {
    const { isRead, isStarred, folder } = req.body;
    const updates: any = {};
    if (isRead !== undefined) updates.isRead = isRead;
    if (isStarred !== undefined) updates.isStarred = isStarred;
    if (folder !== undefined) updates.folder = folder;
    if (!Object.keys(updates).length) return res.status(400).json({ error: "Nothing to update" });
    await db.update(adminMailTable).set(updates).where(eq(adminMailTable.id, req.params.id));
    const [msg] = await db.select().from(adminMailTable).where(eq(adminMailTable.id, req.params.id)).limit(1);
    res.json(msg);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/admin/mail/messages/:id
router.delete("/admin/mail/messages/:id", requireAdmin, async (req, res) => {
  try {
    const [msg] = await db.select().from(adminMailTable).where(eq(adminMailTable.id, req.params.id)).limit(1);
    if (!msg) return res.status(404).json({ error: "Not found" });
    if (msg.folder === "trash") {
      await db.delete(adminMailTable).where(eq(adminMailTable.id, req.params.id));
    } else {
      await db.update(adminMailTable).set({ folder: "trash" }).where(eq(adminMailTable.id, req.params.id));
    }
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/admin/mail/users — for specific user targeting
router.get("/admin/mail/users", requireAdmin, async (req, res) => {
  try {
    const users = await db.select({
      id: usersTable.id,
      displayName: usersTable.displayName,
      username: usersTable.username,
      email: usersTable.email,
      isPremium: usersTable.isPremium,
    }).from(usersTable).orderBy(usersTable.displayName);
    res.json(users);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
