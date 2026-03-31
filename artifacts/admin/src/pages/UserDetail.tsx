import { useEffect, useState } from "react";
import { useLocation, useParams } from "wouter";
import { useAdminStore } from "@/store/useAdminStore";
import { getUser, updateUser, deleteUser, revokeUserSessions, warnUser, getUserActivity, getUserActivityChart, getUserFriends } from "@/lib/api";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Line, LineChart
} from "recharts";
import {
  ArrowLeft, Crown, Ban, ShieldAlert, LogOut, Trash2, RefreshCw, Check, X,
  User, Globe, Monitor, AlertTriangle, Smartphone, Laptop, MapPin, Clock, Link as LinkIcon,
  CheckCircle2, MailX, Eye, EyeOff, KeyRound,
  Activity, Music2, Users2, ListMusic, History, ScrollText, Calendar, Shield
} from "lucide-react";

interface SessionData {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string | null;
  expiresAt: string | null;
}

interface UserData {
  id: string;
  email: string;
  displayName: string;
  username: string;
  avatarUrl: string;
  role: string;
  isPremium: boolean;
  status: string;
  suspendedUntil: string | null;
  suspensionReason: string | null;
  warnCount: number;
  lastIp: string | null;
  lastSeenAt: string | null;
  createdAt: string | null;
  emailVerified: boolean;
  bio: string | null;
  resetToken: string | null;
  resetTokenExpiresAt: string | null;
  sessions: SessionData[];
}

interface FriendUser {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  email: string;
  isPremium: boolean;
  status: string;
  createdAt: string | null;
  friendsSince: string | null;
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">{label}</p>
      <p className="text-sm text-white">{value || <span className="text-slate-600">—</span>}</p>
    </div>
  );
}

function parseDevice(ua: string | null): { device: string; browser: string; os: string; icon: "mobile" | "desktop" } {
  if (!ua) return { device: "Unknown", browser: "Unknown", os: "Unknown", icon: "desktop" };
  const mobile = /Mobile|Android|iPhone|iPad|iPod/i.test(ua);
  const browser = /Firefox\//.test(ua) ? "Firefox"
    : /Edg\//.test(ua) ? "Edge"
    : /OPR\/|Opera\//.test(ua) ? "Opera"
    : /Chrome\//.test(ua) ? "Chrome"
    : /Safari\//.test(ua) ? "Safari"
    : /curl/.test(ua) ? "cURL"
    : /PostmanRuntime/.test(ua) ? "Postman"
    : "Unknown";
  const os = /Windows NT/.test(ua) ? "Windows"
    : /Mac OS X/.test(ua) && !/iPhone|iPad/.test(ua) ? "macOS"
    : /Linux/.test(ua) && !/Android/.test(ua) ? "Linux"
    : /Android/.test(ua) ? "Android"
    : /iPhone/.test(ua) ? "iPhone"
    : /iPad/.test(ua) ? "iPad"
    : "Unknown";
  return { device: mobile ? "Mobile" : "Desktop", browser, os, icon: mobile ? "mobile" : "desktop" };
}

const PRIVATE_IP = /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1|localhost)/;

async function lookupLocation(ip: string): Promise<string> {
  if (!ip || PRIVATE_IP.test(ip)) return "Local / Private";
  try {
    const r = await fetch(`https://ipapi.co/${ip}/json/`, { signal: AbortSignal.timeout(4000) });
    if (!r.ok) return ip;
    const d = await r.json();
    if (d.error) return ip;
    const parts = [d.city, d.region, d.country_name].filter(Boolean);
    return parts.length ? parts.join(", ") : ip;
  } catch {
    return ip;
  }
}

