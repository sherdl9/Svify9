import { create } from "zustand";

const STORAGE_KEY = "svify_private_session";
const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

interface StoredState {
  isPrivate: boolean;
  lastActivityAt: number | null;
}

interface PrivateSessionState extends StoredState {
  toggle: () => void;
  recordActivity: () => void;
  checkExpiry: () => void;
  disable: () => void;
}

function load(): StoredState {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return { isPrivate: false, lastActivityAt: null };
    const parsed: StoredState = JSON.parse(raw);
    // Auto-expire after 6 hours of inactivity
    if (parsed.isPrivate && parsed.lastActivityAt && Date.now() - parsed.lastActivityAt > SIX_HOURS_MS) {
      sessionStorage.removeItem(STORAGE_KEY);
      return { isPrivate: false, lastActivityAt: null };
    }
    return parsed;
  } catch {
    return { isPrivate: false, lastActivityAt: null };
  }
}

function save(state: StoredState) {
  if (state.isPrivate) {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } else {
    sessionStorage.removeItem(STORAGE_KEY);
  }
}

const initial = load();

export const usePrivateSessionStore = create<PrivateSessionState>((set, get) => ({
  isPrivate: initial.isPrivate,
  lastActivityAt: initial.lastActivityAt,

  toggle: () => {
    const next = !get().isPrivate;
    const state: StoredState = { isPrivate: next, lastActivityAt: next ? Date.now() : null };
    save(state);
    set(state);
  },

  disable: () => {
    const state: StoredState = { isPrivate: false, lastActivityAt: null };
    save(state);
    set(state);
  },

  recordActivity: () => {
    if (!get().isPrivate) return;
    const state: StoredState = { isPrivate: true, lastActivityAt: Date.now() };
    save(state);
    set(state);
  },

  checkExpiry: () => {
    const { isPrivate, lastActivityAt } = get();
    if (!isPrivate || !lastActivityAt) return;
    if (Date.now() - lastActivityAt > SIX_HOURS_MS) {
      const state: StoredState = { isPrivate: false, lastActivityAt: null };
      save(state);
      set(state);
    }
  },
}));
