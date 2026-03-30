import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

export const adminAccountsTable = sqliteTable("admin_accounts", {
  id: text("id").primaryKey(),
  email: text("email").unique().notNull(),
  username: text("username").unique().notNull(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("admin"),
  permissions: text("permissions"),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
  lastLoginAt: integer("last_login_at", { mode: "timestamp" }),
  lastLoginIp: text("last_login_ip"),
  resetToken: text("reset_token"),
  resetTokenExpiresAt: integer("reset_token_expires_at", { mode: "timestamp" }),
  customRoleId: text("custom_role_id"),
  createdByAdminId: text("created_by_admin_id"),
});

export type AdminAccount = typeof adminAccountsTable.$inferSelect;
