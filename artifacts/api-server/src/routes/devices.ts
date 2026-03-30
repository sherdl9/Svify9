import { Router } from "express";

const router = Router();

interface DeviceInfo {
  id: string;
  userId: string;
  name: string;
  type: "phone" | "tablet" | "desktop";
  lastSeen: number;
}

type DeviceMessage =
  | { type: "TRANSFER"; song: unknown; progress: number; queue: unknown[]; fromId: string; fromName: string }
  | { type: "STOP" };

const registry = new Map<string, Map<string, DeviceInfo>>();
const pendingMessages = new Map<string, DeviceMessage>();

const STALE_MS = 15_000;

function pruneStale() {
  const now = Date.now();
  for (const [userId, devices] of registry) {
    for (const [deviceId, info] of devices) {
      if (now - info.lastSeen > STALE_MS) {
        devices.delete(deviceId);
        pendingMessages.delete(deviceId);
      }
    }
    if (devices.size === 0) registry.delete(userId);
  }
}

router.post("/devices/heartbeat", (req, res) => {
  const { userId, deviceId, name, type } = req.body as {
    userId?: string; deviceId?: string; name?: string; type?: string;
  };
  if (!userId || !deviceId) {
    res.status(400).json({ error: "userId and deviceId required" });
    return;
  }

  pruneStale();

  if (!registry.has(userId)) registry.set(userId, new Map());
  const userDevices = registry.get(userId)!;
  userDevices.set(deviceId, {
    id: deviceId,
    userId,
    name: name ?? "Browser",
    type: (type as DeviceInfo["type"]) ?? "desktop",
    lastSeen: Date.now(),
  });

  const others = Array.from(userDevices.values()).filter(d => d.id !== deviceId);
  res.json({ devices: others });
});

router.delete("/devices/:deviceId", (req, res) => {
  const { userId } = req.body as { userId?: string };
  const { deviceId } = req.params;
  if (userId && registry.has(userId)) {
    registry.get(userId)!.delete(deviceId);
  }
  pendingMessages.delete(deviceId);
  res.json({ ok: true });
});

router.post("/devices/:deviceId/transfer", (req, res) => {
  const { song, progress, queue, fromId, fromName, userId } = req.body as {
    song: unknown; progress: number; queue: unknown[];
    fromId: string; fromName: string; userId?: string;
  };
  const targetId = req.params.deviceId;

  pendingMessages.set(targetId, { type: "TRANSFER", song, progress, queue, fromId, fromName });

  if (userId && registry.has(userId)) {
    for (const [devId] of registry.get(userId)!) {
      if (devId !== targetId && devId !== fromId) {
        pendingMessages.set(devId, { type: "STOP" });
      }
    }
  }

  res.json({ ok: true });
});

router.get("/devices/:deviceId/messages", (req, res) => {
  const msg = pendingMessages.get(req.params.deviceId) ?? null;
  if (msg) pendingMessages.delete(req.params.deviceId);
  res.json(msg);
});

export default router;
