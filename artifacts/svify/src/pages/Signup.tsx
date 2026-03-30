import { useState } from "react";
import { useLocation } from "wouter";
import { signUp } from "@/lib/authService";
import { useAuthStore } from "@/store/useAuthStore";
import { Eye, EyeOff, Music2, Check } from "lucide-react";

const passwordRules = [
  { label: "At least 8 characters", test: (p: string) => p.length >= 8 },
  { label: "One uppercase letter", test: (p: string) => /[A-Z]/.test(p) },
  { label: "One number", test: (p: string) => /[0-9]/.test(p) },
];

export default function Signup() {
  const [, navigate] = useLocation();
  const { init } = useAuthStore();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const allRulesMet = passwordRules.every(r => r.test(password));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !email || !password || !allRulesMet) return;

    setIsLoading(true);
    setError("");

    try {
      await signUp(email, password, name);
      await init();
      navigate("/profile-setup");
    } catch (err: any) {
      setError(err?.message || "Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#121212] flex flex-col items-center justify-center px-4 py-10">
      <div className="flex items-center gap-2 mb-10">
        <div className="w-10 h-10 bg-primary rounded-full flex items-center justify-center">
          <Music2 className="w-5 h-5 text-black fill-current" />
        </div>
        <span className="text-2xl font-extrabold tracking-tight text-white">Svify</span>
      </div>

      <div className="w-full max-w-sm">
        <h1 className="text-3xl font-bold text-white text-center mb-2">Create your account</h1>
        <p className="text-[#B3B3B3] text-sm text-center mb-8">Listen to music. Discover new artists. Share your taste.</p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-semibold text-white">Your name</label>
            <input
              type="text"
              autoComplete="name"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="How should we call you?"
              className="w-full bg-[#3E3E3E] text-white placeholder:text-[#B3B3B3] rounded-md px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-primary transition"
              required
            />
          </div>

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
            <label className="text-sm font-semibold text-white">Password</label>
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
                  <div key={rule.label} className={`flex items-center gap-2 text-xs transition-colors ${rule.test(password) ? 'text-primary' : 'text-[#B3B3B3]'}`}>
                    <div className={`w-4 h-4 rounded-full border flex items-center justify-center flex-shrink-0 transition-colors ${rule.test(password) ? 'bg-primary border-primary' : 'border-[#B3B3B3]'}`}>
                      {rule.test(password) && <Check className="w-2.5 h-2.5 text-black" strokeWidth={3} />}
                    </div>
                    {rule.label}
                  </div>
                ))}
              </div>
            )}
          </div>

          {error && (
            <p className="text-red-400 text-sm text-center bg-red-900/20 rounded-md px-3 py-2">{error}</p>
          )}

          <button
            type="submit"
            disabled={isLoading || !name || !email || !allRulesMet}
            className="mt-2 w-full bg-primary hover:bg-primary/90 active:scale-[0.98] text-black font-bold rounded-full py-3.5 text-sm transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? "Creating account…" : "Create account"}
          </button>
        </form>

        <div className="flex items-center gap-3 my-6">
          <div className="flex-1 h-px bg-white/10" />
          <span className="text-xs text-[#B3B3B3]">or</span>
          <div className="flex-1 h-px bg-white/10" />
        </div>

        <p className="text-sm text-[#B3B3B3] text-center">
          Already have an account?{" "}
          <button
            onClick={() => navigate("/login")}
            className="text-white font-semibold underline hover:text-primary transition"
          >
            Log in
          </button>
        </p>

        <p className="text-xs text-[#B3B3B3] text-center mt-6 leading-relaxed">
          By creating an account, you agree to Svify's{" "}
          <span className="underline cursor-pointer hover:text-white">Terms of Service</span> and{" "}
          <span className="underline cursor-pointer hover:text-white">Privacy Policy</span>.
        </p>
      </div>
    </div>
  );
}
