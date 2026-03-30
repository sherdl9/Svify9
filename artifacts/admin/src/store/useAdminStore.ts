import { create } from "zustand";
import { getToken, setToken, clearToken, getMe } from "@/lib/api";

interface AdminAccount {
  id: string;
  email: string;
  username: string;
  role: string;
  permissions: string | null;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string | null;
}

interface AdminState {
  isAuthenticated: boolean;
  admin: AdminAccount | null;
  loading: boolean;
  login: (token: string, admin: AdminAccount) => void;
  logout: () => void;
  refresh: () => Promise<void>;
}

export const useAdminStore = create<AdminState>((set) => ({
  isAuthenticated: !!getToken(),
  admin: null,
  loading: !!getToken(),

  login: (token, admin) => {
    setToken(token);
    set({ isAuthenticated: true, admin, loading: false });
  },

  logout: () => {
    clearToken();
    set({ isAuthenticated: false, admin: null, loading: false });
  },

  refresh: async () => {
    const token = getToken();
    if (!token) { set({ isAuthenticated: false, admin: null, loading: false }); return; }
    try {
      const data = await getMe();
      set({ isAuthenticated: true, admin: data.admin, loading: false });
    } catch {
      clearToken();
      set({ isAuthenticated: false, admin: null, loading: false });
    }
  },
}));
