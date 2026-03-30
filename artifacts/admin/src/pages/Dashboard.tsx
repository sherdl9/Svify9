import { useEffect, useState } from "react";
import { getStats, getAdminLog, listAdmins } from "@/lib/api";
import { useAdminStore } from "@/store/useAdminStore";
import { Link } from "wouter";
import {
  Users, Crown, Ban, Activity, RefreshCw, Shield,
  ArrowRight, UserCheck, Settings, BarChart3, Clock, AlertCircle
} from "lucide-react";

interface Stats {
  totalUsers: number;
  premiumUsers: number;
  suspendedUsers: number;
  activeSessions: number;
  newUsersToday?: number;
  totalSongs?: number;
  totalPlaylists?: number;
}

interface LogEntry {
  id: number;
  action: string;
  targetUserId: string | null;
  details: string | null;
  ipAddress: string | null;
  createdAt: string | null;
}

const ACTION_LABELS: Record<string, string> = {
  create_admin: "Created admin",
  update_admin: "Updated admin",
  delete_admin: "Deleted admin",
  create_role: "Created role",
  update_role: "Updated role",
  delete_role: "Deleted role",
  suspend_user: "Suspended user",
  warn_user: "Warned user",
  delete_user: "Deleted user",
  system_restart: "Restarted server",
  update_setting: "Changed setting",
  update_user: "Updated user",
};

function timeAgo(dateStr: string | null): string {
  if (!dateStr) return "—";
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function Dashboard() {
  const { admin } = useAdminStore();
  const [stats, setStats] = useState<Stats | null>(null);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [adminCount, setAdminCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [statsData, logData, adminData] = await Promise.all([
        getStats(),
        getAdminLog({ limit: 8 }).catch(() => ({ log: [] })),
        listAdmins().catch(() => ({ admins: [] })),
      ]);
      setStats(statsData);
      setLog(logData.log || []);
      setAdminCount(adminData.admins?.length || 0);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const cards = stats ? [
    { label: "Total Users", value: stats.totalUsers, icon: Users, color: "text-blue-400", bg: "bg-blue-500/10 border-blue-500/20", href: "/users" },
    { label: "Premium", value: stats.premiumUsers, icon: Crown, color: "text-yellow-400", bg: "bg-yellow-500/10 border-yellow-500/20", href: "/users" },
    { label: "Suspended", value: stats.suspendedUsers, icon: Ban, color: "text-red-400", bg: "bg-red-500/10 border-red-500/20", href: "/users" },
    { label: "Active Sessions", value: stats.activeSessions, icon: Activity, color: "text-emerald-400", bg: "bg-emerald-500/10 border-emerald-500/20", href: "/users" },
  ] : [];

  const quickLinks = [
    { label: "Manage Users", href: "/users", icon: Users, desc: "View and moderate all user accounts" },
    { label: "Admin Accounts", href: "/admins", icon: Shield, desc: "Manage admin access and roles" },
    { label: "Roles", href: "/roles", icon: UserCheck, desc: "Create and configure permission roles" },
    { label: "System", href: "/system", icon: Activity, desc: "Server health and performance metrics" },
    { label: "Interface", href: "/interface", icon: BarChart3, desc: "Customize the Svify app UI and features" },
    { label: "Settings", href: "/settings", icon: Settings, desc: "Global application configuration" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">
            Welcome back, <span className="text-emerald-400">{admin?.username || "Admin"}</span>
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">Here's what's happening on Svify</p>
        </div>
        <button onClick={load} disabled={loading}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-sm text-slate-300 transition disabled:opacity-50">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && <div className="bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg px-4 py-3 text-sm flex items-center gap-2"><AlertCircle className="w-4 h-4 flex-shrink-0" />{error}</div>}

      {/* Stat cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {loading && !stats ? (
          [...Array(4)].map((_, i) => (
            <div key={i} className="bg-white/5 border border-white/5 rounded-xl p-4 animate-pulse">
              <div className="h-3 bg-white/10 rounded mb-3 w-2/3" />
              <div className="h-8 bg-white/10 rounded w-1/2" />
            </div>
          ))
        ) : (
          cards.map(({ label, value, icon: Icon, color, bg, href }) => (
            <Link key={label} href={href} className={`border rounded-xl p-4 block hover:brightness-110 transition ${bg}`}>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-medium text-slate-400 uppercase tracking-wide">{label}</p>
                <Icon className={`w-3.5 h-3.5 ${color}`} />
              </div>
              <p className={`text-2xl font-bold ${color}`}>{value.toLocaleString()}</p>
            </Link>
          ))
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Quick Links */}
        <div className="bg-[#111] border border-white/5 rounded-xl p-4">
          <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Quick Access</h2>
          <div className="space-y-1">
            {quickLinks.map(({ label, href, icon: Icon, desc }) => (
              <Link key={href} href={href}
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-white/5 transition group"
              >
                <div className="w-7 h-7 rounded-md bg-white/5 flex items-center justify-center flex-shrink-0">
                  <Icon className="w-3.5 h-3.5 text-slate-400 group-hover:text-white transition" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-white">{label}</p>
                  <p className="text-xs text-slate-500 truncate">{desc}</p>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-slate-600 group-hover:text-slate-400 transition" />
              </Link>
            ))}
          </div>
        </div>

        {/* Recent Activity */}
        <div className="bg-[#111] border border-white/5 rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Recent Activity</h2>
            <Link href="/log" className="text-xs text-emerald-400 hover:text-emerald-300 transition">View all →</Link>
          </div>
          {loading ? (
            <div className="space-y-3">
              {[...Array(5)].map((_, i) => <div key={i} className="h-8 bg-white/5 rounded-lg animate-pulse" />)}
            </div>
          ) : log.length === 0 ? (
            <div className="text-center py-6">
              <Clock className="w-8 h-8 text-slate-600 mx-auto mb-2" />
              <p className="text-xs text-slate-500">No admin activity yet</p>
            </div>
          ) : (
            <div className="space-y-0.5">
              {log.map(entry => (
                <div key={entry.id} className="flex items-center justify-between px-2 py-2 rounded-lg hover:bg-white/[0.03] transition">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-500/60 flex-shrink-0" />
                    <p className="text-xs text-slate-300 truncate">
                      {ACTION_LABELS[entry.action] || entry.action}
                    </p>
                  </div>
                  <span className="text-xs text-slate-600 flex-shrink-0 ml-2">{timeAgo(entry.createdAt)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Admin overview strip */}
      <div className="bg-[#111] border border-white/5 rounded-xl px-4 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-slate-400" />
          <span className="text-sm text-slate-400">
            <span className="text-white font-medium">{adminCount}</span> admin account{adminCount !== 1 ? "s" : ""} active
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
          API server online
        </div>
        <Link href="/log" className="text-xs text-emerald-400 hover:text-emerald-300 transition">
          View audit log →
        </Link>
      </div>
    </div>
  );
}
