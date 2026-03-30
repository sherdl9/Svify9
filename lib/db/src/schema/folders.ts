import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

export const foldersTable = sqliteTable("folders", {
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  userId: text("user_id"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export type Folder = typeof foldersTable.$inferSelect;
