import bcrypt from "bcryptjs";
import { db, adminAccountsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

export async function bootstrapMasterAdmin() {
  try {
    const [existing] = await db
      .select({ id: adminAccountsTable.id })
      .from(adminAccountsTable)
      .where(eq(adminAccountsTable.role, "master"))
      .limit(1);

    if (existing) return;

    const { v4: uuid } = await import("uuid");
    const id = uuid();

    const email = process.env.ADMIN_MASTER_EMAIL || "admin@svify.local";
    const username = process.env.ADMIN_MASTER_USERNAME || "svifyadmin";
    const password = process.env.ADMIN_MASTER_PASSWORD || "SvifyAdmin123!";

    const passwordHash = await bcrypt.hash(password, 12);

    await db.insert(adminAccountsTable).values({
      id,
      email,
      username,
      passwordHash,
      role: "master",
      permissions: JSON.stringify({
        users: ["read", "write", "delete"],
        settings: ["read", "write"],
        database: ["export", "import"],
        admins: ["read", "write", "delete"],
        system: ["read", "restart", "logs"],
        logs: ["read"],
        interface: ["read", "write"],
      }),
      isActive: true,
    });

    console.log(`\n╔══════════════════════════════════════════════╗`);
    console.log(`║        SVIFY ADMIN — MASTER ACCOUNT          ║`);
    console.log(`╠══════════════════════════════════════════════╣`);
    console.log(`║  Username : ${username.padEnd(32)}║`);
    console.log(`║  Password : ${password.padEnd(32)}║`);
    console.log(`║  Email    : ${email.padEnd(32)}║`);
    console.log(`╚══════════════════════════════════════════════╝`);
    console.log(`  Change these via ADMIN_MASTER_* env vars\n`);
  } catch (err) {
    console.error("Failed to bootstrap master admin:", err);
  }
}
