#!/usr/bin/env node
/**
 * dump.mjs — regenerates svify.sql from the live SQLite database.
 * Run directly:  node lib/db/dump.mjs
 * Or via pnpm:   pnpm --filter @workspace/db run dump
 */

import Database from "better-sqlite3";
import { writeFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.SQLITE_PATH ?? resolve(__dirname, "../../svify.db");
const outPath = resolve(__dirname, "../../svify.sql");

const db = new Database(dbPath, { readonly: true });

const lines = [];
lines.push("-- Svify Database Dump");
lines.push(`-- Generated: ${new Date().toISOString()}`);
lines.push("-- SQLite 3");
lines.push("");
lines.push("PRAGMA foreign_keys = OFF;");
lines.push("BEGIN TRANSACTION;");

const tables = db
  .prepare("SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
  .all();

for (const { name, sql } of tables) {
  lines.push("");
  lines.push(`-- Table: ${name}`);
  lines.push(`DROP TABLE IF EXISTS "${name}";`);
  lines.push(sql + ";");

  const rows = db.prepare(`SELECT * FROM "${name}"`).all();
  if (rows.length > 0) {
    const cols = Object.keys(rows[0]);
    const colList = cols.map(c => `"${c}"`).join(", ");
    for (const row of rows) {
      const vals = cols.map(c => {
        const v = row[c];
        if (v === null) return "NULL";
        if (typeof v === "number") return String(v);
        return `'${String(v).replace(/'/g, "''")}'`;
      }).join(", ");
      lines.push(`INSERT INTO "${name}" (${colList}) VALUES (${vals});`);
    }
  }
}

const indexes = db
  .prepare("SELECT sql FROM sqlite_master WHERE type='index' AND name NOT LIKE 'sqlite_%' ORDER BY name")
  .all();

if (indexes.length > 0) {
  lines.push("");
  lines.push("-- Indexes");
  for (const { sql } of indexes) {
    if (sql) lines.push(sql + ";");
  }
}

lines.push("");
lines.push("COMMIT;");
lines.push("PRAGMA foreign_keys = ON;");
lines.push("");

db.close();

writeFileSync(outPath, lines.join("\n"), "utf8");
console.log(`svify.sql updated (${lines.length} lines) — ${new Date().toLocaleTimeString()}`);
