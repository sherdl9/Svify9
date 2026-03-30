import { db } from "@workspace/db";

async function migrate() {
  console.log("Adding lyrics column...");
  await (db as any).execute("ALTER TABLE songs ADD COLUMN IF NOT EXISTS lyrics text");
  console.log("Done!");
  process.exit(0);
}

migrate().catch(e => {
  console.error(e.message);
  process.exit(1);
});
