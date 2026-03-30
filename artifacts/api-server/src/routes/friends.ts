import { Router, type IRouter } from "express";
import { db, usersTable, friendshipsTable, jamsTable, jamMembersTable } from "@workspace/db";
import { eq, or, and, sql } from "drizzle-orm";

const router: IRouter = Router();

function getUserId(req: any): string | null {
  return (req.headers["x-user-id"] as string) || null;
}

// GET /api/friends — list accepted friends with online + jam status
router.get("/friends", async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

    const accepted = await db
      .select()
      .from(friendshipsTable)
      .where(
        and(
          or(eq(friendshipsTable.requesterId, userId), eq(friendshipsTable.receiverId, userId)),
          eq(friendshipsTable.status, "accepted"),
        )
      );

    const friendIds = accepted.map(f => f.requesterId === userId ? f.receiverId : f.requesterId);
    if (!friendIds.length) { res.json([]); return; }

    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);

    const friends = await Promise.all(friendIds.map(async (fid) => {
      const [user] = await db.select().from(usersTable).where(eq(usersTable.id, fid)).limit(1);
      if (!user) return null;

      const isOnline = user.lastSeenAt ? user.lastSeenAt > fiveMinAgo : false;

      // Check if they're in an active jam as host or member
      const [hostJam] = await db.select().from(jamsTable)
        .where(and(eq(jamsTable.hostId, fid), eq(jamsTable.status, "active")))
        .limit(1);

      let activeJam = hostJam ?? null;
      let jamId: string | null = hostJam?.id ?? null;

      if (!hostJam) {
        const [membership] = await db.select().from(jamMembersTable)
          .where(eq(jamMembersTable.userId, fid))
          .limit(1);
        if (membership) {
          const [memberJam] = await db.select().from(jamsTable)
            .where(and(eq(jamsTable.id, membership.jamId), eq(jamsTable.status, "active")))
            .limit(1);
          if (memberJam) {
            jamId = memberJam.id;
            activeJam = memberJam;
          }
        }
      }

      // 1st priority: song from the active jam (covers host and members)
      // 2nd priority: last known song stored on the user row (solo playback)
      let currentSong = null;
      const songDataStr = activeJam?.currentSongData ?? user.currentSongData;
      if (songDataStr) {
        try { currentSong = JSON.parse(songDataStr); } catch {}
      }

      return {
        id: user.id,
        displayName: user.displayName,
        username: user.username,
        avatarUrl: user.avatarUrl,
        isOnline,
        jamId,
        currentSong,
      };
    }));

    res.json(friends.filter(Boolean));
  } catch (err) {
    req.log.error({ err }, "Error fetching friends");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/friends/requests — incoming pending requests
router.get("/friends/requests", async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

    const requests = await db
      .select()
      .from(friendshipsTable)
      .where(and(eq(friendshipsTable.receiverId, userId), eq(friendshipsTable.status, "pending")));

    const enriched = await Promise.all(requests.map(async (r) => {
      const [requester] = await db.select().from(usersTable).where(eq(usersTable.id, r.requesterId)).limit(1);
      return { ...r, requester };
    }));

    res.json(enriched);
  } catch (err) {
    req.log.error({ err }, "Error fetching friend requests");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/friends/send — send friend request
router.post("/friends/send", async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

    const { receiverId } = req.body;
    if (!receiverId) { res.status(400).json({ error: "receiverId required" }); return; }
    if (receiverId === userId) { res.status(400).json({ error: "Cannot add yourself" }); return; }

    // Check if friendship already exists
    const existing = await db
      .select()
      .from(friendshipsTable)
      .where(
        or(
          and(eq(friendshipsTable.requesterId, userId), eq(friendshipsTable.receiverId, receiverId)),
          and(eq(friendshipsTable.requesterId, receiverId), eq(friendshipsTable.receiverId, userId)),
        )
      )
      .limit(1);

    if (existing.length) {
      res.status(409).json({ error: "Friend request already exists", status: existing[0].status });
      return;
    }

    const [friendship] = await db
      .insert(friendshipsTable)
      .values({ requesterId: userId, receiverId, status: "pending" })
      .returning();

    res.status(201).json(friendship);
  } catch (err) {
    req.log.error({ err }, "Error sending friend request");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/friends/request/:id/accept
router.post("/friends/request/:id/accept", async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }
    const id = parseInt(req.params.id);

    const [updated] = await db
      .update(friendshipsTable)
      .set({ status: "accepted" })
      .where(and(eq(friendshipsTable.id, id), eq(friendshipsTable.receiverId, userId)))
      .returning();

    if (!updated) { res.status(404).json({ error: "Request not found" }); return; }
    res.json(updated);
  } catch (err) {
    req.log.error({ err }, "Error accepting friend request");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/friends/request/:id/reject  (also used by requester to cancel)
router.post("/friends/request/:id/reject", async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }
    const id = parseInt(req.params.id);

    // Allow either the receiver (rejecting) or the requester (cancelling) to delete
    await db
      .delete(friendshipsTable)
      .where(
        and(
          eq(friendshipsTable.id, id),
          or(
            eq(friendshipsTable.receiverId, userId),
            eq(friendshipsTable.requesterId, userId),
          ),
        )
      );

    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Error rejecting friend request");
    res.status(500).json({ error: "Internal server error" });
  }
});

// DELETE /api/friends/:friendId — remove friend
router.delete("/friends/:friendId", async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }
    const friendId = req.params.friendId;

    await db
      .delete(friendshipsTable)
      .where(
        or(
          and(eq(friendshipsTable.requesterId, userId), eq(friendshipsTable.receiverId, friendId)),
          and(eq(friendshipsTable.requesterId, friendId), eq(friendshipsTable.receiverId, userId)),
        )
      );

    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Error removing friend");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
