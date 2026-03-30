import { useState } from "react";
import { useLocation } from "wouter";
import { sendPasswordRecovery } from "@/lib/authService";
import { Music2, ArrowLeft, Mail, CheckCircle2 } from "lucide-react";

export default function ForgotPassword() {
  const [, navigate] = useLocation();

  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;

    setIsLoading(true);
    setError("");

    try {
      await sendPasswordRecovery(email);
      setSent(true);
    } catch (err: any) {
      setError(err?.message || "Something went wrong. Please try again.");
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
        {!sent ? (
          <>
            <button
              onClick={() => navigate("/login")}
              className="flex items-center gap-1.5 text-sm text-[#B3B3B3] hover:text-white transition mb-6"
            >
              <ArrowLeft className="w-4 h-4" /> Back to login
            </button>

            <h1 className="text-3xl font-bold text-white mb-2">Reset your password</h1>
            <p className="text-[#B3B3B3] text-sm mb-8">
              Enter your Svify email address and we'll send you a link to reset your password.
            </p>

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

              {error && (
                <p className="text-red-400 text-sm text-center bg-red-900/20 rounded-md px-3 py-2">{error}</p>
              )}

              <button
                type="submit"
                disabled={isLoading || !email}
                className="mt-2 w-full bg-primary hover:bg-primary/90 active:scale-[0.98] text-black font-bold rounded-full py-3.5 text-sm transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading ? "Sending…" : "Send reset link"}
              </button>
            </form>
          </>
        ) : (
          <div className="flex flex-col items-center text-center gap-5">
            <div className="w-16 h-16 bg-primary/15 rounded-full flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-white mb-2">Check your email</h1>
              <p className="text-[#B3B3B3] text-sm leading-relaxed">
                If an account exists for <span className="text-white font-medium">{email}</span>,
                a password reset link has been sent. Check your inbox.
              </p>
              <p className="text-[#B3B3B3] text-xs mt-3">
                Didn't get it? Check your spam folder or{" "}
                <button
                  onClick={() => setSent(false)}
                  className="text-white underline hover:text-primary transition"
                >
                  try again
                </button>
              </p>
            </div>

            <div className="flex items-center gap-2 mt-2">
              <Mail className="w-4 h-4 text-[#B3B3B3]" />
              <span className="text-xs text-[#B3B3B3]">The link expires in 1 hour</span>
            </div>

            <button
              onClick={() => navigate("/login")}
              className="w-full bg-white/10 hover:bg-white/20 text-white font-semibold rounded-full py-3 text-sm transition mt-2"
            >
              Back to login
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
