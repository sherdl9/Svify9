import type { Request, Response, NextFunction } from "express";
import { db, adminAccountsTable, adminSessionsTable } from "@workspace/db";
import { eq, and, gt } from "drizzle-orm";

const ADMIN_SECRET = process.env.ADMIN_SECRET || "svify-admin-secret-change-me";

export async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  // 1. Legacy x-admin-secret header (backward compat)
  const secret = req.headers["x-admin-secret"] as string | undefined;
  if (secret && secret === ADMIN_SECRET) { next(); return; }

  // 2. New admin session Bearer token
  const authHeader = (req.headers.authorization || "").trim();
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (token) {
    try {
      const now = new Date();
      const [session] = await db.select()
        .from(adminSessionsTable)
        .where(and(eq(adminSessionsTable.id, token), gt(adminSessionsTable.expiresAt, now)))
        .limit(1);
      if (session) {
        const [admin] = await db.select().from(adminAccountsTable)
          .where(eq(adminAccountsTable.id, session.adminId)).limit(1);
        if (admin?.isActive) { (req as any).adminUser = admin; next(); return; }
      }
    } catch {
      // fall through to 401
    }
  }

  res.status(401).json({ error: "Unauthorized" });
}
