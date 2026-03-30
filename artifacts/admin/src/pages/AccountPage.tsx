import { useState } from "react";
import { useAdminStore } from "@/store/useAdminStore";
import { changePassword } from "@/lib/api";
import { setToken } from "@/lib/api";
import { Check, Eye, EyeOff, Lock, User, Shield } from "lucide-react";

function Badge({ label }: { label: string }) {
  return <span className="text-xs px-2 py-0.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 font-medium capitalize">{label}</span>;
}

export default function AccountPage() {
  const { admin, login } = useAdminStore();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) { setError("Passwords do not match"); return; }
    if (newPassword.length < 8) { setError("Password must be at least 8 characters"); return; }
    setSaving(true);
    setError("");
    try {
      const data = await changePassword(currentPassword, newPassword);
      // Update token since all sessions were revoked and a new one was issued
      if (data.token) {
        setToken(data.token);
        if (admin) login(data.token, admin);
      }
      setMsg("Password changed successfully");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setTimeout(() => setMsg(""), 4000);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const getPermissions = () => {
    if (!admin) return {};
    if (admin.role === "master") return { all: ["full access"] };
    try { return JSON.parse(admin.permissions || "{}"); } catch { return {}; }
  };

  const perms = getPermissions();

  return (
    <div className="max-w-xl">
      <div className="mb-6">
        <h1 className="text-xl font-bold text-white">Account Settings</h1>
        <p className="text-sm text-slate-400 mt-0.5">Manage your admin account</p>
      </div>

      {/* Profile info */}
      <div className="bg-[#111] border border-white/5 rounded-xl p-5 mb-4">
        <h2 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
          <User className="w-4 h-4 text-slate-400" /> Profile
        </h2>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-xs text-slate-500 mb-1">Username</p>
            <p className="text-sm text-white font-mono">{admin?.username}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500 mb-1">Email</p>
            <p className="text-sm text-white">{admin?.email}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500 mb-1">Role</p>
            <Badge label={admin?.role || "—"} />
          </div>
          <div>
            <p className="text-xs text-slate-500 mb-1">Last Login</p>
            <p className="text-sm text-slate-300">{admin?.lastLoginAt ? new Date(admin.lastLoginAt).toLocaleString() : "—"}</p>
          </div>
        </div>
      </div>

      {/* Permissions */}
      <div className="bg-[#111] border border-white/5 rounded-xl p-5 mb-4">
        <h2 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
          <Shield className="w-4 h-4 text-slate-400" /> Permissions
        </h2>
        {admin?.role === "master" ? (
          <div className="flex items-center gap-2">
            <span className="text-sm text-emerald-400">Full access</span>
            <span className="text-xs text-slate-500">— master accounts have unrestricted access</span>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {Object.entries(perms).map(([resource, actions]) => (
              <div key={resource} className="bg-white/5 border border-white/10 rounded-lg px-3 py-2">
                <p className="text-xs font-medium text-white capitalize mb-1">{resource}</p>
                <div className="flex flex-wrap gap-1">
                  {(actions as string[]).map(a => (
                    <span key={a} className="text-xs text-slate-400 bg-white/5 px-1.5 py-0.5 rounded">{a}</span>
                  ))}
                </div>
              </div>
            ))}
            {Object.keys(perms).length === 0 && <p className="text-sm text-slate-500">No permissions assigned</p>}
          </div>
        )}
      </div>

      {/* Change password */}
      <div className="bg-[#111] border border-white/5 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
          <Lock className="w-4 h-4 text-slate-400" /> Change Password
        </h2>

        {error && <div className="bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg px-3 py-2.5 text-sm mb-4">{error}</div>}
        {msg && <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-lg px-3 py-2.5 text-sm mb-4 flex items-center gap-2"><Check className="w-4 h-4" />{msg}</div>}

        <form onSubmit={handleChangePassword} className="flex flex-col gap-3">
          <div className="relative">
            <input
              type={showCurrent ? "text" : "password"}
              value={currentPassword}
              onChange={e => setCurrentPassword(e.target.value)}
              placeholder="Current password"
              className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-4 py-2.5 pr-12 text-sm outline-none focus:border-emerald-500/50 transition"
            />
            <button type="button" onClick={() => setShowCurrent(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500">
              {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <div className="relative">
            <input
              type={showNew ? "text" : "password"}
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              placeholder="New password (min. 8 characters)"
              className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-4 py-2.5 pr-12 text-sm outline-none focus:border-emerald-500/50 transition"
            />
            <button type="button" onClick={() => setShowNew(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500">
              {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <input
            type="password"
            value={confirmPassword}
            onChange={e => setConfirmPassword(e.target.value)}
            placeholder="Confirm new password"
            className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-4 py-2.5 text-sm outline-none focus:border-emerald-500/50 transition"
          />
          <button
            type="submit"
            disabled={saving || !currentPassword || !newPassword || !confirmPassword}
            className="bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold rounded-lg px-4 py-2.5 transition disabled:opacity-50"
          >
            {saving ? "Saving…" : "Update Password"}
          </button>
        </form>
      </div>
    </div>
  );
}
