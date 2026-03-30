import { useState } from "react";
import { useLocation } from "wouter";
import { resetPassword } from "@/lib/authService";
import { Music2, Eye, EyeOff, CheckCircle2, Check } from "lucide-react";

const passwordRules = [
  { label: "At least 8 characters", test: (p: string) => p.length >= 8 },
  { label: "One uppercase letter", test: (p: string) => /[A-Z]/.test(p) },
  { label: "One number", test: (p: string) => /[0-9]/.test(p) },
];

export default function ResetPassword() {
  const [, navigate] = useLocation();

  const params = new URLSearchParams(window.location.search);
  const token = params.get("token") || "";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const allRulesMet = passwordRules.every(r => r.test(password));
  const passwordsMatch = password === confirmPassword && confirmPassword.length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allRulesMet || !passwordsMatch) return;

    setIsLoading(true);
    setError("");

    try {
      await resetPassword(token, password);
      setDone(true);
    } catch (err: any) {
      setError(err?.message || "This reset link may have expired. Please request a new one.");
    } finally {
      setIsLoading(false);
    }
  };

  if (!token) {
    return (
      <div className="min-h-screen bg-[#121212] flex flex-col items-center justify-center px-4 text-center">
        <div className="flex items-center gap-2 mb-8">
          <div className="w-10 h-10 bg-primary rounded-full flex items-center justify-center">
            <Music2 className="w-5 h-5 text-black fill-current" />
          </div>
          <span className="text-2xl font-extrabold text-white">Svify</span>
        </div>
        <h1 className="text-2xl font-bold text-white mb-3">Invalid reset link</h1>
        <p className="text-[#B3B3B3] text-sm mb-6">This password reset link is missing required information.</p>
        <button
          onClick={() => navigate("/forgot-password")}
          className="bg-primary hover:bg-primary/90 text-black font-bold rounded-full px-8 py-3 text-sm transition"
        >
          Request a new link
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#121212] flex flex-col items-center justify-center px-4">
      <div className="flex items-center gap-2 mb-10">
        <div className="w-10 h-10 bg-primary rounded-full flex items-center justify-center">
          <Music2 className="w-5 h-5 text-black fill-current" />
        </div>
        <span className="text-2xl font-extrabold tracking-tight text-white">Svify</span>
      </div>

      <div className="w-full max-w-sm">
        {!done ? (
          <>
            <h1 className="text-3xl font-bold text-white mb-2">Create new password</h1>
            <p className="text-[#B3B3B3] text-sm mb-8">Your new password must be different from your previous one.</p>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-semibold text-white">New password</label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="w-full bg-[#3E3E3E] text-white placeholder:text-[#B3B3B3] rounded-md px-4 py-3 pr-12 text-sm outline-none focus:ring-2 focus:ring-primary transition"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#B3B3B3] hover:text-white transition"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>

                {password.length > 0 && (
                  <div className="flex flex-col gap-1 mt-1">
                    {passwordRules.map(rule => (
                      <div
                        key={rule.label}
                        className={`flex items-center gap-2 text-xs transition-colors ${rule.test(password) ? "text-primary" : "text-[#B3B3B3]"}`}
                      >
                        <div className={`w-4 h-4 rounded-full border flex items-center justify-center flex-shrink-0 transition-colors ${rule.test(password) ? "bg-primary border-primary" : "border-[#B3B3B3]"}`}>
                          {rule.test(password) && <Check className="w-2.5 h-2.5 text-black" strokeWidth={3} />}
                        </div>
                        {rule.label}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-semibold text-white">Confirm password</label>
                <div className="relative">
                  <input
                    type={showConfirm ? "text" : "password"}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder="Repeat your new password"
                    className={`w-full bg-[#3E3E3E] text-white placeholder:text-[#B3B3B3] rounded-md px-4 py-3 pr-12 text-sm outline-none transition focus:ring-2 ${
                      confirmPassword.length > 0
                        ? passwordsMatch
                          ? "focus:ring-primary ring-1 ring-primary"
                          : "focus:ring-red-500 ring-1 ring-red-500"
                        : "focus:ring-primary"
                    }`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#B3B3B3] hover:text-white transition"
                  >
                    {showConfirm ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
                {confirmPassword.length > 0 && !passwordsMatch && (
                  <p className="text-xs text-red-400">Passwords don't match</p>
                )}
              </div>

              {error && (
                <p className="text-red-400 text-sm text-center bg-red-900/20 rounded-md px-3 py-2">{error}</p>
              )}

              <button
                type="submit"
                disabled={isLoading || !allRulesMet || !passwordsMatch}
                className="mt-2 w-full bg-primary hover:bg-primary/90 active:scale-[0.98] text-black font-bold rounded-full py-3.5 text-sm transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading ? "Saving…" : "Set new password"}
              </button>
            </form>
          </>
        ) : (
          <div className="flex flex-col items-center text-center gap-5">
            <div className="w-16 h-16 bg-primary/15 rounded-full flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-white mb-2">Password updated!</h1>
              <p className="text-[#B3B3B3] text-sm">
                Your password has been changed. You can now log in with your new password.
              </p>
            </div>
            <button
              onClick={() => navigate("/login")}
              className="w-full bg-primary hover:bg-primary/90 active:scale-[0.98] text-black font-bold rounded-full py-3.5 text-sm transition"
            >
              Go to login
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
