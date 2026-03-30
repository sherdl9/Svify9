import { create } from "zustand";

type CreateType = "playlist" | "folder" | null;

interface MobileCreateStore {
  sheetOpen: boolean;
  nameScreenOpen: boolean;
  createType: CreateType;
  openSheet: () => void;
  closeSheet: () => void;
  openNameScreen: (type: "playlist" | "folder") => void;
  closeNameScreen: () => void;
  reset: () => void;
}

export const useMobileCreateStore = create<MobileCreateStore>((set) => ({
  sheetOpen: false,
  nameScreenOpen: false,
  createType: null,
  openSheet: () => set({ sheetOpen: true, nameScreenOpen: false }),
  closeSheet: () => set({ sheetOpen: false }),
  openNameScreen: (type) => set({ sheetOpen: false, nameScreenOpen: true, createType: type }),
  closeNameScreen: () => set({ nameScreenOpen: false, createType: null }),
  reset: () => set({ sheetOpen: false, nameScreenOpen: false, createType: null }),
}));
