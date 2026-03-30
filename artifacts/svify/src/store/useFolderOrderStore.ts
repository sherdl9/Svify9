import { create } from "zustand";
import { arrayMove } from "@dnd-kit/sortable";

interface FolderOrderStore {
  orderedIds: number[];
  initFromServer: (ids: number[]) => void;
  reorder: (activeId: number, overId: number) => void;
}

export const useFolderOrderStore = create<FolderOrderStore>((set, get) => ({
  orderedIds: [],
  initFromServer: (ids) => {
    set({ orderedIds: ids });
  },
  reorder: (activeId, overId) => {
    const { orderedIds } = get();
    const oldIndex = orderedIds.indexOf(activeId);
    const newIndex = orderedIds.indexOf(overId);
    if (oldIndex !== -1 && newIndex !== -1) {
      set({ orderedIds: arrayMove(orderedIds, oldIndex, newIndex) });
    }
  },
}));
