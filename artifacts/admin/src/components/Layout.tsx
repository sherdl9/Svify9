import { Link, useLocation } from "wouter";
import { useAdminStore } from "@/store/useAdminStore";
import { logout as apiLogout } from "@/lib/api";
import {
  LayoutDashboard, Users, Settings, ScrollText, Database, LogOut, ShieldCheck,
  Menu, X, Terminal, Palette, ShieldAlert, User, ChevronDown, UserCheck,
  SlidersHorizontal, FolderOpen, Mail
} from "lucide-react";
import { useState } from "react";

const navItems = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard, perm: null },
  { href: "/users", label: "Users", icon: Users, perm: null },
  { href: "/admins", label: "Admins", icon: ShieldAlert, perm: "admins" },
  { href: "/roles", label: "Roles", icon: UserCheck, perm: "admins" },
  { href: "/config", label: "Config", icon: SlidersHorizontal, perm: null },
  { href: "/email", label: "Email", icon: Mail, perm: null },
  { href: "/files", label: "File Manager", icon: FolderOpen, perm: null },
  { href: "/settings", label: "Settings", icon: Settings, perm: null },
  { href: "/interface", label: "Interface", icon: Palette, perm: null },
  { href: "/system", label: "System", icon: Terminal, perm: null },
  { href: "/log", label: "Audit Log", icon: ScrollText, perm: null },
  { href: "/database", label: "Database", icon: Database, perm: null },
];

function hasPermission(admin: any, resource: string): boolean {
  if (!admin) return false;
  if (admin.role === "master") return true;
  try {
    const perms = JSON.parse(admin.permissions || "{}");
    return resource in perms && perms[resource].length > 0;
  } catch { return false; }
}

export default function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { admin, logout } = useAdminStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const handleLogout = async () => {
    await apiLogout();
    logout();
  };

  const NavLink = ({ href, label, icon: Icon }: { href: string; label: string; icon: any }) => {
    const active = location === href || (href !== "/" && location.startsWith(href));
    return (
      <Link
        href={href}
        onClick={() => setMobileOpen(false)}
        className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
          active
            ? "bg-emerald-600/20 text-emerald-400 border border-emerald-600/30"
            : "text-slate-400 hover:text-white hover:bg-white/5"
        }`}
      >
        <Icon className="w-4 h-4 flex-shrink-0" />
        {label}
      </Link>
    );
  };

  const visibleNav = navItems.filter(item =>
    !item.perm || hasPermission(admin, item.perm)
  );

  const sidebar = (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-2.5 px-4 py-5 border-b border-white/5">
        <div className="w-8 h-8 bg-emerald-500 rounded-lg flex items-center justify-center">
          <ShieldCheck className="w-4 h-4 text-white" />
        </div>
        <div>
          <p className="text-sm font-bold text-white">Svify Admin</p>
          <p className="text-xs text-slate-500 capitalize">{admin?.role || "loading…"}</p>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {visibleNav.map(item => <NavLink key={item.href} {...item} />)}
      </nav>

      <div className="p-3 border-t border-white/5">
        <div className="relative mb-1">
          <button
            onClick={() => setProfileOpen(v => !v)}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-slate-400 hover:text-white hover:bg-white/5 transition w-full"
          >
            <div className="w-6 h-6 rounded-full bg-emerald-600 flex items-center justify-center flex-shrink-0">
              <User className="w-3 h-3 text-white" />
            </div>
            <span className="flex-1 text-left truncate">{admin?.username || "—"}</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${profileOpen ? "rotate-180" : ""}`} />
          </button>
          {profileOpen && (
            <div className="absolute bottom-full left-0 right-0 mb-1 bg-[#1a1a1a] border border-white/10 rounded-lg py-1 shadow-xl z-10">
              <Link
                href="/account"
                onClick={() => { setProfileOpen(false); setMobileOpen(false); }}
                className="flex items-center gap-2 px-3 py-2 text-sm text-slate-300 hover:bg-white/5 transition"
              >
                <User className="w-3.5 h-3.5" /> Account Settings
              </Link>
              <button onClick={handleLogout} className="flex items-center gap-2 px-3 py-2 text-sm text-red-400 hover:bg-red-500/10 transition w-full">
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0D0D0D] text-white flex">
      <aside className="hidden md:flex flex-col w-56 border-r border-white/5 bg-[#111] flex-shrink-0">
        {sidebar}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="w-56 bg-[#111] border-r border-white/5 flex flex-col">
            {sidebar}
          </div>
          <div className="flex-1 bg-black/60" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="md:hidden flex items-center gap-3 px-4 py-3 border-b border-white/5 bg-[#111]">
          <button onClick={() => setMobileOpen(v => !v)} className="text-slate-400 hover:text-white">
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span className="text-sm font-semibold text-white">Svify Admin</span>
          </div>
        </header>
        <main className={`flex-1 overflow-auto ${location === "/interface" ? "p-0 overflow-hidden flex flex-col" : "p-4 md:p-6"}`} onClick={() => setProfileOpen(false)}>
          {children}
        </main>
      </div>
    </div>
  );
}
