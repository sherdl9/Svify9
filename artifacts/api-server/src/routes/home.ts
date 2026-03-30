import { Router, type IRouter } from "express";
import { db, playlistsTable, playlistSongsTable, songsTable, artistsTable, albumsTable } from "@workspace/db";
import { eq, sql, desc, isNull, or, and, like } from "drizzle-orm";

const router: IRouter = Router();

router.get("/home", async (req, res) => {
  try {
    const userId = req.headers["x-user-id"] as string | undefined;

    // Only show system playlists (userId IS NULL) or the requesting user's own playlists
    const playlistVisibility = userId
      ? or(isNull(playlistsTable.userId), eq(playlistsTable.userId, userId))
      : isNull(playlistsTable.userId);

    const featuredPlaylists = await db
      .select({
        id: playlistsTable.id,
        name: playlistsTable.name,
        coverUrl: playlistsTable.coverUrl,
        description: playlistsTable.description,
        isPublic: playlistsTable.isPublic,
        songCount: sql<number>`count(${playlistSongsTable.id})`,
      })
      .from(playlistsTable)
      .leftJoin(playlistSongsTable, eq(playlistSongsTable.playlistId, playlistsTable.id))
      .where(playlistVisibility)
      .groupBy(playlistsTable.id)
      .limit(6);

    const madeForYou = await db
      .select({
        id: playlistsTable.id,
        name: playlistsTable.name,
        coverUrl: playlistsTable.coverUrl,
        description: playlistsTable.description,
        isPublic: playlistsTable.isPublic,
        songCount: sql<number>`count(${playlistSongsTable.id})`,
      })
      .from(playlistsTable)
      .leftJoin(playlistSongsTable, eq(playlistSongsTable.playlistId, playlistsTable.id))
      .where(playlistVisibility)
      .groupBy(playlistsTable.id)
      .limit(8)
      .offset(6);

    const recentlyPlayed = await db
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
      })
      .from(songsTable)
      .innerJoin(artistsTable, eq(songsTable.artistId, artistsTable.id))
      .innerJoin(albumsTable, eq(songsTable.albumId, albumsTable.id))
      .limit(10);

    const topArtists = await db
      .select({
        id: artistsTable.id,
        name: artistsTable.name,
        avatarUrl: artistsTable.avatarUrl,
        monthlyListeners: artistsTable.monthlyListeners,
      })
      .from(artistsTable)
      .orderBy(desc(artistsTable.monthlyListeners))
      .limit(8);

    const newReleases = await db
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
      .groupBy(albumsTable.id)
      .orderBy(desc(albumsTable.releaseDate))
      .limit(6);

    res.json({ featuredPlaylists, recentlyPlayed, madeForYou, topArtists, newReleases });
  } catch (err) {
    req.log.error({ err }, "Error fetching home data");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/search", async (req, res) => {
  try {
    const q = req.query.q as string;
    if (!q) {
      res.json({ songs: [], artists: [], albums: [], playlists: [] });
      return;
    }

    const pattern = `%${q}%`;
    const userId = req.headers["x-user-id"] as string | undefined;
    const playlistVisibility = userId
      ? or(isNull(playlistsTable.userId), eq(playlistsTable.userId, userId))
      : isNull(playlistsTable.userId);

    const [songs, artists, albums, playlists] = await Promise.all([
      db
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
        })
        .from(songsTable)
        .innerJoin(artistsTable, eq(songsTable.artistId, artistsTable.id))
        .innerJoin(albumsTable, eq(songsTable.albumId, albumsTable.id))
        .where(like(songsTable.title, pattern))
        .limit(20),

      db
        .select({
          id: artistsTable.id,
          name: artistsTable.name,
          avatarUrl: artistsTable.avatarUrl,
          monthlyListeners: artistsTable.monthlyListeners,
        })
        .from(artistsTable)
        .where(like(artistsTable.name, pattern))
        .limit(10),

      db
        .select({
          id: albumsTable.id,
          title: albumsTable.title,
          artistId: albumsTable.artistId,
          artistName: artistsTable.name,
          coverUrl: albumsTable.coverUrl,
          releaseDate: albumsTable.releaseDate,
          songCount: sql<number>`0`,
        })
        .from(albumsTable)
        .innerJoin(artistsTable, eq(albumsTable.artistId, artistsTable.id))
        .where(like(albumsTable.title, pattern))
        .limit(10),

      db
        .select({
          id: playlistsTable.id,
          name: playlistsTable.name,
          coverUrl: playlistsTable.coverUrl,
          description: playlistsTable.description,
          isPublic: playlistsTable.isPublic,
          songCount: sql<number>`0`,
        })
        .from(playlistsTable)
        .where(and(like(playlistsTable.name, pattern), playlistVisibility))
        .limit(10),
    ]);

    res.json({ songs, artists, albums, playlists });
  } catch (err) {
    req.log.error({ err }, "Error searching");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
