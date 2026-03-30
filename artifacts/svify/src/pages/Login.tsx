import { useState } from "react";
import { useLocation } from "wouter";
import { login } from "@/lib/authService";
import { useAuthStore } from "@/store/useAuthStore";
import { Eye, EyeOff, Music2 } from "lucide-react";

export default function Login() {
  const [, navigate] = useLocation();
  const { init } = useAuthStore();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;

    setIsLoading(true);
    setError("");

    try {
      await login(email, password);
      await init();
      navigate("/");
    } catch (err: any) {
      setError(err?.message || "Invalid email or password. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#121212] flex flex-col items-center justify-center px-4">
      <div className="flex items-center gap-2 mb-10">
        <div className="w-10 h-10 bg-primary rounded-full flex items-center justify-center">
          <Music2 className="w-5 h-5 text-black fill-current" />
        </div>
        <span className="text-2xl font-extrabold tracking-tight text-white">Svify</span>
      </div>

      <div className="w-full max-w-sm">
        <h1 className="text-3xl font-bold text-white text-center mb-8">Log in to Svify</h1>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-semibold text-white">Email address</label>
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="name@domain.com"
              className="w-full bg-[#3E3E3E] text-white placeholder:text-[#B3B3B3] rounded-md px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-primary transition"
              required
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold text-white">Password</label>
              <button
                type="button"
                onClick={() => navigate("/forgot-password")}
                className="text-xs text-[#B3B3B3] hover:text-white underline transition"
              >
                Forgot your password?
              </button>
            </div>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Password"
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
          </div>

          {error && (
            <p className="text-red-400 text-sm text-center bg-red-900/20 rounded-md px-3 py-2">{error}</p>
          )}

          <button
            type="submit"
            disabled={isLoading || !email || !password}
            className="mt-2 w-full bg-primary hover:bg-primary/90 active:scale-[0.98] text-black font-bold rounded-full py-3.5 text-sm transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? "Logging in…" : "Log In"}
          </button>
        </form>

        <div className="flex items-center gap-3 my-6">
          <div className="flex-1 h-px bg-white/10" />
          <span className="text-xs text-[#B3B3B3]">or</span>
          <div className="flex-1 h-px bg-white/10" />
        </div>

        <p className="text-sm text-[#B3B3B3] text-center">
          Don't have an account?{" "}
          <button
            onClick={() => navigate("/signup")}
            className="text-white font-semibold underline hover:text-primary transition"
          >
            Sign up for Svify
          </button>
        </p>
      </div>
    </div>
  );
}