export default function UserDetail() {
  const { id } = useParams<{ id: string }>();
  const [, navigate] = useLocation();
  const { admin: currentAdmin } = useAdminStore();
  const isMaster = currentAdmin?.role === "master";
  const [user, setUser] = useState<UserData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  const [isPremium, setIsPremium] = useState(false);
  const [role, setRole] = useState("user");
  const [status, setStatus] = useState("active");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [emailVerified, setEmailVerified] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [showNewPass, setShowNewPass] = useState(false);

  const [activityData, setActivityData] = useState<any>(null);
  const [activityLoading, setActivityLoading] = useState(false);

  type ChartRange = "hours" | "days" | "months" | "years";
  const [chartRange, setChartRange] = useState<ChartRange>("days");
  const [chartData, setChartData] = useState<{ label: string; plays: number }[]>([]);
  const [chartLoading, setChartLoading] = useState(false);
  const [suspensionReason, setSuspensionReason] = useState("");
  const [suspendedUntil, setSuspendedUntil] = useState("");
  const [warnReason, setWarnReason] = useState("");
  const [showWarnForm, setShowWarnForm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const [sessionLocations, setSessionLocations] = useState<Record<string, string>>({});
  const [locationsLoading, setLocationsLoading] = useState(false);

  const [friendsOpen, setFriendsOpen] = useState(false);
  const [friendsList, setFriendsList] = useState<FriendUser[]>([]);
  const [friendsLoading, setFriendsLoading] = useState(false);

  const openFriends = async () => {
    setFriendsOpen(true);
    setFriendsLoading(true);
    try {
      const data = await getUserFriends(id!);
      setFriendsList(data);
    } catch { /* ignore */ } finally {
      setFriendsLoading(false);
    }
  };

  const [playsOpen, setPlaysOpen] = useState(false);
  const [playlistsOpen, setPlaylistsOpen] = useState(false);
  const [warningsOpen, setWarningsOpen] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const data: UserData = await getUser(id!);
      setUser(data);
      setIsPremium(data.isPremium);
      setRole(data.role);
      setStatus(data.status);
      setDisplayName(data.displayName || "");
      setUsername(data.username || "");
      setEmail(data.email || "");
      setAvatarUrl(data.avatarUrl || "");
      setEmailVerified(data.emailVerified || false);
      setSuspensionReason(data.suspensionReason || "");
      setSuspendedUntil(data.suspendedUntil ? new Date(data.suspendedUntil).toISOString().split("T")[0] : "");

      // Fetch locations for unique IPs
      const uniqueIps = [...new Set(data.sessions.map(s => s.ipAddress).filter((ip): ip is string => !!ip))];
      if (uniqueIps.length > 0) {
        setLocationsLoading(true);
        const entries = await Promise.all(uniqueIps.map(async ip => [ip, await lookupLocation(ip)] as [string, string]));
        setSessionLocations(Object.fromEntries(entries));
        setLocationsLoading(false);
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (id) load(); }, [id]);

  useEffect(() => {
    if (id && !activityData) {
      setActivityLoading(true);
      getUserActivity(id)
        .then(d => setActivityData(d))
        .catch(() => {})
        .finally(() => setActivityLoading(false));
    }
  }, [id]);

  useEffect(() => {
    if (id) {
      setChartLoading(true);
      getUserActivityChart(id, chartRange)
        .then(d => setChartData(d.data || []))
        .catch(() => setChartData([]))
        .finally(() => setChartLoading(false));
    }
  }, [chartRange, id]);

  const timeAgo = (date: string | number | null | undefined) => {
    if (!date) return "—";
    const d = new Date(date);
    const diff = Date.now() - d.getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    if (days < 30) return `${days}d ago`;
    return d.toLocaleDateString();
  };

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 3000); };

  const handleSave = async () => {
    setSaving(true);
    try {
      const updates: any = { isPremium, role, status, displayName, username, email, avatarUrl, emailVerified };
      if (newPassword.trim()) updates.newPassword = newPassword.trim();
      if (status === "suspended") {
        updates.suspensionReason = suspensionReason;
        updates.suspendedUntil = suspendedUntil || null;
      }
      await updateUser(id!, updates);
      setNewPassword("");
      flash("Changes saved successfully");
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeSessions = async () => {
    if (!confirm("Revoke all sessions for this user? They will be logged out everywhere.")) return;
    try {
      await revokeUserSessions(id!);
      flash("All sessions revoked");
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleWarn = async () => {
    if (!warnReason.trim()) return;
    try {
      const res = await warnUser(id!, warnReason);
      flash(`Warning issued. Total warnings: ${res.warnCount}`);
      setWarnReason("");
      setShowWarnForm(false);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleDelete = async () => {
    try {
      await deleteUser(id!);
      navigate("/users");
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleResetPassword = async () => {
    setSaving(true);
    try {
      const updated = await updateUser(id!, { resetPassword: true });
      const token = updated.resetToken || "see admin log";
      flash(`Reset token generated — share this link: /reset-password?token=${token}`);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="text-slate-400 text-sm">Loading…</div>;
  if (error) return <div className="bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg px-4 py-3 text-sm">{error}</div>;
  if (!user) return null;

  return (
    <div className="max-w-3xl">
      <button onClick={() => navigate("/users")} className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-white mb-5 transition">
        <ArrowLeft className="w-4 h-4" /> Back to users
      </button>

      <div className="flex items-center gap-4 mb-6">
        {user.avatarUrl ? (
          <img src={user.avatarUrl} alt="" className="w-14 h-14 rounded-full object-cover" />
        ) : (
          <div className="w-14 h-14 rounded-full bg-slate-700 flex items-center justify-center">
            <User className="w-6 h-6 text-slate-400" />
          </div>
        )}
        <div>
          <h1 className="text-xl font-bold text-white">{user.displayName}</h1>
          <p className="text-sm text-slate-400">@{user.username || "—"} · {user.email}</p>
          <p className="text-xs text-slate-600 mt-0.5 font-mono">{user.id}</p>
        </div>
      </div>

      {msg && (
        <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-lg px-4 py-2.5 text-sm mb-5 flex items-center gap-2">
          <Check className="w-4 h-4" /> {msg}
        </div>
      )}

      {/* Account Info + Sessions */}
      <div className="bg-[#111] border border-white/5 rounded-xl p-5 mb-4">
        <h2 className="text-sm font-semibold text-white mb-4">Account Info</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-5">
          <Field label="Status" value={
            <span className={user.status === "active" ? "text-emerald-400" : "text-red-400"}>
              {user.status.charAt(0).toUpperCase() + user.status.slice(1)}
            </span>
          } />
          <Field label="Role" value={user.role} />
          <Field label="Premium" value={user.isPremium ? "Yes" : "No"} />
          <Field label="Warn Count" value={user.warnCount} />
          <Field label="Email" value={
            user.emailVerified
              ? <span className="w-fit text-xs font-medium px-2 py-0.5 rounded-md bg-emerald-900/60 text-emerald-400 border border-emerald-700/40">Verified email</span>
              : <span className="w-fit text-xs font-medium px-2 py-0.5 rounded-md bg-white/5 text-slate-500 border border-white/8">Unverified</span>
          } />
          <Field label="Last IP" value={<span className="font-mono text-xs">{user.lastIp}</span>} />
          <Field label="Last Seen" value={user.lastSeenAt ? new Date(user.lastSeenAt).toLocaleString() : null} />
          {user.status === "suspended" && <>
            <Field label="Suspended Until" value={user.suspendedUntil ? new Date(user.suspendedUntil).toLocaleDateString() : "Indefinite"} />
            <Field label="Suspension Reason" value={user.suspensionReason} />
          </>}
          <Field label="Joined" value={user.createdAt ? new Date(user.createdAt).toLocaleDateString() : null} />
        </div>

        {/* Active Sessions */}
        <div className="border-t border-white/5 pt-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide flex items-center gap-1.5">
              <Monitor className="w-3.5 h-3.5" />
              Active Sessions
              <span className="ml-1 px-1.5 py-0.5 rounded-full bg-white/5 text-slate-500 font-normal normal-case tracking-normal">{user.sessions.length}</span>
            </h3>
            {user.sessions.length > 0 && (
              <button onClick={handleRevokeSessions} className="text-xs text-red-400 hover:text-red-300 transition flex items-center gap-1">
                <LogOut className="w-3 h-3" /> Revoke all
              </button>
            )}
          </div>

          {user.sessions.length === 0 ? (
            <p className="text-xs text-slate-600">No active sessions</p>
          ) : (
            <div className="space-y-2">
              {user.sessions.map(s => {
                const parsed = parseDevice(s.userAgent);
                const location = sessionLocations[s.ipAddress || ""] || (locationsLoading ? null : s.ipAddress || "—");
                return (
                  <div key={s.id} className="bg-white/[0.02] border border-white/5 rounded-lg px-3 py-2.5 flex items-start gap-3">
                    <div className="mt-0.5 flex-shrink-0 w-7 h-7 rounded-full bg-white/5 flex items-center justify-center">
                      {parsed.icon === "mobile"
                        ? <Smartphone className="w-3.5 h-3.5 text-slate-500" />
                        : <Laptop className="w-3.5 h-3.5 text-slate-500" />
                      }
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-medium text-slate-300">{parsed.browser} on {parsed.os}</span>
                        <span className="text-xs text-slate-600">·</span>
                        <span className="text-xs text-slate-500">{parsed.device}</span>
                      </div>
                      <div className="flex items-center gap-3 mt-1 flex-wrap">
                        <span className="flex items-center gap-1 text-xs text-slate-500">
                          <Globe className="w-3 h-3" />
                          <span className="font-mono">{s.ipAddress || "—"}</span>
                        </span>
                        {location && (
                          <span className="flex items-center gap-1 text-xs text-slate-500">
                            <MapPin className="w-3 h-3" />
                            {location}
                          </span>
                        )}
                        {locationsLoading && !location && (
                          <span className="flex items-center gap-1 text-xs text-slate-600">
                            <RefreshCw className="w-3 h-3 animate-spin" /> locating…
                          </span>
                        )}
                        <span className="flex items-center gap-1 text-xs text-slate-600">
                          <Clock className="w-3 h-3" />
                          Expires {s.expiresAt ? new Date(s.expiresAt).toLocaleDateString() : "—"}
                        </span>
                      </div>
                      {s.userAgent && (
                        <p className="text-xs text-slate-700 mt-0.5 truncate" title={s.userAgent}>{s.userAgent}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Edit Account */}
      <div className="bg-[#111] border border-white/5 rounded-xl p-5 mb-4">
        <h2 className="text-sm font-semibold text-white mb-4">Edit Account</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-slate-400 mb-1.5 block">Display Name</label>
            <input type="text" value={displayName} onChange={e => setDisplayName(e.target.value)}
              className="w-full bg-white/5 border border-white/10 text-white rounded-lg px-3 py-2 text-sm outline-none focus:border-emerald-500/50" />
          </div>
          <div>
            <label className="text-xs text-slate-400 mb-1.5 block">Username</label>
            <input type="text" value={username} onChange={e => setUsername(e.target.value)}
              className="w-full bg-white/5 border border-white/10 text-white rounded-lg px-3 py-2 text-sm outline-none focus:border-emerald-500/50" />
          </div>
          <div>
            <label className="text-xs text-slate-400 mb-1.5 block">Email</label>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)}
              className="w-full bg-white/5 border border-white/10 text-white rounded-lg px-3 py-2 text-sm outline-none focus:border-emerald-500/50" />
          </div>
          <div>
            <label className="text-xs text-slate-400 mb-1.5 block">Role</label>
            <select
              value={role}
              onChange={e => setRole(e.target.value)}
              className="w-full bg-white/5 border border-white/10 text-white rounded-lg px-3 py-2 text-sm outline-none focus:border-emerald-500/50"
            >
              <option value="user">User</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-slate-400 mb-1.5 block">Status</label>
            <select
              value={status}
              onChange={e => setStatus(e.target.value)}
              className="w-full bg-white/5 border border-white/10 text-white rounded-lg px-3 py-2 text-sm outline-none focus:border-emerald-500/50"
            >
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>

          {/* Avatar URL with live preview */}
          <div className="md:col-span-2">
            <label className="text-xs text-slate-400 mb-1.5 block flex items-center gap-1.5">
              <LinkIcon className="w-3 h-3" /> Profile Image URL
            </label>
            <div className="flex items-center gap-3">
              <div className="flex-shrink-0">
                {avatarUrl ? (
                  <img src={avatarUrl} alt="" className="w-10 h-10 rounded-full object-cover border border-white/10"
                    onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-slate-700 flex items-center justify-center border border-white/10">
                    <User className="w-4 h-4 text-slate-500" />
                  </div>
                )}
              </div>
              <input
                type="url"
                value={avatarUrl}
                onChange={e => setAvatarUrl(e.target.value)}
                placeholder="https://example.com/avatar.jpg"
                className="flex-1 bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-emerald-500/50 font-mono text-xs"
              />
            </div>
          </div>

          {/* New password — master role only */}
          {isMaster && (
            <div className="md:col-span-2">
              <label className="text-xs text-slate-400 mb-1.5 flex items-center gap-1.5">
                <KeyRound className="w-3 h-3" /> New Password
                <span className="text-slate-600 font-normal">(leave blank to keep current)</span>
              </label>
              <div className="relative">
                <input
                  type={showNewPass ? "text" : "password"}
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="Enter new password…"
                  autoComplete="new-password"
                  className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 pr-10 text-sm outline-none focus:border-pink-500/50 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPass(v => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200 transition"
                  tabIndex={-1}
                  aria-label={showNewPass ? "Hide password" : "Show password"}
                >
                  {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {newPassword.length > 0 && newPassword.length < 6 && (
                <p className="text-xs text-red-400 mt-1">Must be at least 6 characters</p>
              )}
            </div>
          )}

          {status === "suspended" && <>
            <div>
              <label className="text-xs text-slate-400 mb-1.5 block">Suspension Reason</label>
              <input
                type="text"
                value={suspensionReason}
                onChange={e => setSuspensionReason(e.target.value)}
                placeholder="Reason for suspension"
                className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-emerald-500/50"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 mb-1.5 block">Suspended Until (optional)</label>
              <input
                type="date"
                value={suspendedUntil}
                onChange={e => setSuspendedUntil(e.target.value)}
                className="w-full bg-white/5 border border-white/10 text-white rounded-lg px-3 py-2 text-sm outline-none focus:border-emerald-500/50"
              />
            </div>
          </>}
        </div>

        <div className="flex items-center gap-3 mt-4 flex-wrap">
          {/* Premium toggle */}
          <button
            type="button"
            onClick={() => setIsPremium(v => !v)}
            className={`flex items-center gap-3 px-4 py-2.5 rounded-xl border transition-all duration-200 cursor-pointer select-none ${
              isPremium
                ? "bg-yellow-500/10 border-yellow-500/30 text-yellow-300"
                : "bg-white/5 border-white/10 text-slate-400 hover:border-white/20"
            }`}
          >
            <Crown className={`w-4 h-4 transition-colors ${isPremium ? "text-yellow-400" : "text-slate-500"}`} />
            <span className="text-sm font-medium">Premium</span>
            {/* pill toggle */}
            <span className={`relative inline-flex w-9 h-5 rounded-full transition-colors duration-200 ${isPremium ? "bg-yellow-500" : "bg-white/10"}`}>
              <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform duration-200 ${isPremium ? "translate-x-4" : "translate-x-0"}`} />
            </span>
          </button>

          {/* Email Verified toggle */}
          <button
            type="button"
            onClick={() => setEmailVerified(v => !v)}
            className={`flex items-center gap-3 px-4 py-2.5 rounded-xl border transition-all duration-200 cursor-pointer select-none ${
              emailVerified
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                : "bg-white/5 border-white/10 text-slate-400 hover:border-white/20"
            }`}
          >
            <CheckCircle2 className={`w-4 h-4 transition-colors ${emailVerified ? "text-emerald-400" : "text-slate-500"}`} />
            <span className="text-sm font-medium">Email Verified</span>
            {/* pill toggle */}
            <span className={`relative inline-flex w-9 h-5 rounded-full transition-colors duration-200 ${emailVerified ? "bg-emerald-500" : "bg-white/10"}`}>
              <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform duration-200 ${emailVerified ? "translate-x-4" : "translate-x-0"}`} />
            </span>
          </button>
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          className="mt-4 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold rounded-lg px-4 py-2 transition disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save Changes"}
        </button>
      </div>

      {/* Activities */}
      <div className="bg-[#111] border border-white/5 rounded-xl p-5 mb-4">
        <h2 className="text-sm font-semibold text-white mb-5">Activities</h2>
        <div className="space-y-6">
          {activityLoading && (
            <div className="flex items-center justify-center py-12 text-slate-500 gap-2">
              <RefreshCw className="w-4 h-4 animate-spin" /> Loading activity…
            </div>
          )}

          {!activityLoading && activityData && (<>
              {/* Stats row — all cards clickable */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {/* Total Plays */}
                <button onClick={() => setPlaysOpen(true)} className="rounded-xl border px-4 py-3 flex flex-col gap-1 bg-emerald-500/10 border-emerald-500/20 hover:bg-emerald-500/20 transition text-left group">
                  <div className="flex items-center gap-1.5">
                    <Music2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-xs text-slate-500">Total Plays</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-2xl font-bold text-emerald-400">{activityData.stats.playCount}</span>
                    <span className="text-xs text-emerald-400/60 group-hover:text-emerald-400 transition">View →</span>
                  </div>
                </button>
                {/* Playlists */}
                <button onClick={() => setPlaylistsOpen(true)} className="rounded-xl border px-4 py-3 flex flex-col gap-1 bg-blue-500/10 border-blue-500/20 hover:bg-blue-500/20 transition text-left group">
                  <div className="flex items-center gap-1.5">
                    <ListMusic className="w-3.5 h-3.5 text-blue-400" />
                    <span className="text-xs text-slate-500">Playlists</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-2xl font-bold text-blue-400">{activityData.stats.playlistCount}</span>
                    <span className="text-xs text-blue-400/60 group-hover:text-blue-400 transition">View →</span>
                  </div>
                </button>
                {/* Warnings */}
                <button onClick={() => setWarningsOpen(true)} className={`rounded-xl border px-4 py-3 flex flex-col gap-1 transition text-left group ${activityData.stats.warnCount > 0 ? "bg-red-500/10 border-red-500/20 hover:bg-red-500/20" : "bg-white/5 border-white/10 hover:bg-white/10"}`}>
                  <div className="flex items-center gap-1.5">
                    <Shield className={`w-3.5 h-3.5 ${activityData.stats.warnCount > 0 ? "text-red-400" : "text-slate-400"}`} />
                    <span className="text-xs text-slate-500">Warnings</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-2xl font-bold ${activityData.stats.warnCount > 0 ? "text-red-400" : "text-slate-400"}`}>{activityData.stats.warnCount}</span>
                    <span className={`text-xs transition ${activityData.stats.warnCount > 0 ? "text-red-400/60 group-hover:text-red-400" : "text-slate-600 group-hover:text-slate-400"}`}>View →</span>
                  </div>
                </button>
                {/* Friends */}
                <button onClick={openFriends} className="rounded-xl border px-4 py-3 flex flex-col gap-1 bg-purple-500/10 border-purple-500/20 hover:bg-purple-500/20 transition text-left group">
                  <div className="flex items-center gap-1.5">
                    <Users2 className="w-3.5 h-3.5 text-purple-400" />
                    <span className="text-xs text-slate-500">Friends</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-2xl font-bold text-purple-400">{activityData.stats.friendCount}</span>
                    <span className="text-xs text-purple-400/60 group-hover:text-purple-400 transition">View →</span>
                  </div>
                </button>
              </div>

              {/* Member info */}
              <div className="flex flex-wrap gap-4 text-xs text-slate-500">
                <span className="flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5" /> Member since {activityData.stats.memberSince ? new Date(activityData.stats.memberSince).toLocaleDateString() : "—"}</span>
                <span className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> Last seen {timeAgo(activityData.stats.lastSeen)}</span>
              </div>

              {/* Listening Activity Chart */}
              <div className="bg-white/[0.02] border border-white/5 rounded-xl p-4">
                <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                  <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5" /> Listening Activity
                  </h3>
                  <div className="flex items-center gap-1 bg-white/5 rounded-lg p-0.5">
                    {(["hours", "days", "months", "years"] as const).map(r => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setChartRange(r)}
                        className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                          chartRange === r
                            ? "bg-emerald-600 text-white"
                            : "text-slate-500 hover:text-slate-300"
                        }`}
                      >
                        {r.charAt(0).toUpperCase() + r.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>

                {chartLoading ? (
                  <div className="flex items-center justify-center h-36 text-slate-600 gap-2 text-xs">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Loading chart…
                  </div>
                ) : chartData.length === 0 ? (
                  <div className="flex items-center justify-center h-36 text-slate-600 text-xs">
                    No listening data for this period
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={180}>
                    <BarChart data={chartData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: "#64748b", fontSize: 10 }}
                        axisLine={false}
                        tickLine={false}
                        interval="preserveStartEnd"
                        tickFormatter={(v: string) => {
                          if (chartRange === "hours") return v.split(" ")[1] + ":00";
                          if (chartRange === "days") return v.slice(5);
                          if (chartRange === "months") return v;
                          return v;
                        }}
                      />
                      <YAxis
                        tick={{ fill: "#64748b", fontSize: 10 }}
                        axisLine={false}
                        tickLine={false}
                        allowDecimals={false}
                      />
                      <Tooltip
                        contentStyle={{ background: "#1a1a1a", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 8, fontSize: 12 }}
                        labelStyle={{ color: "#94a3b8", marginBottom: 4 }}
                        itemStyle={{ color: "#34d399" }}
                        cursor={{ fill: "rgba(255,255,255,0.03)" }}
                        formatter={(v: number) => [v, "Songs played"]}
                        labelFormatter={(lbl: string) => {
                          if (chartRange === "hours") return `${lbl.split(" ")[1]}:00`;
                          if (chartRange === "days") return new Date(lbl).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
                          if (chartRange === "months") {
                            const [y, m] = lbl.split("-");
                            return new Date(Number(y), Number(m) - 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
                          }
                          return lbl;
                        }}
                      />
                      <Bar dataKey="plays" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={40} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>

              {/* Recently Played */}
              <div>
                <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide flex items-center gap-1.5 mb-3">
                  <History className="w-3.5 h-3.5" /> Recently Played
                  <span className="ml-1 px-1.5 py-0.5 rounded-full bg-white/5 text-slate-500 font-normal normal-case tracking-normal">{activityData.recentlyPlayed.length}</span>
                </h3>
                {activityData.recentlyPlayed.length === 0 ? (
                  <p className="text-xs text-slate-600 italic">No listening history yet</p>
                ) : (
                  <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                    {activityData.recentlyPlayed.map((track: any) => (
                      <div key={track.id} className="flex items-center gap-3 p-2 rounded-lg bg-white/[0.02] hover:bg-white/[0.04] border border-white/5 transition">
                        {track.coverUrl ? (
                          <img src={track.coverUrl} alt="" className="w-8 h-8 rounded object-cover flex-shrink-0" onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
                        ) : (
                          <div className="w-8 h-8 rounded bg-white/5 flex items-center justify-center flex-shrink-0">
                            <Music2 className="w-3.5 h-3.5 text-slate-600" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-white truncate">{track.songTitle}</p>
                          <p className="text-xs text-slate-500 truncate">{track.artistName}</p>
                        </div>
                        <span className="text-xs text-slate-600 flex-shrink-0">{timeAgo(track.playedAt)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Admin Action Log */}
              <div>
                <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide flex items-center gap-1.5 mb-3">
                  <ScrollText className="w-3.5 h-3.5" /> Admin Log
                  <span className="ml-1 px-1.5 py-0.5 rounded-full bg-white/5 text-slate-500 font-normal normal-case tracking-normal">{activityData.adminLog.length}</span>
                </h3>
                {activityData.adminLog.length === 0 ? (
                  <p className="text-xs text-slate-600 italic">No admin actions recorded for this user</p>
                ) : (
                  <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                    {activityData.adminLog.map((entry: any) => {
                      const details = (() => { try { return JSON.parse(entry.details || "{}"); } catch { return {}; } })();
                      const actionColors: Record<string, string> = {
                        warn_user: "text-yellow-400 bg-yellow-500/10 border-yellow-500/20",
                        ban_user: "text-red-400 bg-red-500/10 border-red-500/20",
                        update_user: "text-blue-400 bg-blue-500/10 border-blue-500/20",
                        delete_user: "text-red-400 bg-red-500/10 border-red-500/20",
                        create_user: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
                        revoke_sessions: "text-orange-400 bg-orange-500/10 border-orange-500/20",
                      };
                      const style = actionColors[entry.action] || "text-slate-400 bg-white/5 border-white/10";
                      return (
                        <div key={entry.id} className="flex items-start gap-3 p-2.5 rounded-lg bg-white/[0.02] border border-white/5">
                          <span className={`text-xs font-semibold px-2 py-0.5 rounded-md border flex-shrink-0 mt-0.5 ${style}`}>
                            {entry.action.replace(/_/g, " ")}
                          </span>
                          <div className="flex-1 min-w-0">
                            {Object.keys(details).length > 0 && (
                              <p className="text-xs text-slate-500 truncate" title={JSON.stringify(details)}>
                                {Object.entries(details).map(([k, v]) => `${k}: ${v}`).join(" · ")}
                              </p>
                            )}
                            <div className="flex items-center gap-3 mt-0.5 flex-wrap">
                              {entry.adminUsername && (
                                <span className="flex items-center gap-1 text-xs text-indigo-400 font-medium">
                                  <Shield className="w-3 h-3" />{entry.adminUsername}
                                </span>
                              )}
                              {entry.ipAddress && <span className="text-xs text-slate-600 font-mono">{entry.ipAddress}</span>}
                              <span className="text-xs text-slate-600">{timeAgo(entry.createdAt)}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>)}

          {!activityLoading && !activityData && (
            <p className="text-xs text-slate-600 py-6 text-center">Failed to load activity data</p>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="bg-[#111] border border-white/5 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-white mb-4">Actions</h2>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleRevokeSessions}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-sm text-slate-300 border border-white/10 transition"
          >
            <LogOut className="w-3.5 h-3.5" /> Revoke Sessions
          </button>

          <button
            onClick={() => setShowWarnForm(v => !v)}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-yellow-500/10 hover:bg-yellow-500/20 text-sm text-yellow-400 border border-yellow-500/20 transition"
          >
            <ShieldAlert className="w-3.5 h-3.5" /> Issue Warning
          </button>

          <button
            onClick={handleResetPassword}
            disabled={saving}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-sm text-slate-300 border border-white/10 transition"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Reset Password
          </button>

          <button
            onClick={() => setShowDeleteConfirm(true)}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-sm text-red-400 border border-red-500/20 transition"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete Account
          </button>
        </div>

        {showWarnForm && (
          <div className="mt-4 flex gap-2">
            <input
              type="text"
              value={warnReason}
              onChange={e => setWarnReason(e.target.value)}
              placeholder="Reason for warning…"
              className="flex-1 bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-yellow-500/50"
            />
            <button onClick={handleWarn} className="bg-yellow-600 hover:bg-yellow-500 text-white text-sm rounded-lg px-3 py-2 transition">
              <Check className="w-4 h-4" />
            </button>
            <button onClick={() => { setShowWarnForm(false); setWarnReason(""); }} className="bg-white/5 text-slate-400 text-sm rounded-lg px-3 py-2 transition">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {showDeleteConfirm && (
          <div className="mt-4 bg-red-500/10 border border-red-500/20 rounded-lg p-4">
            <p className="text-sm text-red-400 mb-3 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" />
              This will permanently delete this account and all sessions. This cannot be undone.
            </p>
            <div className="flex gap-2">
              <button onClick={handleDelete} className="bg-red-600 hover:bg-red-500 text-white text-sm rounded-lg px-4 py-2 transition">
                Yes, Delete
              </button>
              <button onClick={() => setShowDeleteConfirm(false)} className="bg-white/5 text-slate-400 text-sm rounded-lg px-4 py-2 transition">
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Total Plays modal */}
      {playsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setPlaysOpen(false)} />
          <div className="relative bg-[#1a1a2e] border border-white/10 rounded-2xl w-full max-w-lg max-h-[80vh] flex flex-col shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Music2 className="w-4 h-4 text-emerald-400" />
                <span className="font-semibold text-white text-sm">
                  Recent Plays
                  <span className="ml-2 text-xs text-slate-500 font-normal">{activityData.stats.playCount} total</span>
                </span>
              </div>
              <button onClick={() => setPlaysOpen(false)} className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 transition"><X className="w-4 h-4" /></button>
            </div>
            <div className="overflow-y-auto flex-1 px-2 py-2">
              {(!activityData.recentlyPlayed || activityData.recentlyPlayed.length === 0) ? (
                <div className="flex flex-col items-center justify-center py-10 text-slate-600">
                  <Music2 className="w-8 h-8 mb-2 opacity-30" />
                  <p className="text-sm">No plays recorded yet</p>
                </div>
              ) : activityData.recentlyPlayed.map((track: any) => (
                <div key={track.id} className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/5 transition">
                  {track.coverUrl ? (
                    <img src={track.coverUrl} alt="" className="w-9 h-9 rounded-md object-cover flex-shrink-0" />
                  ) : (
                    <div className="w-9 h-9 rounded-md bg-emerald-600/20 flex items-center justify-center flex-shrink-0">
                      <Music2 className="w-4 h-4 text-emerald-400" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-white truncate">{track.songTitle || "Unknown"}</p>
                    <p className="text-xs text-slate-500 truncate">{track.artistName || "Unknown artist"}</p>
                  </div>
                  <span className="text-xs text-slate-600 whitespace-nowrap flex-shrink-0">{track.playedAt ? new Date(track.playedAt).toLocaleString() : "—"}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Playlists modal */}
      {playlistsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setPlaylistsOpen(false)} />
          <div className="relative bg-[#1a1a2e] border border-white/10 rounded-2xl w-full max-w-lg max-h-[80vh] flex flex-col shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <div className="flex items-center gap-2">
                <ListMusic className="w-4 h-4 text-blue-400" />
                <span className="font-semibold text-white text-sm">
                  Playlists
                  <span className="ml-2 text-xs text-slate-500 font-normal">{activityData.stats.playlistCount} total</span>
                </span>
              </div>
              <button onClick={() => setPlaylistsOpen(false)} className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 transition"><X className="w-4 h-4" /></button>
            </div>
            <div className="overflow-y-auto flex-1 px-2 py-2">
              {(!activityData.playlists || activityData.playlists.length === 0) ? (
                <div className="flex flex-col items-center justify-center py-10 text-slate-600">
                  <ListMusic className="w-8 h-8 mb-2 opacity-30" />
                  <p className="text-sm">No playlists yet</p>
                </div>
              ) : activityData.playlists.map((pl: any) => (
                <div key={pl.id} className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/5 transition">
                  {pl.coverUrl ? (
                    <img src={pl.coverUrl} alt="" className="w-9 h-9 rounded-md object-cover flex-shrink-0" />
                  ) : (
                    <div className="w-9 h-9 rounded-md bg-blue-600/20 flex items-center justify-center flex-shrink-0">
                      <ListMusic className="w-4 h-4 text-blue-400" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-medium text-white truncate">{pl.name}</p>
                      {pl.isPublic === 0 || pl.isPublic === false ? (
                        <span className="text-[10px] text-slate-500 border border-white/10 px-1.5 py-0.5 rounded-full">Private</span>
                      ) : (
                        <span className="text-[10px] text-blue-400 border border-blue-500/20 px-1.5 py-0.5 rounded-full">Public</span>
                      )}
                    </div>
                    {pl.description && <p className="text-xs text-slate-500 truncate">{pl.description}</p>}
                  </div>
                  <span className="text-xs text-slate-600 whitespace-nowrap flex-shrink-0">{pl.createdAt ? new Date(pl.createdAt).toLocaleDateString() : "—"}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Warnings modal */}
      {warningsOpen && (() => {
        const warns = (activityData.adminLog || []).filter((e: any) => e.action === "warn_user");
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setWarningsOpen(false)} />
            <div className="relative bg-[#1a1a2e] border border-white/10 rounded-2xl w-full max-w-lg max-h-[80vh] flex flex-col shadow-2xl">
              <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-red-400" />
                  <span className="font-semibold text-white text-sm">
                    Warnings
                    <span className="ml-2 text-xs text-slate-500 font-normal">{activityData.stats.warnCount} total</span>
                  </span>
                </div>
                <button onClick={() => setWarningsOpen(false)} className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 transition"><X className="w-4 h-4" /></button>
              </div>
              <div className="overflow-y-auto flex-1 px-3 py-3">
                {warns.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-slate-600">
                    <ShieldAlert className="w-8 h-8 mb-2 opacity-30" />
                    <p className="text-sm">No warnings recorded</p>
                  </div>
                ) : warns.map((w: any) => {
                  const details = (() => { try { return JSON.parse(w.details || "{}"); } catch { return {}; } })();
                  return (
                    <div key={w.id} className="p-3 rounded-xl bg-red-500/5 border border-red-500/10 mb-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          {details.reason && <p className="text-sm text-white font-medium mb-1">"{details.reason}"</p>}
                          <div className="flex items-center gap-3 flex-wrap">
                            {w.adminUsername && (
                              <span className="flex items-center gap-1 text-xs text-indigo-400">
                                <Shield className="w-3 h-3" />{w.adminUsername}
                              </span>
                            )}
                            {w.ipAddress && <span className="text-xs text-slate-600 font-mono">{w.ipAddress}</span>}
                            <span className="text-xs text-slate-500">{w.createdAt ? new Date(w.createdAt).toLocaleString() : "—"}</span>
                          </div>
                        </div>
                        <span className="text-xs text-red-400 border border-red-500/20 bg-red-500/10 px-2 py-0.5 rounded-full flex-shrink-0">Warning #{details.warnCount ?? "?"}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Friends modal */}
      {friendsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setFriendsOpen(false)} />
          <div className="relative bg-[#1a1a2e] border border-white/10 rounded-2xl w-full max-w-lg max-h-[80vh] flex flex-col shadow-2xl">
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Users2 className="w-4 h-4 text-purple-400" />
                <span className="font-semibold text-white text-sm">
                  Friends
                  {!friendsLoading && (
                    <span className="ml-2 text-xs text-slate-500 font-normal">{friendsList.length} total</span>
                  )}
                </span>
              </div>
              <button onClick={() => setFriendsOpen(false)} className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 transition">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="overflow-y-auto flex-1 px-2 py-2">
              {friendsLoading && (
                <div className="flex items-center justify-center py-10 text-slate-500 gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin" /> Loading…
                </div>
              )}
              {!friendsLoading && friendsList.length === 0 && (
                <div className="flex flex-col items-center justify-center py-10 text-slate-600">
                  <Users2 className="w-8 h-8 mb-2 opacity-30" />
                  <p className="text-sm">No friends yet</p>
                </div>
              )}
              {!friendsLoading && friendsList.map(friend => (
                <div
                  key={friend.id}
                  className="flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-white/5 transition group"
                >
                  {/* Avatar */}
                  <div className="flex-shrink-0">
                    {friend.avatarUrl ? (
                      <img src={friend.avatarUrl} alt="" className="w-9 h-9 rounded-full object-cover" />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-purple-600/30 flex items-center justify-center text-purple-300 text-sm font-bold">
                        {(friend.displayName || friend.username).charAt(0).toUpperCase()}
                      </div>
                    )}
                  </div>
                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-semibold text-white truncate">
                        {friend.displayName || friend.username}
                      </span>
                      {friend.isPremium && (
                        <span className="text-[10px] bg-yellow-500/20 text-yellow-400 px-1.5 py-0.5 rounded-full border border-yellow-500/30">Premium</span>
                      )}
                      {friend.isBanned && (
                        <span className="text-[10px] bg-red-500/20 text-red-400 px-1.5 py-0.5 rounded-full border border-red-500/30">Banned</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-xs text-slate-500">@{friend.username}</span>
                      {friend.friendsSince && (
                        <span className="text-xs text-slate-600">· Friends since {new Date(friend.friendsSince).toLocaleDateString()}</span>
                      )}
                    </div>
                  </div>
                  {/* Link to their admin profile */}
                  <button
                    onClick={() => { setFriendsOpen(false); navigate(`/users/${friend.id}`); }}
                    className="opacity-0 group-hover:opacity-100 transition px-3 py-1.5 rounded-lg border border-white/10 text-xs text-slate-400 hover:border-purple-500/50 hover:text-purple-400 flex items-center gap-1"
                  >
                    <User className="w-3 h-3" /> Profile
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
