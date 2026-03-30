import { useEffect, useRef, useState, useCallback } from "react";
import { usePlayerStore } from "@/store/usePlayerStore";
import { useAuthStore } from "@/store/useAuthStore";
import type { PlayableSong } from "@/store/usePlayerStore";
import { toast } from "sonner";

const CHANNEL_NAME = "svify-devices";
const HEARTBEAT_MS = 5_000;
const POLL_MSG_MS = 3_000;
const STALE_MS = 9_000;
const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

function detectDeviceType(): "phone" | "tablet" | "desktop" {
  const ua = navigator.userAgent;
  if (/tablet|ipad/i.test(ua)) return "tablet";
  if (/mobile|android|iphone|ipod/i.test(ua)) return "phone";
  return "desktop";
}

function getDeviceName(): string {
  const ua = navigator.userAgent;
  const type = detectDeviceType();
  if (type === "phone") {
    if (/iphone/i.test(ua)) return "iPhone";
    if (/android/i.test(ua)) return "Android Phone";
    return "Mobile";
  }
  if (type === "tablet") {
    if (/ipad/i.test(ua)) return "iPad";
    return "Tablet";
  }
  if (/edg\//i.test(ua)) return "Edge";
  if (/firefox/i.test(ua)) return "Firefox";
  if (/chrome/i.test(ua)) return "Chrome";
  if (/safari/i.test(ua)) return "Safari";
  return "Browser";
}

function getTabId(): string {
  let id = sessionStorage.getItem("svify_tab_id");
  if (!id) {
    id = crypto.randomUUID?.() ?? Math.random().toString(36).slice(2);
    sessionStorage.setItem("svify_tab_id", id);
  }
  return id;
}

export interface Device {
  id: string;
  name: string;
  type: "phone" | "tablet" | "desktop";
  isThisDevice: boolean;
  isRemote?: boolean;
}

type BroadcastMsg =
  | { type: "HELLO"; deviceId: string; name: string; deviceType: string }
  | { type: "PING_ALL"; fromId: string }
  | { type: "PONG"; deviceId: string; name: string; deviceType: string }
  | { type: "HEARTBEAT"; deviceId: string }
  | { type: "GOODBYE"; deviceId: string }
  | { type: "TRANSFER"; toDeviceId: string; song: PlayableSong | null; progress: number; queue: PlayableSong[] }
  | { type: "STOP_ALL"; exceptDeviceId: string };

export function useDeviceManager() {
  const myId = useRef(getTabId());
  const myName = useRef(getDeviceName());
  const myType = useRef(detectDeviceType());
  const channelRef = useRef<BroadcastChannel | null>(null);
  const lastSeenRef = useRef<Map<string, number>>(new Map());
  const [localDevices, setLocalDevices] = useState<Map<string, Device>>(new Map());
  const [remoteDevices, setRemoteDevices] = useState<Map<string, Device>>(new Map());
  const launchNotifiedRef = useRef(false);

  const userId = useAuthStore(s => s.user?.id ?? null);

  const broadcast = useCallback((msg: BroadcastMsg) => {
    channelRef.current?.postMessage(msg);
  }, []);

  const transferTo = useCallback((targetId: string) => {
    const { currentSong, progress, queue } = usePlayerStore.getState();

    const isRemote = remoteDevices.has(targetId);

    if (isRemote && userId) {
      fetch(`${BASE}/api/devices/${targetId}/transfer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          song: currentSong,
          progress,
          queue,
          fromId: myId.current,
          fromName: myName.current,
          userId,
        }),
      }).catch(() => {});
    } else {
      broadcast({
        type: "TRANSFER",
        toDeviceId: targetId,
        song: currentSong,
        progress,
        queue,
      });
    }

    broadcast({ type: "STOP_ALL", exceptDeviceId: targetId });

    const state = usePlayerStore.getState();
    if (state.isPlaying) state.togglePlayPause();
  }, [broadcast, remoteDevices, userId]);

  const pingDevices = useCallback(() => {
    broadcast({ type: "PING_ALL", fromId: myId.current });
  }, [broadcast]);

  useEffect(() => {
    const channel = new BroadcastChannel(CHANNEL_NAME);
    channelRef.current = channel;

    channel.onmessage = (ev: MessageEvent<BroadcastMsg>) => {
      const msg = ev.data;

      if (msg.type === "HELLO" || msg.type === "PONG") {
        if (msg.deviceId === myId.current) return;
        lastSeenRef.current.set(msg.deviceId, Date.now());
        setLocalDevices(prev => {
          const next = new Map(prev);
          next.set(msg.deviceId, {
            id: msg.deviceId,
            name: msg.name,
            type: msg.deviceType as Device["type"],
            isThisDevice: false,
          });
          return next;
        });
        if (msg.type === "HELLO") {
          broadcast({ type: "PONG", deviceId: myId.current, name: myName.current, deviceType: myType.current });
        }
      }

      if (msg.type === "PING_ALL") {
        if (msg.fromId === myId.current) return;
        broadcast({ type: "PONG", deviceId: myId.current, name: myName.current, deviceType: myType.current });
      }

      if (msg.type === "HEARTBEAT") {
        if (msg.deviceId === myId.current) return;
        lastSeenRef.current.set(msg.deviceId, Date.now());
      }

      if (msg.type === "GOODBYE") {
        lastSeenRef.current.delete(msg.deviceId);
        setLocalDevices(prev => {
          const next = new Map(prev);
          next.delete(msg.deviceId);
          return next;
        });
      }

      if (msg.type === "TRANSFER" && msg.toDeviceId === myId.current) {
        if (!msg.song) return;
        usePlayerStore.getState().playSong(msg.song, msg.queue);
        if (msg.progress > 1) {
          setTimeout(() => {
            window.dispatchEvent(new CustomEvent("svify:seek", { detail: { time: msg.progress } }));
          }, 600);
        }
      }

      if (msg.type === "STOP_ALL" && msg.exceptDeviceId !== myId.current) {
        const state = usePlayerStore.getState();
        if (state.isPlaying) state.togglePlayPause();
      }
    };

    broadcast({ type: "HELLO", deviceId: myId.current, name: myName.current, deviceType: myType.current });

    const heartbeat = setInterval(() => {
      broadcast({ type: "HEARTBEAT", deviceId: myId.current });
    }, HEARTBEAT_MS);

    const staleCleaner = setInterval(() => {
      const now = Date.now();
      setLocalDevices(prev => {
        const next = new Map(prev);
        for (const [id] of next) {
          if (now - (lastSeenRef.current.get(id) ?? 0) > STALE_MS) next.delete(id);
        }
        return next;
      });
    }, 5000);

    return () => {
      broadcast({ type: "GOODBYE", deviceId: myId.current });
      channel.close();
      clearInterval(heartbeat);
      clearInterval(staleCleaner);
    };
  }, [broadcast]);

  useEffect(() => {
    if (!userId) return;

    const sendHeartbeat = async () => {
      try {
        const res = await fetch(`${BASE}/api/devices/heartbeat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId,
            deviceId: myId.current,
            name: myName.current,
            type: myType.current,
          }),
        });
        if (!res.ok) return;
        const data = await res.json() as { devices: Array<{ id: string; name: string; type: Device["type"] }> };
        const others = data.devices;

        setRemoteDevices(() => {
          const next = new Map<string, Device>();
          for (const d of others) {
            next.set(d.id, { id: d.id, name: d.name, type: d.type, isThisDevice: false, isRemote: true });
          }
          return next;
        });

        if (!launchNotifiedRef.current && others.length > 0) {
          launchNotifiedRef.current = true;
          const names = others.map(d => d.name).join(", ");
          toast(`Also open on: ${names}`, {
            description: "You can transfer playback from the Connect to a device button",
            duration: 6000,
          });
        }
      } catch {}
    };

    sendHeartbeat();
    const interval = setInterval(sendHeartbeat, HEARTBEAT_MS);

    const pollMessages = setInterval(async () => {
      try {
        const res = await fetch(`${BASE}/api/devices/${myId.current}/messages`);
        if (!res.ok) return;
        const msg = await res.json() as { type?: string; song?: unknown; queue?: unknown[]; progress?: number; fromName?: string } | null;
        if (!msg) return;

        if (msg.type === "STOP") {
          const state = usePlayerStore.getState();
          if (state.isPlaying) state.togglePlayPause();
          return;
        }

        if (msg.type === "TRANSFER" && msg.song) {
          usePlayerStore.getState().playSong(msg.song as PlayableSong, (msg.queue ?? []) as PlayableSong[]);
          if ((msg.progress ?? 0) > 1) {
            setTimeout(() => {
              window.dispatchEvent(new CustomEvent("svify:seek", { detail: { time: msg.progress } }));
            }, 600);
          }
          toast(`Playback transferred from ${msg.fromName ?? "another device"}`);
        }
      } catch {}
    }, POLL_MSG_MS);

    const handleUnload = () => {
      navigator.sendBeacon(
        `${BASE}/api/devices/${myId.current}`,
        JSON.stringify({ userId }),
      );
    };
    window.addEventListener("beforeunload", handleUnload);

    return () => {
      clearInterval(interval);
      clearInterval(pollMessages);
      window.removeEventListener("beforeunload", handleUnload);
      fetch(`${BASE}/api/devices/${myId.current}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      }).catch(() => {});
    };
  }, [userId]);

  const thisDevice: Device = {
    id: myId.current,
    name: myName.current,
    type: myType.current,
    isThisDevice: true,
  };

  const mergedOthers = new Map<string, Device>([...localDevices, ...remoteDevices]);

  return {
    thisDevice,
    otherDevices: Array.from(mergedOthers.values()),
    transferTo,
    pingDevices,
    myId: myId.current,
  };
}
