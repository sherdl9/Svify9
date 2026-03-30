import { Router, type IRouter } from "express";
import { db, recentlyPlayedTable } from "@workspace/db";
import { eq, and, gte, lt } from "drizzle-orm";

const router: IRouter = Router();

function getUserId(req: any): string | null {
  return (req.headers["x-user-id"] as string) || null;
}

function startOfWeek(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay(); // 0=Sun, 1=Mon...
  const diff = (day === 0 ? -6 : 1 - day); // shift to Monday
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function formatDateRange(start: Date, end: Date): string {
  const opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
  return `${start.toLocaleDateString("en-GB", opts)} – ${end.toLocaleDateString("en-GB", opts)}`;
}

function aggregateSongs(rows: { songId: string | null; songTitle: string; artistName: string; coverUrl: string }[]) {
  const map = new Map<string, { songTitle: string; artistName: string; coverUrl: string; playCount: number }>();
  for (const r of rows) {
    const key = `${r.songTitle}|||${r.artistName}`;
    const existing = map.get(key);
    if (existing) {
      existing.playCount += 1;
    } else {
      map.set(key, { songTitle: r.songTitle, artistName: r.artistName, coverUrl: r.coverUrl, playCount: 1 });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.playCount - a.playCount);
}

// GET /api/stats/listening
router.get("/stats/listening", async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

    const now = new Date();
    const thisWeekStart = startOfWeek(now);
    const thisWeekEnd = addDays(thisWeekStart, 7);
    const lastWeekStart = addDays(thisWeekStart, -7);
    const lastWeekEnd = thisWeekStart;

    const [thisWeekRows, lastWeekRows, allRows] = await Promise.all([
      db.select().from(recentlyPlayedTable).where(
        and(
          eq(recentlyPlayedTable.userId, userId),
          gte(recentlyPlayedTable.playedAt, thisWeekStart),
          lt(recentlyPlayedTable.playedAt, thisWeekEnd),
        )
      ),
      db.select().from(recentlyPlayedTable).where(
        and(
          eq(recentlyPlayedTable.userId, userId),
          gte(recentlyPlayedTable.playedAt, lastWeekStart),
          lt(recentlyPlayedTable.playedAt, lastWeekEnd),
        )
      ),
      db.select().from(recentlyPlayedTable).where(eq(recentlyPlayedTable.userId, userId)),
    ]);

    const thisWeekSongs = aggregateSongs(thisWeekRows);
    const lastWeekSongs = aggregateSongs(lastWeekRows);
    const allTimeSongs = aggregateSongs(allRows);
    const topSong = allTimeSongs[0] ?? null;

    res.json({
      thisWeek: {
        songs: thisWeekSongs.slice(0, 10),
        dateRange: formatDateRange(thisWeekStart, addDays(thisWeekEnd, -1)),
      },
      lastWeek: {
        songs: lastWeekSongs.slice(0, 10),
        dateRange: formatDateRange(lastWeekStart, addDays(lastWeekEnd, -1)),
      },
      topSong,
    });
  } catch (err) {
    req.log.error({ err }, "Error fetching listening stats");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
