import { useEffect, useState, useCallback } from "react";
import { Link, useLocation } from "wouter";
import { listUsers, createUser } from "@/lib/api";
import {
  Search, Crown, ChevronLeft, ChevronRight, User, RefreshCw,
  Plus, X, Eye, EyeOff, AlertTriangle, CheckCircle2, MailX
} from "lucide-react";

interface UserRow {
  id: string;
  email: string;
  displayName: string;
  username: string;
  avatarUrl: string;
  role: string;
  isPremium: boolean;
  status: string;
  emailVerified: boolean;
  warnCount: number;
  lastIp: string | null;
  lastSeenAt: string | null;
  createdAt: string | null;
}

function Badge({ label, type }: { label: string; type: "success" | "warning" | "danger" | "neutral" | "info" }) {
  const cls = {
    success: "bg-emerald-500/15 text-emerald-400 border-emerald-500/25",
    warning: "bg-yellow-500/15 text-yellow-400 border-yellow-500/25",
    danger: "bg-red-500/15 text-red-400 border-red-500/25",
    neutral: "bg-white/5 text-slate-400 border-white/10",
    info: "bg-blue-500/15 text-blue-400 border-blue-500/25",
  }[type];
  return <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${cls}`}>{label}</span>;
}

function accountAge(dateStr: string | null): string {
  if (!dateStr) return "—";
  const diff = Date.now() - new Date(dateStr).getTime();
  const days = Math.floor(diff / 86400000);
  if (days < 1) return "today";
  if (days === 1) return "1 day ago";
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30.44);
  if (months < 12) return `${months} month${months !== 1 ? "s" : ""} ago`;
  const years = Math.floor(months / 12);
  return `${years} year${years !== 1 ? "s" : ""} ago`;
}

const EMPTY_FORM = { displayName: "", username: "", email: "", password: "", role: "user", isPremium: false };

export default function UsersPage() {
  const [, navigate] = useLocation();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);

  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await listUsers({ search: debouncedSearch, page, limit: 20 });
      setUsers(data.users);
      setTotal(data.total);
      setPages(data.pages);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, page]);

  useEffect(() => { load(); }, [load]);

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setCreateError("");
    setShowPassword(false);
    setShowCreate(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setCreateError("");
    try {
      const newUser = await createUser({
        displayName: form.displayName || undefined,
        username: form.username || undefined,
        email: form.email,
        password: form.password,
        role: form.role,
        isPremium: form.isPremium,
      });
      setShowCreate(false);
      navigate(`/users/${newUser.id}`);
    } catch (e: any) {
      setCreateError(e.message);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-white">Users</h1>
          <p className="text-sm text-slate-400 mt-0.5">{total.toLocaleString()} total</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={openCreate} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-pink-600 hover:bg-pink-500 text-white text-sm transition">
            <Plus className="w-3.5 h-3.5" />
            New User
          </button>
          <button onClick={load} disabled={loading} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-sm text-slate-300 transition">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
        <input
          type="search"
          value={search}
          onChange={e => { setSearch(e.target.value); setPage(1); }}
          placeholder="Search by email, name, or username…"
          className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg pl-9 pr-4 py-2.5 text-sm outline-none focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/30 transition"
        />
      </div>

      {error && <div className="bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg px-4 py-3 text-sm mb-4">{error}</div>}

      <div className="bg-[#111] border border-white/5 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/5 text-xs text-slate-500 uppercase tracking-wide">
                <th className="text-left px-4 py-3">User</th>
                <th className="text-left px-4 py-3 hidden md:table-cell">Email</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-left px-4 py-3 hidden lg:table-cell">Role</th>
                <th className="text-left px-4 py-3 hidden lg:table-cell">Last IP</th>
                <th className="text-left px-4 py-3">Joined</th>
              </tr>
            </thead>
            <tbody>
              {loading && !users.length ? (
                [...Array(8)].map((_, i) => (
                  <tr key={i} className="border-b border-white/5">
                    <td colSpan={6} className="px-4 py-3">
                      <div className="h-4 bg-white/5 rounded animate-pulse w-full" />
                    </td>
                  </tr>
                ))
              ) : users.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">No users found</td></tr>
              ) : (
                users.map(u => (
                  <tr key={u.id} className="border-b border-white/5 hover:bg-white/[0.02] transition-colors">
                    {/* User cell — display name + clickable @username */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        {u.avatarUrl ? (
                          <img src={u.avatarUrl} alt="" className="w-8 h-8 rounded-full object-cover flex-shrink-0" />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center flex-shrink-0">
                            <User className="w-4 h-4 text-slate-400" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-medium text-white truncate">{u.displayName}</p>
                          <Link
                            href={`/users/${u.id}`}
                            className="text-xs text-emerald-400 hover:text-emerald-300 transition-colors truncate block"
                          >
                            @{u.username || "—"}
                          </Link>
                        </div>
                      </div>
                    </td>

                    {/* Email */}
                    <td className="px-4 py-3 text-slate-400 hidden md:table-cell max-w-[180px]">
                      <span className="truncate block">{u.email}</span>
                    </td>

                    {/* Status + verification */}
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        <div className="flex flex-wrap gap-1">
                          {u.status === "active" ? <Badge label="Active" type="success" /> : <Badge label="Suspended" type="danger" />}
                          {u.isPremium && <Badge label="Premium" type="warning" />}
                          {u.warnCount > 0 && <Badge label={`${u.warnCount} warn${u.warnCount !== 1 ? "s" : ""}`} type="danger" />}
                        </div>
                        {u.emailVerified ? (
                          <span className="flex items-center gap-1 text-xs text-emerald-400 font-medium">
                            <CheckCircle2 className="w-3 h-3" />
                            Verified email
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-xs text-slate-600">
                            <MailX className="w-3 h-3" />
                            Unverified
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Role */}
                    <td className="px-4 py-3 hidden lg:table-cell">
                      <Badge label={u.role} type={u.role === "admin" ? "info" : "neutral"} />
                    </td>

                    {/* Last IP */}
                    <td className="px-4 py-3 hidden lg:table-cell text-slate-500 font-mono text-xs">
                      {u.lastIp || "—"}
                    </td>

                    {/* Joined */}
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-xs text-slate-300">
                          {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : "—"}
                        </span>
                        <span className="text-xs text-slate-600">{accountAge(u.createdAt)}</span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {pages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-white/5">
            <span className="text-xs text-slate-500">Page {page} of {pages}</span>
            <div className="flex gap-2">
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 disabled:opacity-30 transition">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button onClick={() => setPage(p => Math.min(pages, p + 1))} disabled={page >= pages}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 disabled:opacity-30 transition">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create User Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" onClick={() => !creating && setShowCreate(false)}>
          <div className="bg-[#151515] border border-white/10 rounded-xl w-full max-w-md shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-pink-400" />
                Create New User
              </h2>
              <button onClick={() => setShowCreate(false)} disabled={creating} className="p-1 rounded-lg hover:bg-white/10 text-slate-400 transition">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-5 space-y-3">
              {createError && (
                <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg px-3 py-2.5 text-xs">
                  <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                  {createError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400 mb-1.5 block">Display Name</label>
                  <input type="text" placeholder="Jane Doe"
                    value={form.displayName} onChange={e => setForm(f => ({ ...f, displayName: e.target.value }))}
                    className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50" />
                </div>
                <div>
                  <label className="text-xs text-slate-400 mb-1.5 block">Username</label>
                  <input type="text" placeholder="janedoe"
                    value={form.username} onChange={e => setForm(f => ({ ...f, username: e.target.value }))}
                    className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50" />
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400 mb-1.5 block">Email <span className="text-red-400">*</span></label>
                <input type="email" required placeholder="jane@example.com"
                  value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                  className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50" />
              </div>

              <div>
                <label className="text-xs text-slate-400 mb-1.5 block">Password <span className="text-red-400">*</span></label>
                <div className="relative">
                  <input type={showPassword ? "text" : "password"} required placeholder="Min. 8 characters"
                    value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                    className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 pr-9 text-sm outline-none focus:border-pink-500/50" />
                  <button type="button" onClick={() => setShowPassword(v => !v)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white transition">
                    {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400 mb-1.5 block">Role</label>
                  <select value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))}
                    className="w-full bg-[#0d0d0d] border border-white/10 text-white rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50">
                    <option value="user">User</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <div className="flex flex-col">
                  <label className="text-xs text-slate-400 mb-1.5 block">Premium</label>
                  <label className="flex items-center gap-2 cursor-pointer mt-1.5">
                    <input type="checkbox" checked={form.isPremium} onChange={e => setForm(f => ({ ...f, isPremium: e.target.checked }))}
                      className="w-4 h-4 rounded accent-pink-500" />
                    <span className="text-sm text-slate-300 flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5 text-yellow-400" /> Enable
                    </span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button type="button" onClick={() => setShowCreate(false)} disabled={creating}
                  className="px-4 py-2 rounded-lg bg-white/5 text-slate-300 text-sm hover:bg-white/10 transition disabled:opacity-40">
                  Cancel
                </button>
                <button type="submit" disabled={creating}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg bg-pink-600 hover:bg-pink-500 text-white text-sm transition disabled:opacity-60">
                  {creating && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  {creating ? "Creating…" : "Create User"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
