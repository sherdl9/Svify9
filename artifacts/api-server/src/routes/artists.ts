import { Router, type IRouter } from "express";
import { db, artistsTable, albumsTable, songsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router: IRouter = Router();

router.get("/artists", async (req, res) => {
  try {
    const artists = await db.select().from(artistsTable).orderBy(artistsTable.name);
    res.json(artists.map(a => ({
      id: a.id,
      name: a.name,
      avatarUrl: a.avatarUrl,
      monthlyListeners: a.monthlyListeners,
    })));
  } catch (err) {
    req.log.error({ err }, "Error fetching artists");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/artists/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [artist] = await db.select().from(artistsTable).where(eq(artistsTable.id, id));
    if (!artist) {
      res.status(404).json({ error: "Artist not found" });
      return;
    }

    const albums = await db
      .select()
      .from(albumsTable)
      .where(eq(albumsTable.artistId, id));

    const topSongs = await db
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
      .innerJoin(albumsTable, eq(songsTable.albumId, albumsTable.id))
      .where(eq(songsTable.artistId, id))
      .limit(10);

    res.json({
      id: artist.id,
      name: artist.name,
      avatarUrl: artist.avatarUrl,
      monthlyListeners: artist.monthlyListeners,
      bio: artist.bio,
      albums: albums.map(al => ({
        id: al.id,
        title: al.title,
        artistId: al.artistId,
        artistName: artist.name,
        coverUrl: al.coverUrl,
        releaseDate: al.releaseDate,
        songCount: 0,
      })),
      topSongs,
    });
  } catch (err) {
    req.log.error({ err }, "Error fetching artist");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
