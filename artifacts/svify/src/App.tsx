import { useEffect } from "react";
import { Switch, Route, Router as WouterRouter, useLocation, useParams } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuthStore } from "@/store/useAuthStore";
import Layout from "@/components/Layout";

// Auth pages
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import ProfileSetup from "./pages/ProfileSetup";
import ProtectedRoute from "./components/ProtectedRoute";

// App pages
import Home from "./pages/Home";
import Search from "./pages/Search";
import PlaylistDetail from "./pages/PlaylistDetail";
import ArtistDetail from "./pages/ArtistDetail";
import Library from "./pages/Library";
import Profile from "./pages/Profile";
import UserPublicProfile from "./pages/UserPublicProfile";
import Recents from "./pages/Recents";
import ListeningStats from "./pages/ListeningStats";
import NotFound from "@/pages/not-found";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

// Redirect /user/:id → /:username for backward compatibility
function UserLegacyRedirect() {
  const { id } = useParams<{ id: string }>();
  const [, navigate] = useLocation();
  const { user } = useAuthStore();

  useEffect(() => {
    if (!id) return;
    fetch(`${BASE}/users/${id}/profile`, {
      headers: { "x-user-id": user?.id ?? "" },
    })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (data?.profile?.username) {
          navigate(`/${encodeURIComponent(data.profile.username)}`, { replace: true });
        } else {
          navigate("/", { replace: true });
        }
      })
      .catch(() => navigate("/", { replace: true }));
  }, [id]);

  return null;
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

function AuthRedirect({ component: Component, redirectIfAuth = false }: { component: React.ComponentType; redirectIfAuth?: boolean }) {
  const [, navigate] = useLocation();
  const { isAuthenticated, isLoading } = useAuthStore();

  useEffect(() => {
    if (!isLoading && isAuthenticated && redirectIfAuth) {
      navigate("/");
    }
  }, [isLoading, isAuthenticated]);

  if (isLoading) return null;
  if (isAuthenticated && redirectIfAuth) return null;
  return <Component />;
}

// Single persistent Layout instance wrapping all protected routes.
// This ensures Player never unmounts during navigation, so music keeps playing.
function ProtectedApp() {
  return (
    <Layout>
      <Switch>
        <Route path="/">
          <ProtectedRoute component={Home} requireProfileSetup />
        </Route>
        <Route path="/search">
          <ProtectedRoute component={Search} requireProfileSetup />
        </Route>
        <Route path="/library">
          <ProtectedRoute component={Library} requireProfileSetup />
        </Route>
        <Route path="/playlist/:id">
          <ProtectedRoute component={PlaylistDetail} requireProfileSetup />
        </Route>
        <Route path="/album/:id">
          <ProtectedRoute component={PlaylistDetail} requireProfileSetup />
        </Route>
        <Route path="/artist/:id">
          <ProtectedRoute component={ArtistDetail} requireProfileSetup />
        </Route>
        <Route path="/profile">
          <ProtectedRoute component={Profile} requireProfileSetup />
        </Route>
        <Route path="/user/:id">
          <ProtectedRoute component={UserLegacyRedirect} requireProfileSetup />
        </Route>
        <Route path="/recents">
          <ProtectedRoute component={Recents} requireProfileSetup />
        </Route>
        <Route path="/listening-stats">
          <ProtectedRoute component={ListeningStats} requireProfileSetup />
        </Route>
        <Route path="/:username">
          <ProtectedRoute component={UserPublicProfile} requireProfileSetup />
        </Route>
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

function Router() {
  const { init } = useAuthStore();

  useEffect(() => {
    init();
  }, []);

  return (
    <Switch>
      {/* Auth routes — no Layout */}
      <Route path="/login">
        <AuthRedirect component={Login} redirectIfAuth />
      </Route>
      <Route path="/signup">
        <AuthRedirect component={Signup} redirectIfAuth />
      </Route>
      <Route path="/forgot-password">
        <AuthRedirect component={ForgotPassword} redirectIfAuth />
      </Route>
      <Route path="/reset-password" component={ResetPassword} />
      <Route path="/profile-setup" component={ProfileSetup} />

      {/* All other routes share one persistent Layout */}
      <Route component={ProtectedApp} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
