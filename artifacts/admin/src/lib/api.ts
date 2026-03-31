const TOKEN_KEY = "svify_admin_token";

export function getToken(): string {
  return localStorage.getItem(TOKEN_KEY) || "";
}

export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

export function adminHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = getToken();
  return {
    "Content-Type": "application/json",
    ...(token ? { "Authorization": `Bearer ${token}` } : {}),
    ...extra,
  };
}

const API = "/api";

export async function apiFetch(path: string, init?: RequestInit) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { ...adminHeaders(), ...(init?.headers as Record<string, string> || {}) },
  });
  if (res.status === 401) throw Object.assign(new Error("Unauthorized"), { status: 401 });
  return res;
}

export async function apiJSON(path: string, init?: RequestInit) {
  const res = await apiFetch(path, init);
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try { const d = await res.json(); msg = d.error || d.message || msg; } catch {}
    throw new Error(msg);
  }
  return res.json();
}

// ── Auth ───────────────────────────────────────────────────────────────────

export async function login(login: string, password: string) {
  const res = await fetch(`${API}/admin/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ login, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Login failed");
  return data;
}

export async function logout() {
  await apiFetch("/admin/auth/logout", { method: "POST" });
  clearToken();
}

export async function getMe() {
  const res = await apiFetch("/admin/auth/me");
  if (!res.ok) throw new Error("Unauthorized");
  return res.json();
}

export async function changePassword(currentPassword: string, newPassword: string) {
  const res = await apiFetch("/admin/auth/change-password", {
    method: "POST",
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to change password");
  return data;
}

export async function forgotPassword(login: string) {
  const res = await fetch(`${API}/admin/auth/forgot-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ login }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

export async function resetPassword(token: string, newPassword: string) {
  const res = await fetch(`${API}/admin/auth/reset-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, newPassword }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Reset failed");
  return data;
}

// ── Users ──────────────────────────────────────────────────────────────────

export async function getStats() {
  const res = await apiFetch("/admin/stats");
  if (!res.ok) throw new Error("Failed to fetch stats");
  return res.json();
}

export async function listUsers(params: { search?: string; page?: number; limit?: number } = {}) {
  const q = new URLSearchParams();
  if (params.search) q.set("search", params.search);
  if (params.page) q.set("page", String(params.page));
  if (params.limit) q.set("limit", String(params.limit));
  const res = await apiFetch(`/admin/users?${q}`);
  if (!res.ok) throw new Error("Failed to fetch users");
  return res.json();
}

export async function getUser(id: string) {
  const res = await apiFetch(`/admin/users/${id}`);
  if (!res.ok) throw new Error("Failed to fetch user");
  return res.json();
}

export async function getUserFriends(id: string) {
  const res = await apiFetch(`/admin/users/${id}/friends`);
  if (!res.ok) throw new Error("Failed to fetch user friends");
  return res.json();
}

export async function getUserActivity(id: string) {
  const res = await apiFetch(`/admin/users/${id}/activity`);
  if (!res.ok) throw new Error("Failed to fetch user activity");
  return res.json();
}

export async function getUserActivityChart(id: string, range: string) {
  const res = await apiFetch(`/admin/users/${id}/activity/chart?range=${range}`);
  if (!res.ok) throw new Error("Failed to fetch chart data");
  return res.json();
}

export async function updateUser(id: string, updates: Record<string, any>) {
  const res = await apiFetch(`/admin/users/${id}`, {
    method: "PATCH",
    body: JSON.stringify(updates),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to update user");
  return data;
}

export async function createUser(data: {
  displayName?: string;
  username?: string;
  email: string;
  password: string;
  role?: string;
  isPremium?: boolean;
  avatarUrl?: string;
}) {
  const res = await apiFetch("/admin/users", {
    method: "POST",
    body: JSON.stringify(data),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to create user");
  return json;
}

export async function deleteUser(id: string) {
  const res = await apiFetch(`/admin/users/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to delete user");
  return res.json();
}

export async function revokeUserSessions(id: string) {
  const res = await apiFetch(`/admin/users/${id}/sessions`, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to revoke sessions");
  return res.json();
}

export async function warnUser(id: string, reason: string) {
  const res = await apiFetch(`/admin/users/${id}/warn`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
  if (!res.ok) throw new Error("Failed to warn user");
  return res.json();
}

// ── Settings ───────────────────────────────────────────────────────────────

export async function getSettings() {
  const res = await apiFetch("/admin/settings");
  if (!res.ok) throw new Error("Failed to fetch settings");
  return res.json();
}

export async function updateSetting(key: string, value: string) {
  const res = await apiFetch(`/admin/settings/${encodeURIComponent(key)}`, {
    method: "PUT",
    body: JSON.stringify({ value }),
  });
  if (!res.ok) throw new Error("Failed to update setting");
  return res.json();
}

// ── Admin Log ──────────────────────────────────────────────────────────────

export async function getAdminLog(params: { page?: number; limit?: number } = {}) {
  const q = new URLSearchParams();
  if (params.page) q.set("page", String(params.page));
  if (params.limit) q.set("limit", String(params.limit));
  const res = await apiFetch(`/admin/log?${q}`);
  if (!res.ok) throw new Error("Failed to fetch admin log");
  return res.json();
}

// ── Admin Accounts ─────────────────────────────────────────────────────────

export async function listAdmins() {
  const res = await apiFetch("/admin/panel/admins");
  if (!res.ok) throw new Error("Failed to fetch admins");
  return res.json();
}

export async function createAdmin(data: { email: string; username: string; password: string; role: string; permissions: any }) {
  const res = await apiFetch("/admin/panel/admins", {
    method: "POST",
    body: JSON.stringify(data),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to create admin");
  return json;
}

export async function updateAdmin(id: string, data: Record<string, any>) {
  const res = await apiFetch(`/admin/panel/admins/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to update admin");
  return json;
}

export async function deleteAdmin(id: string) {
  const res = await apiFetch(`/admin/panel/admins/${id}`, { method: "DELETE" });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to delete admin");
  return json;
}

// ── Roles ──────────────────────────────────────────────────────────────────

export async function listRoles() {
  const res = await apiFetch("/admin/panel/roles");
  if (!res.ok) throw new Error("Failed to fetch roles");
  return res.json();
}

export async function createRole(data: { name: string; description?: string; color?: string; permissions: any }) {
  const res = await apiFetch("/admin/panel/roles", {
    method: "POST",
    body: JSON.stringify(data),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to create role");
  return json;
}

export async function updateRole(id: string, data: Record<string, any>) {
  const res = await apiFetch(`/admin/panel/roles/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to update role");
  return json;
}

export async function deleteRole(id: string) {
  const res = await apiFetch(`/admin/panel/roles/${id}`, { method: "DELETE" });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to delete role");
  return json;
}

// ── System ─────────────────────────────────────────────────────────────────

export async function getSystemStatus() {
  const res = await apiFetch("/admin/system/status");
  if (!res.ok) throw new Error("Failed to fetch system status");
  return res.json();
}

export async function restartServer() {
  const res = await apiFetch("/admin/system/restart", { method: "POST" });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to restart");
  return json;
}

export async function getSecret(): Promise<string> { return ""; }
