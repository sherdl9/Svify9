import { create } from "zustand";
import type { JamState } from "@/hooks/useSocial";

interface JamStore {
  jamId: string | null;
  role: "host" | "guest" | null;
  jam: JamState | null;
  lastSetAt: number;
  setJam: (jam: JamState) => void;
  clearJam: () => void;
}

export const useJamStore = create<JamStore>((set) => ({
  jamId: null,
  role: null,
  jam: null,
  lastSetAt: 0,

  setJam: (jam) => set({ jam, jamId: jam.id, role: jam.role, lastSetAt: Date.now() }),
  clearJam: () => set({ jam: null, jamId: null, role: null, lastSetAt: 0 }),
}));
