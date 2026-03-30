import { Router, type IRouter } from "express";
import { db, foldersTable, playlistsTable, playlistSongsTable } from "@workspace/db";
import { eq, sql, isNull, and, or } from "drizzle-orm";

const router: IRouter = Router();

router.get("/folders", async (req, res) => {
  try {
    const userId = req.headers["x-user-id"] as string | undefined;

    const whereClause = userId
      ? eq(foldersTable.userId, userId)
      : isNull(foldersTable.userId);

    const folders = await db
      .select()
      .from(foldersTable)
      .where(whereClause)
      .orderBy(sql`${foldersTable.createdAt} DESC`);

    const foldersWithPlaylists = await Promise.all(
      folders.map(async (folder) => {
        const playlistWhere = userId
          ? and(eq(playlistsTable.folderId, folder.id), or(eq(playlistsTable.userId, userId), isNull(playlistsTable.userId)))
          : and(eq(playlistsTable.folderId, folder.id), isNull(playlistsTable.userId));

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
          .where(playlistWhere)
          .groupBy(playlistsTable.id);

        return { ...folder, playlists };
      })
    );

    res.json(foldersWithPlaylists);
  } catch (err) {
    req.log.error({ err }, "Error fetching folders");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/folders", async (req, res) => {
  try {
    const userId = req.headers["x-user-id"] as string | undefined;
    const { name } = req.body as { name: string };
    const [folder] = await db
      .insert(foldersTable)
      .values({ name, userId: userId ?? null })
      .returning();
    res.status(201).json({ ...folder, playlists: [] });
  } catch (err) {
    req.log.error({ err }, "Error creating folder");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/folders/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const userId = req.headers["x-user-id"] as string | undefined;
    const { name } = req.body as { name: string };

    const whereClause = userId
      ? and(eq(foldersTable.id, id), or(eq(foldersTable.userId, userId), isNull(foldersTable.userId)))
      : eq(foldersTable.id, id);

    const [folder] = await db.update(foldersTable).set({ name }).where(whereClause).returning();
    if (!folder) { res.status(404).json({ error: "Folder not found" }); return; }
    res.json(folder);
  } catch (err) {
    req.log.error({ err }, "Error renaming folder");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/folders/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const userId = req.headers["x-user-id"] as string | undefined;

    const whereClause = userId
      ? and(eq(foldersTable.id, id), or(eq(foldersTable.userId, userId), isNull(foldersTable.userId)))
      : eq(foldersTable.id, id);

    await db.update(playlistsTable).set({ folderId: null }).where(eq(playlistsTable.folderId, id));
    await db.delete(foldersTable).where(whereClause);
    res.status(204).end();
  } catch (err) {
    req.log.error({ err }, "Error deleting folder");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/playlists/:id/folder", async (req, res) => {
  try {
    const playlistId = parseInt(req.params.id);
    const { folderId } = req.body as { folderId: number | null };
    await db.update(playlistsTable).set({ folderId: folderId ?? null }).where(eq(playlistsTable.id, playlistId));
    res.json({ playlistId, folderId });
  } catch (err) {
    req.log.error({ err }, "Error updating playlist folder");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
