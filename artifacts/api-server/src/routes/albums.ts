import { Router, type IRouter } from "express";
import { db, albumsTable, artistsTable, songsTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";

const router: IRouter = Router();

router.get("/albums", async (req, res) => {
  try {
    const albums = await db
      .select({
        id: albumsTable.id,
        title: albumsTable.title,
        artistId: albumsTable.artistId,
        artistName: artistsTable.name,
        coverUrl: albumsTable.coverUrl,
        releaseDate: albumsTable.releaseDate,
        songCount: sql<number>`count(${songsTable.id})`,
      })
      .from(albumsTable)
      .innerJoin(artistsTable, eq(albumsTable.artistId, artistsTable.id))
      .leftJoin(songsTable, eq(songsTable.albumId, albumsTable.id))
      .groupBy(albumsTable.id);

    res.json(albums);
  } catch (err) {
    req.log.error({ err }, "Error fetching albums");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/albums/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [album] = await db
      .select({
        id: albumsTable.id,
        title: albumsTable.title,
        artistId: albumsTable.artistId,
        artistName: artistsTable.name,
        coverUrl: albumsTable.coverUrl,
        releaseDate: albumsTable.releaseDate,
      })
      .from(albumsTable)
      .innerJoin(artistsTable, eq(albumsTable.artistId, artistsTable.id))
      .where(eq(albumsTable.id, id));

    if (!album) {
      res.status(404).json({ error: "Album not found" });
      return;
    }

    const songs = await db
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
      .where(eq(songsTable.albumId, id));

    res.json({ ...album, songCount: songs.length, songs });
  } catch (err) {
    req.log.error({ err }, "Error fetching album");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
