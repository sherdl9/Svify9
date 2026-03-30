import { sqliteTable, integer, text } from "drizzle-orm/sqlite-core";

export const recentlyPlayedTable = sqliteTable("recently_played", {
  id: integer("id", { mode: "number" }).primaryKey({ autoIncrement: true }),
  userId: text("user_id").notNull(),
  songId: text("song_id"),
  songTitle: text("song_title").notNull(),
  artistName: text("artist_name").notNull().default(""),
  coverUrl: text("cover_url").notNull().default(""),
  duration: text("duration").notNull().default("0"),
  playedAt: integer("played_at", { mode: "timestamp" }).$defaultFn(() => new Date()).notNull(),
});

export type RecentlyPlayed = typeof recentlyPlayedTable.$inferSelect;
