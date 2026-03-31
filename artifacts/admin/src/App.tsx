import { useEffect } from "react";
import { Switch, Route, Router as WouterRouter } from "wouter";
import { useAdminStore } from "@/store/useAdminStore";
import Layout from "@/components/Layout";
import LoginPage from "@/pages/LoginPage";
import Dashboard from "@/pages/Dashboard";
import UsersPage from "@/pages/Users";
import UserDetail from "@/pages/UserDetail";
import SettingsPage from "@/pages/SettingsPage";
import AdminLog from "@/pages/AdminLog";
import DatabasePage from "@/pages/DatabasePage";
import AdminsPage from "@/pages/AdminsPage";
import RolesPage from "@/pages/RolesPage";
import SystemPage from "@/pages/SystemPage";
import InterfacePage from "@/pages/InterfacePage";
import AccountPage from "@/pages/AccountPage";
import ConfigPage from "@/pages/ConfigPage";
import FileManagerPage from "@/pages/FileManagerPage";
import EmailPage from "@/pages/EmailPage";

function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[50vh] text-center">
      <p className="text-5xl font-bold text-white/20 mb-3">404</p>
      <p className="text-slate-400">Page not found</p>
    </div>
  );
}

function Loading() {
  return (
    <div className="min-h-screen bg-[#0D0D0D] flex items-center justify-center">
      <div className="flex items-center gap-3 text-slate-400">
        <div className="w-5 h-5 border-2 border-emerald-500/30 border-t-emerald-500 rounded-full animate-spin" />
        <span className="text-sm">Loading…</span>
      </div>
    </div>
  );
}

function App() {
  const { isAuthenticated, loading, refresh } = useAdminStore();
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");

  useEffect(() => {
    refresh();
  }, []);

  if (loading) return <Loading />;

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  return (
    <WouterRouter base={base}>
      <Layout>
        <Switch>
          <Route path="/" component={Dashboard} />
          <Route path="/users" component={UsersPage} />
          <Route path="/users/:id" component={UserDetail} />
          <Route path="/admins" component={AdminsPage} />
          <Route path="/roles" component={RolesPage} />
          <Route path="/config" component={ConfigPage} />
          <Route path="/files" component={FileManagerPage} />
          <Route path="/settings" component={SettingsPage} />
          <Route path="/interface" component={InterfacePage} />
          <Route path="/system" component={SystemPage} />
          <Route path="/log" component={AdminLog} />
          <Route path="/database" component={DatabasePage} />
          <Route path="/account" component={AccountPage} />
          <Route path="/email" component={EmailPage} />
          <Route component={NotFound} />
        </Switch>
      </Layout>
    </WouterRouter>
  );
}

export default App;
