import { drizzle } from "drizzle-orm/better-sqlite3";
import Database from "better-sqlite3";
import path from "path";
import * as schema from "./schema";

const dbPath = process.env.SQLITE_PATH || path.join(process.cwd(), "svify.db");

const sqlite = new Database(dbPath);
sqlite.pragma("journal_mode = DELETE");
sqlite.pragma("foreign_keys = ON");

export const db = drizzle(sqlite, { schema });

export * from "./schema";
