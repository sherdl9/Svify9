import { useEffect } from "react";
import { useLocation } from "wouter";
import { useAuthStore } from "@/store/useAuthStore";
import { Music2 } from "lucide-react";

interface ProtectedRouteProps {
  component: React.ComponentType;
  requireProfileSetup?: boolean;
}

export default function ProtectedRoute({ component: Component, requireProfileSetup = false }: ProtectedRouteProps) {
  const [, navigate] = useLocation();
  const { isAuthenticated, isLoading, profile } = useAuthStore();

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      navigate("/login");
      return;
    }
    if (requireProfileSetup && !profile?.isSetupComplete) {
      navigate("/profile-setup");
    }
  }, [isLoading, isAuthenticated, profile, requireProfileSetup]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#121212] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 bg-primary rounded-full flex items-center justify-center animate-pulse">
            <Music2 className="w-6 h-6 text-black fill-current" />
          </div>
          <p className="text-[#B3B3B3] text-sm">Loading Svify…</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) return null;

  return <Component />;
}
