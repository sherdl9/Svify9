import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useAdminStore } from "@/store/useAdminStore";
import { login, resetPassword } from "@/lib/api";
import { ShieldCheck, Eye, EyeOff, ArrowLeft } from "lucide-react";

type Mode = "login" | "forgot" | "reset";

export default function LoginPage() {
  const { login: storeLogin } = useAdminStore();
  const [, navigate] = useLocation();

  const [mode, setMode] = useState<Mode>("login");
  const [loginField, setLoginField] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState<any>(null);
  const [resetToken, setResetToken] = useState("");

  useEffect(() => {
    // Check URL for reset token e.g. /admin/?reset=<token>
    const params = new URLSearchParams(window.location.search);
    const token = params.get("reset");
    if (token) { setResetToken(token); setMode("reset"); }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginField.trim() || !password) return;
    setLoading(true);
    setError("");
    try {
      const data = await login(loginField.trim(), password);
      storeLogin(data.token, data.admin);
    } catch (e: any) {
      setError(e.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginField.trim()) return;
    setLoading(true);
    setError("");
    try {
      const data = await (await import("@/lib/api")).forgotPassword(loginField.trim());
      setInfo(data);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetToken || !newPassword) return;
    setLoading(true);
    setError("");
    try {
      await resetPassword(resetToken, newPassword);
      setMode("login");
      setInfo({ message: "Password reset successfully. You can now log in." });
      setResetToken("");
      window.history.replaceState({}, "", window.location.pathname);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0D0D0D] flex flex-col items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <div className="w-14 h-14 bg-emerald-600 rounded-2xl flex items-center justify-center mb-4">
            <ShieldCheck className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-white">Svify Admin</h1>
          <p className="text-sm text-slate-400 mt-1">
            {mode === "login" && "Sign in to the control panel"}
            {mode === "forgot" && "Reset your password"}
            {mode === "reset" && "Set a new password"}
          </p>
        </div>

        {mode !== "login" && (
          <button onClick={() => { setMode("login"); setInfo(null); setError(""); }} className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-white mb-5 transition">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to sign in
          </button>
        )}

        {error && <div className="bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg px-4 py-3 text-sm mb-4">{error}</div>}
        {info && !error && (
          <div className={`border rounded-lg px-4 py-3 text-sm mb-4 space-y-1 ${
            info.smtpFallback
              ? "bg-amber-500/10 border-amber-500/20 text-amber-300"
              : "bg-emerald-500/10 border-emerald-500/20 text-emerald-300"
          }`}>
            <p>{info.message}</p>
            {info.smtpFallback && info.resetLink && (
              <div className="mt-2 space-y-2">
                <p className="text-xs text-slate-400">Open this link in your browser to reset your password:</p>
                <a
                  href={info.resetLink}
                  className="bg-white/5 text-amber-200 text-xs px-2 py-1.5 rounded block break-all hover:bg-white/10 transition font-mono"
                >
                  {info.resetLink}
                </a>
                <p className="text-xs text-slate-500">
                  To receive this by email in the future, configure SMTP in Admin → Config → Email (SMTP) and set a real email address on your admin account.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Login Form */}
        {mode === "login" && (
          <form onSubmit={handleLogin} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-slate-300">Login</label>
              <input
                type="text"
                value={loginField}
                onChange={e => setLoginField(e.target.value)}
                placeholder="Login"
                className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-4 py-3 text-sm outline-none focus:border-emerald-500/50 transition"
                autoFocus
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-slate-300">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-4 py-3 pr-12 text-sm outline-none focus:border-emerald-500/50 transition"
                />
                <button type="button" onClick={() => setShowPassword(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition">
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={loading || !loginField.trim() || !password}
              className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-lg py-3 text-sm transition disabled:opacity-50"
            >
              {loading ? "Signing in…" : "Sign In"}
            </button>
            <button type="button" onClick={() => { setMode("forgot"); setError(""); setInfo(null); }} className="text-sm text-slate-500 hover:text-slate-300 text-center transition">
              Forgot password?
            </button>
          </form>
        )}

        {/* Forgot Password Form */}
        {mode === "forgot" && (
          <form onSubmit={handleForgot} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-slate-300">Login</label>
              <input
                type="text"
                value={loginField}
                onChange={e => setLoginField(e.target.value)}
                placeholder="Login"
                className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-4 py-3 text-sm outline-none focus:border-emerald-500/50 transition"
                autoFocus
              />
            </div>
            <button
              type="submit"
              disabled={loading || !loginField.trim()}
              className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-lg py-3 text-sm transition disabled:opacity-50"
            >
              {loading ? "Sending…" : "Send Reset Email"}
            </button>
          </form>
        )}

        {/* Reset Password Form */}
        {mode === "reset" && (
          <form onSubmit={handleReset} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-slate-300">Reset Token</label>
              <input
                type="text"
                value={resetToken}
                onChange={e => setResetToken(e.target.value)}
                placeholder="Paste your reset token"
                className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-4 py-3 text-sm outline-none focus:border-emerald-500/50 transition font-mono"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-slate-300">New Password</label>
              <input
                type="password"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-4 py-3 text-sm outline-none focus:border-emerald-500/50 transition"
              />
            </div>
            <button
              type="submit"
              disabled={loading || !resetToken || newPassword.length < 8}
              className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-lg py-3 text-sm transition disabled:opacity-50"
            >
              {loading ? "Resetting…" : "Set New Password"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
