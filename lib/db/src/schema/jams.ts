import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";

export const jamsTable = sqliteTable("jams", {
  id: text("id").primaryKey(),
  hostId: text("host_id").notNull(),
  currentSongData: text("current_song_data"),
  currentProgress: real("current_progress").default(0),
  isPlaying: integer("is_playing", { mode: "boolean" }).default(false),
  status: text("status").notNull().default("active"),
  queueData: text("queue_data"),
  updatedAt: integer("updated_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const jamMembersTable = sqliteTable("jam_members", {
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  jamId: text("jam_id").notNull(),
  userId: text("user_id").notNull(),
  joinedAt: integer("joined_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export type Jam = typeof jamsTable.$inferSelect;
export type JamMember = typeof jamMembersTable.$inferSelect;
