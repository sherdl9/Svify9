import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

export const friendshipsTable = sqliteTable("friendships", {
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  requesterId: text("requester_id").notNull(),
  receiverId: text("receiver_id").notNull(),
  status: text("status").notNull().default("pending"),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export type Friendship = typeof friendshipsTable.$inferSelect;
