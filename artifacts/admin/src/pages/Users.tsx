import { useEffect, useState, useCallback } from "react";
import { Link } from "wouter";
import { listUsers } from "@/lib/api";
import { Search, Crown, Ban, ChevronLeft, ChevronRight, User, RefreshCw } from "lucide-react";

interface UserRow {
  id: string;
  email: string;
  displayName: string;
  username: string;
  avatarUrl: string;
  role: string;
  isPremium: boolean;
  status: string;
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

export default function UsersPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);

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

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-white">Users</h1>
          <p className="text-sm text-slate-400 mt-0.5">{total.toLocaleString()} total</p>
        </div>
        <button onClick={load} disabled={loading} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-sm text-slate-300 transition">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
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
                <th className="text-left px-4 py-3">Actions</th>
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
                          <p className="text-xs text-slate-500 truncate">@{u.username || "—"}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-400 hidden md:table-cell max-w-[180px]">
                      <span className="truncate block">{u.email}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {u.status === "active" ? <Badge label="Active" type="success" /> : <Badge label="Suspended" type="danger" />}
                        {u.isPremium && <Badge label="Premium" type="warning" />}
                        {u.warnCount > 0 && <Badge label={`${u.warnCount} warn${u.warnCount !== 1 ? "s" : ""}`} type="danger" />}
                      </div>
                    </td>
                    <td className="px-4 py-3 hidden lg:table-cell">
                      <Badge label={u.role} type={u.role === "admin" ? "info" : "neutral"} />
                    </td>
                    <td className="px-4 py-3 hidden lg:table-cell text-slate-500 font-mono text-xs">
                      {u.lastIp || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <Link href={`/users/${u.id}`} className="text-emerald-400 hover:text-emerald-300 text-xs font-medium transition-colors">
                        Manage →
                      </Link>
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
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 disabled:opacity-30 transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => setPage(p => Math.min(pages, p + 1))}
                disabled={page >= pages}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 disabled:opacity-30 transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
