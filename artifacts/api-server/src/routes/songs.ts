import { Router, type IRouter } from "express";
import { db, songsTable, artistsTable, albumsTable } from "@workspace/db";
import { eq, like, or } from "drizzle-orm";

const router: IRouter = Router();

router.get("/songs", async (req, res) => {
  try {
    const search = req.query.search as string | undefined;

    let query = db
      .select({
        id: songsTable.id,
        title: songsTable.title,
        artistId: songsTable.artistId,
        artistName: artistsTable.name,
        albumId: songsTable.albumId,
        albumTitle: albumsTable.title,
        coverUrl: songsTable.coverUrl,
        duration: songsTable.duration,
        liked: songsTable.liked,
        audioUrl: songsTable.audioUrl,
        lyrics: songsTable.lyrics,
      })
      .from(songsTable)
      .innerJoin(artistsTable, eq(songsTable.artistId, artistsTable.id))
      .innerJoin(albumsTable, eq(songsTable.albumId, albumsTable.id));

    const songs = search
      ? await query.where(like(songsTable.title, `%${search}%`))
      : await query;

    res.json(songs);
  } catch (err) {
    req.log.error({ err }, "Error fetching songs");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/songs/:id/like", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [song] = await db.select().from(songsTable).where(eq(songsTable.id, id));
    if (!song) {
      res.status(404).json({ error: "Song not found" });
      return;
    }
    const [updated] = await db
      .update(songsTable)
      .set({ liked: !song.liked })
      .where(eq(songsTable.id, id))
      .returning();
    res.json({ liked: updated.liked, songId: updated.id });
  } catch (err) {
    req.log.error({ err }, "Error toggling like");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
