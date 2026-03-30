import { useEffect, useState } from "react";
import { useLocation, useParams } from "wouter";
import { getUser, updateUser, deleteUser, revokeUserSessions, warnUser } from "@/lib/api";
import {
  ArrowLeft, Crown, Ban, ShieldAlert, LogOut, Trash2, RefreshCw, Check, X,
  User, Globe, Monitor, AlertTriangle
} from "lucide-react";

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
  bio: string | null;
  resetToken: string | null;
  resetTokenExpiresAt: string | null;
  sessions: Array<{
    id: string;
    ipAddress: string | null;
    userAgent: string | null;
    createdAt: string | null;
    expiresAt: string | null;
  }>;
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">{label}</p>
      <p className="text-sm text-white">{value || <span className="text-slate-600">—</span>}</p>
    </div>
  );
}

export default function UserDetail() {
  const { id } = useParams<{ id: string }>();
  const [, navigate] = useLocation();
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
  const [suspensionReason, setSuspensionReason] = useState("");
  const [suspendedUntil, setSuspendedUntil] = useState("");
  const [warnReason, setWarnReason] = useState("");
  const [showWarnForm, setShowWarnForm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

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
      setSuspensionReason(data.suspensionReason || "");
      setSuspendedUntil(data.suspendedUntil ? new Date(data.suspendedUntil).toISOString().split("T")[0] : "");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (id) load(); }, [id]);

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 3000); };

  const handleSave = async () => {
    setSaving(true);
    try {
      const updates: any = { isPremium, role, status, displayName, username, email };
      if (status === "suspended") {
        updates.suspensionReason = suspensionReason;
        updates.suspendedUntil = suspendedUntil || null;
      }
      await updateUser(id!, updates);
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

      {/* Details */}
      <div className="bg-[#111] border border-white/5 rounded-xl p-5 mb-4">
        <h2 className="text-sm font-semibold text-white mb-4">Account Info</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <Field label="Status" value={
            <span className={user.status === "active" ? "text-emerald-400" : "text-red-400"}>
              {user.status.charAt(0).toUpperCase() + user.status.slice(1)}
            </span>
          } />
          <Field label="Role" value={user.role} />
          <Field label="Premium" value={user.isPremium ? "Yes" : "No"} />
          <Field label="Warn Count" value={user.warnCount} />
          <Field label="Last IP" value={<span className="font-mono text-xs">{user.lastIp}</span>} />
          <Field label="Last Seen" value={user.lastSeenAt ? new Date(user.lastSeenAt).toLocaleString() : null} />
          {user.status === "suspended" && <>
            <Field label="Suspended Until" value={user.suspendedUntil ? new Date(user.suspendedUntil).toLocaleDateString() : "Indefinite"} />
            <Field label="Suspension Reason" value={user.suspensionReason} />
          </>}
          <Field label="Joined" value={user.createdAt ? new Date(user.createdAt).toLocaleDateString() : null} />
        </div>
      </div>

      {/* Edit form */}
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

        <div className="flex items-center gap-3 mt-4">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isPremium}
              onChange={e => setIsPremium(e.target.checked)}
              className="w-4 h-4 rounded accent-emerald-500"
            />
            <span className="text-sm text-slate-300 flex items-center gap-1.5"><Crown className="w-3.5 h-3.5 text-yellow-400" /> Premium</span>
          </label>
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          className="mt-4 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold rounded-lg px-4 py-2 transition disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save Changes"}
        </button>
      </div>

      {/* Actions */}
      <div className="bg-[#111] border border-white/5 rounded-xl p-5 mb-4">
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

      {/* Sessions */}
      <div className="bg-[#111] border border-white/5 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
          <Monitor className="w-4 h-4 text-slate-400" /> Active Sessions ({user.sessions.length})
        </h2>
        {user.sessions.length === 0 ? (
          <p className="text-sm text-slate-500">No active sessions</p>
        ) : (
          <div className="space-y-2">
            {user.sessions.map(s => (
              <div key={s.id} className="bg-white/[0.02] border border-white/5 rounded-lg px-3 py-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Globe className="w-3.5 h-3.5 text-slate-500" />
                    <span className="text-xs font-mono text-slate-400">{s.ipAddress || "—"}</span>
                  </div>
                  <span className="text-xs text-slate-600">Expires {s.expiresAt ? new Date(s.expiresAt).toLocaleDateString() : "—"}</span>
                </div>
                <p className="text-xs text-slate-600 mt-1 truncate">{s.userAgent || "Unknown device"}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
