import { Router, type IRouter } from "express";
import { db, playlistsTable, playlistSongsTable, songsTable, artistsTable, albumsTable } from "@workspace/db";
import { eq, sql, and, isNull, or, inArray } from "drizzle-orm";

const router: IRouter = Router();

router.get("/playlists", async (req, res) => {
  try {
    const userId = req.headers["x-user-id"] as string | undefined;

    const whereClause = userId
      ? eq(playlistsTable.userId, userId)
      : isNull(playlistsTable.userId);

    const playlists = await db
      .select({
        id: playlistsTable.id,
        name: playlistsTable.name,
        coverUrl: playlistsTable.coverUrl,
        description: playlistsTable.description,
        isPublic: playlistsTable.isPublic,
        folderId: playlistsTable.folderId,
        userId: playlistsTable.userId,
        songCount: sql<number>`count(${playlistSongsTable.id})`,
      })
      .from(playlistsTable)
      .leftJoin(playlistSongsTable, eq(playlistSongsTable.playlistId, playlistsTable.id))
      .where(whereClause)
      .groupBy(playlistsTable.id)
      .orderBy(sql`${playlistsTable.createdAt} DESC`);

    res.json(playlists);
  } catch (err) {
    req.log.error({ err }, "Error fetching playlists");
    res.status(500).json({ error: "Internal server error" });
  }
});

const DEFAULT_COVER = "/playlist-default-cover.jpg";

router.post("/playlists", async (req, res) => {
  try {
    const userId = req.headers["x-user-id"] as string | undefined;
    const { name, description, isPublic, folderId } = req.body;
    const [playlist] = await db
      .insert(playlistsTable)
      .values({
        name,
        description: description || "",
        coverUrl: DEFAULT_COVER,
        isPublic: isPublic ?? true,
        folderId: folderId ?? null,
        userId: userId ?? null,
      })
      .returning();
    res.status(201).json({ ...playlist, songCount: 0 });
  } catch (err) {
    req.log.error({ err }, "Error creating playlist");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/playlists/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const userId = req.headers["x-user-id"] as string | undefined;
    const { name, description, coverUrl, isPublic } = req.body;

    const whereClause = userId
      ? and(eq(playlistsTable.id, id), or(eq(playlistsTable.userId, userId), isNull(playlistsTable.userId)))
      : eq(playlistsTable.id, id);

    const [updated] = await db
      .update(playlistsTable)
      .set({
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
        ...(coverUrl !== undefined && { coverUrl }),
        ...(isPublic !== undefined && { isPublic }),
      })
      .where(whereClause)
      .returning();
    if (!updated) {
      res.status(404).json({ error: "Playlist not found" });
      return;
    }
    res.json(updated);
  } catch (err) {
    req.log.error({ err }, "Error updating playlist");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/playlists/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const [playlist] = await db.select().from(playlistsTable).where(eq(playlistsTable.id, id));
    if (!playlist) {
      res.status(404).json({ error: "Playlist not found" });
      return;
    }

    const playlistSongRows = await db
      .select({ songId: playlistSongsTable.songId })
      .from(playlistSongsTable)
      .where(eq(playlistSongsTable.playlistId, id))
      .orderBy(playlistSongsTable.position);

    const songIds = playlistSongRows.map(r => r.songId);

    const songs = songIds.length > 0
      ? await db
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
          .where(inArray(songsTable.id, songIds))
      : [];

    res.json({ ...playlist, songCount: songs.length, songs });
  } catch (err) {
    req.log.error({ err }, "Error fetching playlist");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/playlists/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const userId = req.headers["x-user-id"] as string | undefined;

    const whereClause = userId
      ? and(eq(playlistsTable.id, id), or(eq(playlistsTable.userId, userId), isNull(playlistsTable.userId)))
      : eq(playlistsTable.id, id);

    await db.delete(playlistSongsTable).where(eq(playlistSongsTable.playlistId, id));
    await db.delete(playlistsTable).where(whereClause);
    res.status(204).end();
  } catch (err) {
    req.log.error({ err }, "Error deleting playlist");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/playlists/:id/songs", async (req, res) => {
  try {
    const playlistId = parseInt(req.params.id);
    const { songId } = req.body as { songId: number };

    const existing = await db
      .select()
      .from(playlistSongsTable)
      .where(eq(playlistSongsTable.playlistId, playlistId));

    const alreadyAdded = existing.some(r => r.songId === songId);
    if (alreadyAdded) {
      res.status(200).json({ message: "Song already in playlist" });
      return;
    }

    const position = existing.length;
    await db.insert(playlistSongsTable).values({ playlistId, songId, position });
    res.status(201).json({ message: "Song added" });
  } catch (err) {
    req.log.error({ err }, "Error adding song to playlist");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/playlists/:id/songs/:songId", async (req, res) => {
  try {
    const playlistId = parseInt(req.params.id);
    const songId = parseInt(req.params.songId);
    await db
      .delete(playlistSongsTable)
      .where(
        sql`${playlistSongsTable.playlistId} = ${playlistId} AND ${playlistSongsTable.songId} = ${songId}`
      );
    res.status(204).end();
  } catch (err) {
    req.log.error({ err }, "Error removing song from playlist");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
