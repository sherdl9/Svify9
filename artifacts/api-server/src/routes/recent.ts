import { Router, type IRouter } from "express";
import { db, recentlyPlayedTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";

const router: IRouter = Router();

function getUserId(req: any): string | null {
  return (req.headers["x-user-id"] as string) || null;
}

// POST /api/recent — record a song play
router.post("/recent", async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

    const { songId, songTitle, artistName, coverUrl, duration } = req.body;
    if (!songTitle) { res.status(400).json({ error: "songTitle required" }); return; }

    await db.insert(recentlyPlayedTable).values({
      userId,
      songId: songId ?? null,
      songTitle,
      artistName: artistName ?? "",
      coverUrl: coverUrl ?? "",
      duration: String(duration ?? 0),
    });

    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Error recording recent play");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/recent — get recent plays for current user
router.get("/recent", async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

    const rows = await db
      .select()
      .from(recentlyPlayedTable)
      .where(eq(recentlyPlayedTable.userId, userId))
      .orderBy(desc(recentlyPlayedTable.playedAt))
      .limit(200);

    res.json(rows);
  } catch (err) {
    req.log.error({ err }, "Error fetching recent plays");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
