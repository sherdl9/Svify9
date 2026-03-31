import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

export const adminMailboxesTable = sqliteTable("admin_mailboxes", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  address: text("address").notNull().unique(),
  description: text("description"),
  passwordHash: text("password_hash"),
  storageLimitMb: integer("storage_limit_mb").notNull().default(500),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const adminMailTable = sqliteTable("admin_mail", {
  id: text("id").primaryKey(),
  mailboxId: text("mailbox_id").notNull(),
  folder: text("folder").notNull().default("inbox"),
  fromAddress: text("from_address").notNull(),
  fromName: text("from_name"),
  toAddresses: text("to_addresses").notNull().default("[]"),
  subject: text("subject").notNull().default("(no subject)"),
  bodyHtml: text("body_html"),
  bodyText: text("body_text"),
  isRead: integer("is_read", { mode: "boolean" }).notNull().default(false),
  isStarred: integer("is_starred", { mode: "boolean" }).notNull().default(false),
  recipientType: text("recipient_type"),
  recipientCount: integer("recipient_count").default(0),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const emailTemplatesTable = sqliteTable("email_templates", {
  id: text("id").primaryKey(),
  type: text("type").notNull().unique(),
  label: text("label"),
  vars: text("vars"),
  mailboxId: text("mailbox_id"),
  subject: text("subject").notNull().default(""),
  bodyText: text("body_text").notNull().default(""),
  isEnabled: integer("is_enabled", { mode: "boolean" }).notNull().default(false),
  updatedAt: integer("updated_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});
