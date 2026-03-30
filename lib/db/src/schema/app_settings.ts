import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

export const appSettingsTable = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull().default(""),
  updatedAt: integer("updated_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export type AppSetting = typeof appSettingsTable.$inferSelect;
