import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import { db, jamsTable, jamMembersTable, usersTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { randomUUID } from "crypto";
import { createReadStream, existsSync, unlinkSync, writeFileSync } from "fs";
import { join } from "path";
import { statSync } from "fs";

const router: IRouter = Router();

// ── SSE real-time broadcast ───────────────────────────────────────────────────
// Maps jamId → set of active SSE response objects
const sseClients = new Map<string, Set<Response>>();

function broadcastToJam(jamId: string, event: { type: string; data: unknown; sentAt?: number }) {
  const clients = sseClients.get(jamId);
  if (!clients || clients.size === 0) return;
  const payload = `data: ${JSON.stringify(event)}\n\n`;
  for (const res of clients) {
    try { res.write(payload); } catch {}
  }
}

function addSseClient(jamId: string, res: Response) {
  if (!sseClients.has(jamId)) sseClients.set(jamId, new Set());
  sseClients.get(jamId)!.add(res);
}

function removeSseClient(jamId: string, res: Response) {
  sseClients.get(jamId)?.delete(res);
  if (sseClients.get(jamId)?.size === 0) sseClients.delete(jamId);
}

function getUserId(req: any): string | null {
  return (req.headers["x-user-id"] as string) || (req.query?.userId as string) || null;
}

async function getJamWithMembers(jamId: string) {
  const [jam] = await db.select().from(jamsTable).where(eq(jamsTable.id, jamId)).limit(1);
  if (!jam) return null;

  const members = await db.select().from(jamMembersTable).where(eq(jamMembersTable.jamId, jamId));
  const memberUsers = await Promise.all(members.map(async m => {
    const [u] = await db.select().from(usersTable).where(eq(usersTable.id, m.userId)).limit(1);
    return u ? { id: u.id, displayName: u.displayName, avatarUrl: u.avatarUrl, joinedAt: m.joinedAt } : null;
  }));

  const [host] = await db.select().from(usersTable).where(eq(usersTable.id, jam.hostId)).limit(1);

  let currentSong = null;
  if (jam.currentSongData) {
    try { currentSong = JSON.parse(jam.currentSongData); } catch {}
  }

  return {
    ...jam,
    currentSong,
    host: host ? { id: host.id, displayName: host.displayName, avatarUrl: host.avatarUrl } : null,
    members: memberUsers.filter(Boolean),
  };
}

// POST /api/jams — create a new jam session
router.post("/jams", async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

    // End any existing active jam for this host
    await db.update(jamsTable).set({ status: "ended" }).where(
      and(eq(jamsTable.hostId, userId), eq(jamsTable.status, "active"))
    );

    const jamId = randomUUID();
    await db.insert(jamsTable).values({
      id: jamId,
      hostId: userId,
      status: "active",
      isPlaying: false,
      currentProgress: 0,
    });

    const jam = await getJamWithMembers(jamId);
    res.status(201).json(jam);
  } catch (err) {
    req.log.error({ err }, "Error creating jam");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/jams/current — get the caller's current active jam
router.get("/jams/current", async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

    // Check if hosting
    const [hostJam] = await db.select().from(jamsTable)
      .where(and(eq(jamsTable.hostId, userId), eq(jamsTable.status, "active")))
      .limit(1);

    if (hostJam) {
      const jam = await getJamWithMembers(hostJam.id);
      res.json({ ...jam, role: "host" });
      return;
    }

    // Check if member
    const [membership] = await db.select().from(jamMembersTable)
      .where(eq(jamMembersTable.userId, userId))
      .limit(1);

    if (membership) {
      const [jam] = await db.select().from(jamsTable)
        .where(and(eq(jamsTable.id, membership.jamId), eq(jamsTable.status, "active")))
        .limit(1);

      if (jam) {
        const full = await getJamWithMembers(jam.id);
        res.json({ ...full, role: "guest" });
        return;
      }
      // Membership is stale, clean it up
      await db.delete(jamMembersTable).where(eq(jamMembersTable.id, membership.id));
    }

    res.json(null);
  } catch (err) {
    req.log.error({ err }, "Error fetching current jam");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/jams/:id/events — SSE real-time stream for a jam
// Auth via ?userId= query param (EventSource doesn't support custom headers)
router.get("/jams/:id/events", async (req, res) => {
  const userId = getUserId(req);
  if (!userId) { res.status(401).end(); return; }

  const jamId = req.params.id;

  // Verify user is in this jam (host or member)
  const [jam] = await db.select().from(jamsTable)
    .where(and(eq(jamsTable.id, jamId), eq(jamsTable.status, "active")))
    .limit(1);
  if (!jam) { res.status(404).end(); return; }

  const isHost = jam.hostId === userId;
  const [membership] = isHost ? [null] : await db.select().from(jamMembersTable)
    .where(and(eq(jamMembersTable.jamId, jamId), eq(jamMembersTable.userId, userId)))
    .limit(1);

  if (!isHost && !membership) { res.status(403).end(); return; }

  // Set up SSE headers
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  // Send current state immediately so the client is in sync on connect
  const full = await getJamWithMembers(jamId);
  if (full) {
    res.write(`data: ${JSON.stringify({ type: "state", data: full, sentAt: Date.now() })}\n\n`);
  }

  // Register this connection
  addSseClient(jamId, res);

  // Keep-alive heartbeat every 15s
  const heartbeat = setInterval(() => {
    try { res.write(": ping\n\n"); } catch {}
  }, 15000);

  // Clean up when client disconnects
  req.on("close", () => {
    clearInterval(heartbeat);
    removeSseClient(jamId, res);
  });
});

// GET /api/jams/:id — get a specific jam
router.get("/jams/:id", async (req, res) => {
  try {
    const jam = await getJamWithMembers(req.params.id);
    if (!jam) { res.status(404).json({ error: "Jam not found" }); return; }
    res.json(jam);
  } catch (err) {
    req.log.error({ err }, "Error fetching jam");
    res.status(500).json({ error: "Internal server error" });
  }
});

// PUT /api/jams/:id/state — host updates playback state
router.put("/jams/:id/state", async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

    const [jam] = await db.select().from(jamsTable).where(eq(jamsTable.id, req.params.id)).limit(1);
    if (!jam || jam.hostId !== userId) { res.status(403).json({ error: "Not the host" }); return; }

    const { currentSong, currentProgress, isPlaying } = req.body;

    await db.update(jamsTable).set({
      currentSongData: currentSong ? JSON.stringify(currentSong) : jam.currentSongData,
      currentProgress: currentProgress ?? jam.currentProgress,
      isPlaying: isPlaying ?? jam.isPlaying,
      updatedAt: new Date(),
    }).where(eq(jamsTable.id, jam.id));

    // Broadcast real-time update to all SSE-connected clients for this jam
    const full = await getJamWithMembers(jam.id);
    if (full) {
      broadcastToJam(jam.id, { type: "state", data: full, sentAt: Date.now() });
    }

    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Error updating jam state");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/jams/:id/join — guest joins a jam
router.post("/jams/:id/join", async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

    const [jam] = await db.select().from(jamsTable)
      .where(and(eq(jamsTable.id, req.params.id), eq(jamsTable.status, "active")))
      .limit(1);
    if (!jam) { res.status(404).json({ error: "Jam not found or ended" }); return; }
    if (jam.hostId === userId) { res.status(400).json({ error: "You are the host" }); return; }

    // Remove from any other jam
    await db.delete(jamMembersTable).where(eq(jamMembersTable.userId, userId));

    const existing = await db.select().from(jamMembersTable)
      .where(and(eq(jamMembersTable.jamId, jam.id), eq(jamMembersTable.userId, userId)))
      .limit(1);

    if (!existing.length) {
      await db.insert(jamMembersTable).values({ jamId: jam.id, userId });
    }

    const full = await getJamWithMembers(jam.id);
    // Notify everyone in the jam that a new member joined
    broadcastToJam(jam.id, { type: "state", data: full, sentAt: Date.now() });
    res.json({ ...full, role: "guest" });
  } catch (err) {
    req.log.error({ err }, "Error joining jam");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/jams/:id/leave — leave or end jam
router.post("/jams/:id/leave", async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

    const [jam] = await db.select().from(jamsTable).where(eq(jamsTable.id, req.params.id)).limit(1);
    if (!jam) { res.status(404).json({ error: "Jam not found" }); return; }

    if (jam.hostId === userId) {
      // Host ends the jam — broadcast "ended" before cleaning up
      broadcastToJam(jam.id, { type: "ended", data: null, sentAt: Date.now() });
      const audioPath = join("/tmp", `jam-audio-${jam.id}.mp3`);
      if (existsSync(audioPath)) { try { unlinkSync(audioPath); } catch {} }
      await db.update(jamsTable).set({ status: "ended" }).where(eq(jamsTable.id, jam.id));
      await db.delete(jamMembersTable).where(eq(jamMembersTable.jamId, jam.id));
    } else {
      // Guest leaves — remove from members then broadcast updated state
      await db.delete(jamMembersTable)
        .where(and(eq(jamMembersTable.jamId, jam.id), eq(jamMembersTable.userId, userId)));
      const full = await getJamWithMembers(jam.id);
      if (full) broadcastToJam(jam.id, { type: "state", data: full, sentAt: Date.now() });
    }

    res.json({ ok: true });
  } catch (err) {
    req.log.error({ err }, "Error leaving jam");
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/jams/:id/audio — host uploads local song audio (raw binary body)
// Uses a manual body reader to avoid Express's JSON body-parser interfering
function readRawBody(req: Request, res: Response, next: NextFunction) {
  const chunks: Buffer[] = [];
  req.on("data", (chunk: Buffer) => chunks.push(chunk));
  req.on("end", () => {
    (req as any).rawBody = Buffer.concat(chunks);
    next();
  });
  req.on("error", next);
}

router.post("/jams/:id/audio", readRawBody, async (req: any, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

    const [jam] = await db.select().from(jamsTable).where(eq(jamsTable.id, req.params.id)).limit(1);
    if (!jam || jam.hostId !== userId) { res.status(403).json({ error: "Not the host" }); return; }
    if (jam.status !== "active") { res.status(400).json({ error: "Jam not active" }); return; }

    const buf: Buffer = req.rawBody;
    if (!buf || buf.length === 0) { res.status(400).json({ error: "Empty audio body" }); return; }

    // Save to /tmp — one file per jam, overwritten on new song
    const filePath = join("/tmp", `jam-audio-${jam.id}.mp3`);
    writeFileSync(filePath, buf);

    res.json({ audioUrl: `/api/jams/audio/${jam.id}` });
  } catch (err) {
    req.log.error({ err }, "Error uploading jam audio");
    res.status(500).json({ error: "Internal server error" });
  }
});

// --- Queue / Voting ---

interface QueueItem {
  id: string;
  songId: string;
  title: string;
  artistName: string;
  albumTitle?: string;
  coverUrl: string;
  duration?: number;
  audioUrl?: string;
  artistId?: string;
  albumId?: string;
  votes: number;
  votedBy: string[];
  addedBy: string;
  addedAt: string;
}

function parseQueue(data: string | null): QueueItem[] {
  if (!data) return [];
  try { return JSON.parse(data); } catch { return []; }
}

// GET /api/jams/:id/queue — get queue sorted by votes desc
router.get("/jams/:id/queue", async (req, res) => {
  try {
    const [jam] = await db.select().from(jamsTable).where(eq(jamsTable.id, req.params.id)).limit(1);
    if (!jam) { res.status(404).json({ error: "Jam not found" }); return; }
    const queue = parseQueue(jam.queueData).sort((a, b) => b.votes - a.votes);
    res.json(queue);
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/jams/:id/queue — add a song to the queue
router.post("/jams/:id/queue", async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

    const [jam] = await db.select().from(jamsTable)
      .where(and(eq(jamsTable.id, req.params.id), eq(jamsTable.status, "active")))
      .limit(1);
    if (!jam) { res.status(404).json({ error: "Jam not found or ended" }); return; }

    const { songId, title, artistName, albumTitle, coverUrl, duration, audioUrl, artistId, albumId } = req.body;
    if (!songId || !title) { res.status(400).json({ error: "songId and title required" }); return; }

    const queue = parseQueue(jam.queueData);

    // Prevent duplicates
    if (queue.find(q => q.songId === songId)) {
      res.status(409).json({ error: "Song already in queue" }); return;
    }

    const item: QueueItem = {
      id: randomUUID(),
      songId, title, artistName, albumTitle, coverUrl, duration, audioUrl, artistId, albumId,
      votes: 1,
      votedBy: [userId],
      addedBy: userId,
      addedAt: new Date().toISOString(),
    };

    queue.push(item);
    await db.update(jamsTable).set({ queueData: JSON.stringify(queue) }).where(eq(jamsTable.id, jam.id));
    res.status(201).json(item);
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// POST /api/jams/:id/queue/:itemId/vote — toggle vote for a queue item
router.post("/jams/:id/queue/:itemId/vote", async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

    const [jam] = await db.select().from(jamsTable)
      .where(and(eq(jamsTable.id, req.params.id), eq(jamsTable.status, "active")))
      .limit(1);
    if (!jam) { res.status(404).json({ error: "Jam not found or ended" }); return; }

    const queue = parseQueue(jam.queueData);
    const item = queue.find(q => q.id === req.params.itemId);
    if (!item) { res.status(404).json({ error: "Queue item not found" }); return; }

    const alreadyVoted = item.votedBy.includes(userId);
    if (alreadyVoted) {
      item.votedBy = item.votedBy.filter(id => id !== userId);
      item.votes = Math.max(0, item.votes - 1);
    } else {
      item.votedBy.push(userId);
      item.votes += 1;
    }

    await db.update(jamsTable).set({ queueData: JSON.stringify(queue) }).where(eq(jamsTable.id, jam.id));
    res.json({ ...item, voted: !alreadyVoted });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// DELETE /api/jams/:id/queue/:itemId — remove a song from the queue (host or adder only)
router.delete("/jams/:id/queue/:itemId", async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

    const [jam] = await db.select().from(jamsTable).where(eq(jamsTable.id, req.params.id)).limit(1);
    if (!jam) { res.status(404).json({ error: "Jam not found" }); return; }

    const queue = parseQueue(jam.queueData);
    const item = queue.find(q => q.id === req.params.itemId);
    if (!item) { res.status(404).json({ error: "Queue item not found" }); return; }

    if (item.addedBy !== userId && jam.hostId !== userId) {
      res.status(403).json({ error: "Not authorized" }); return;
    }

    const newQueue = queue.filter(q => q.id !== req.params.itemId);
    await db.update(jamsTable).set({ queueData: JSON.stringify(newQueue) }).where(eq(jamsTable.id, jam.id));
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/jams/audio/:jamId — serve temp audio file with range support
router.get("/jams/audio/:jamId", (req, res) => {
  const filePath = join("/tmp", `jam-audio-${req.params.jamId}.mp3`);
  if (!existsSync(filePath)) { res.status(404).json({ error: "Audio not found" }); return; }

  const stat = statSync(filePath);
  const fileSize = stat.size;
  const range = req.headers.range;

  if (range) {
    const parts = range.replace(/bytes=/, "").split("-");
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    const chunkSize = end - start + 1;

    res.writeHead(206, {
      "Content-Range": `bytes ${start}-${end}/${fileSize}`,
      "Accept-Ranges": "bytes",
      "Content-Length": chunkSize,
      "Content-Type": "audio/mpeg",
    });
    createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, {
      "Content-Length": fileSize,
      "Content-Type": "audio/mpeg",
      "Accept-Ranges": "bytes",
    });
    createReadStream(filePath).pipe(res);
  }
});

// POST /api/jams/:id/queue-audio/:songId — any Jam member uploads local song audio
router.post("/jams/:id/queue-audio/:songId", readRawBody, async (req: any, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }

    const [jam] = await db.select().from(jamsTable).where(eq(jamsTable.id, req.params.id)).limit(1);
    if (!jam || jam.status !== "active") { res.status(404).json({ error: "Jam not found or ended" }); return; }

    // Allow both the host and any active member to upload
    const isHost = jam.hostId === userId;
    if (!isHost) {
      const [membership] = await db.select().from(jamMembersTable)
        .where(and(eq(jamMembersTable.jamId, jam.id), eq(jamMembersTable.userId, userId)))
        .limit(1);
      if (!membership) { res.status(403).json({ error: "Not a Jam member" }); return; }
    }

    const buf: Buffer = req.rawBody;
    if (!buf || buf.length === 0) { res.status(400).json({ error: "Empty audio body" }); return; }

    const safeId = req.params.songId.replace(/[^a-zA-Z0-9-]/g, "_");
    const filePath = join("/tmp", `jam-qs-${jam.id}-${safeId}.mp3`);
    writeFileSync(filePath, buf);

    res.json({ audioUrl: `/api/jams/queue-audio/${jam.id}/${req.params.songId}` });
  } catch (err) {
    req.log.error({ err }, "Error uploading queue audio");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/jams/queue-audio/:jamId/:songId — serve queue song audio with range support
router.get("/jams/queue-audio/:jamId/:songId", (req, res) => {
  const safeId = req.params.songId.replace(/[^a-zA-Z0-9-]/g, "_");
  const filePath = join("/tmp", `jam-qs-${req.params.jamId}-${safeId}.mp3`);
  if (!existsSync(filePath)) { res.status(404).json({ error: "Audio not found" }); return; }

  const stat = statSync(filePath);
  const fileSize = stat.size;
  const range = req.headers.range;

  if (range) {
    const parts = range.replace(/bytes=/, "").split("-");
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      "Content-Range": `bytes ${start}-${end}/${fileSize}`,
      "Accept-Ranges": "bytes",
      "Content-Length": chunkSize,
      "Content-Type": "audio/mpeg",
    });
    createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, {
      "Content-Length": fileSize,
      "Content-Type": "audio/mpeg",
      "Accept-Ranges": "bytes",
    });
    createReadStream(filePath).pipe(res);
  }
});

export default router;
