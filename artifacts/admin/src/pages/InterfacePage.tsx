import { useEffect, useState, useRef } from "react";
import { getSettings, updateSetting } from "@/lib/api";
import {
  Monitor, Smartphone, Check, RefreshCw, Save, ChevronDown, ChevronRight,
  Home, Search, Library, Radio, Users, Music2, Bell, Heart, Star,
  SkipBack, SkipForward, Play, Volume2, Repeat, Shuffle,
  Plus, Mic2, ListMusic, MonitorSpeaker, MoreHorizontal,
  Palette, Layout, Layers, ToggleLeft, Type, Eye
} from "lucide-react";

// ── Types ──────────────────────────────────────────────────────────────────

interface NavItem {
  id: string;
  label: string;
  icon: string;
  href: string;
  mobileVisible: boolean;
  desktopVisible: boolean;
  enabled: boolean;
}

interface UIConfig {
  navItems: NavItem[];
  theme: {
    primaryColor: string;
    backgroundColor: string;
    sidebarColor: string;
    cardColor: string;
    playerColor: string;
    textColor: string;
    mutedColor: string;
  };
  features: {
    jams: boolean;
    friends: boolean;
    premium: boolean;
    signup: boolean;
    search: boolean;
    notifications: boolean;
    uploadMusic: boolean;
    rightSidebar: boolean;
    mobileDrawer: boolean;
    queue: boolean;
  };
  branding: {
    appName: string;
    tagline: string;
    primaryFont: string;
  };
  layout: {
    sidebarWidth: "narrow" | "normal" | "wide";
    playerPosition: "bottom" | "floating";
    mobileNavLabels: boolean;
    compactMode: boolean;
    showAlbumArt: boolean;
  };
}

const DEFAULT_CONFIG: UIConfig = {
  navItems: [
    { id: "home", label: "Home", icon: "Home", href: "/", mobileVisible: true, desktopVisible: true, enabled: true },
    { id: "search", label: "Search", icon: "Search", href: "/search", mobileVisible: true, desktopVisible: true, enabled: true },
    { id: "library", label: "Library", icon: "Library", href: "/library", mobileVisible: true, desktopVisible: true, enabled: true },
    { id: "jams", label: "Jams", icon: "Radio", href: "/jams", mobileVisible: false, desktopVisible: true, enabled: true },
    { id: "friends", label: "Friends", icon: "Users", href: "/friends", mobileVisible: false, desktopVisible: true, enabled: true },
  ],
  theme: {
    primaryColor: "#FF2D95",
    backgroundColor: "#121212",
    sidebarColor: "#000000",
    cardColor: "#181818",
    playerColor: "#181818",
    textColor: "#FFFFFF",
    mutedColor: "#B3B3B3",
  },
  features: {
    jams: true, friends: true, premium: true, signup: true,
    search: true, notifications: true, uploadMusic: true,
    rightSidebar: true, mobileDrawer: true, queue: true,
  },
  branding: {
    appName: "Svify",
    tagline: "Music for everyone",
    primaryFont: "Inter",
  },
  layout: {
    sidebarWidth: "normal",
    playerPosition: "bottom",
    mobileNavLabels: true,
    compactMode: false,
    showAlbumArt: true,
  },
};

const PREVIEW_KEY = "svify_ui_config";

const ICON_MAP: Record<string, React.ComponentType<any>> = {
  Home, Search, Library, Radio, Users, Music2, Bell, Heart, Star,
};

const ICON_OPTIONS = ["Home", "Search", "Library", "Radio", "Users", "Music2", "Bell", "Heart", "Star"];

const FONT_OPTIONS = ["Inter", "Roboto", "DM Sans", "Nunito", "Poppins", "System UI"];

// ── Helpers ────────────────────────────────────────────────────────────────

function hex2hsl(hex: string): string {
  try {
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
        case g: h = ((b - r) / d + 2) / 6; break;
        case b: h = ((r - g) / d + 4) / 6; break;
      }
    }
    return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
  } catch { return "330 100% 59%"; }
}

// ── Section wrapper ────────────────────────────────────────────────────────

function Section({ title, icon: Icon, children, defaultOpen = true }: {
  title: string; icon: React.ComponentType<any>; children: React.ReactNode; defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border border-white/5 rounded-xl overflow-hidden mb-3">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 bg-[#111] hover:bg-white/3 transition"
      >
        <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
          <Icon className="w-4 h-4 text-pink-500" />
          {title}
        </div>
        {open ? <ChevronDown className="w-4 h-4 text-slate-500" /> : <ChevronRight className="w-4 h-4 text-slate-500" />}
      </button>
      {open && <div className="bg-[#0e0e0e] border-t border-white/5 p-4">{children}</div>}
    </div>
  );
}

function Toggle({ value, onChange, color }: { value: boolean; onChange: (v: boolean) => void; color?: string }) {
  return (
    <button
      onClick={() => onChange(!value)}
      className="relative rounded-full flex-shrink-0 transition-colors"
      style={{ width: 40, height: 22, background: value ? (color || "#FF2D95") : "rgba(255,255,255,0.1)" }}
    >
      <span
        className="absolute top-[3px] w-4 h-4 rounded-full bg-white transition-all"
        style={{ left: value ? 22 : 3 }}
      />
    </button>
  );
}

function ColorRow({ label, desc, value, onChange }: { label: string; desc?: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div>
        <p className="text-sm text-white">{label}</p>
        {desc && <p className="text-xs text-slate-500 mt-0.5">{desc}</p>}
      </div>
      <div className="flex items-center gap-2 flex-shrink-0">
        <input
          type="color"
          value={value}
          onChange={e => onChange(e.target.value)}
          className="w-8 h-8 rounded-lg border border-white/10 bg-transparent cursor-pointer p-0.5"
        />
        <input
          type="text"
          value={value}
          onChange={e => e.target.value.match(/^#[0-9a-fA-F]{0,6}$/) && onChange(e.target.value)}
          className="w-24 bg-white/5 border border-white/10 text-white rounded px-2 py-1 text-xs font-mono outline-none focus:border-pink-500/50"
        />
      </div>
    </div>
  );
}

// ── Desktop Preview ────────────────────────────────────────────────────────

function DesktopPreview({ config }: { config: UIConfig }) {
  const { theme, navItems, branding, features, layout } = config;
  const desktopNav = navItems.filter(n => n.enabled && n.desktopVisible);
  const sidebarW = layout.sidebarWidth === "narrow" ? 64 : layout.sidebarWidth === "wide" ? 88 : 72;
  const primaryRgb = theme.primaryColor;

  return (
    <div
      className="rounded-xl overflow-hidden border border-white/10 text-white flex flex-col"
      style={{ background: theme.backgroundColor, fontFamily: branding.primaryFont }}
    >
      {/* Main content area (desktop three column) */}
      <div className="flex" style={{ height: 300 }}>
        {/* Left sidebar */}
        <div
          className="flex flex-col flex-shrink-0 overflow-hidden"
          style={{ width: sidebarW, background: theme.sidebarColor, borderRight: `1px solid rgba(255,255,255,0.05)` }}
        >
          {/* Logo */}
          <div className="flex items-center gap-1.5 px-3 pt-3 pb-2.5">
            <div className="w-5 h-5 rounded flex items-center justify-center flex-shrink-0"
              style={{ background: `linear-gradient(135deg, ${theme.primaryColor}, ${theme.primaryColor}99)` }}>
              <Music2 className="w-3 h-3 text-white" />
            </div>
            {layout.sidebarWidth !== "narrow" && (
              <span className="text-xs font-bold text-white truncate">{branding.appName}</span>
            )}
          </div>

          {/* Nav items */}
          <div className="px-1.5 space-y-0.5">
            {desktopNav.slice(0, 5).map((item, i) => {
              const Icon = ICON_MAP[item.icon] || Home;
              return (
                <div
                  key={item.id}
                  className="flex items-center gap-2 px-2 py-1.5 rounded-lg transition"
                  style={{
                    background: i === 0 ? `${theme.primaryColor}18` : "transparent",
                    color: i === 0 ? theme.primaryColor : theme.mutedColor,
                  }}
                >
                  <Icon className="w-3 h-3 flex-shrink-0" />
                  {layout.sidebarWidth !== "narrow" && (
                    <span className="text-[10px] font-medium truncate">{item.label}</span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Library section */}
          <div className="mt-2 px-2">
            <div className="flex items-center gap-1 px-1 py-1">
              <Library className="w-3 h-3" style={{ color: theme.mutedColor }} />
              {layout.sidebarWidth !== "narrow" && (
                <span className="text-[9px] font-semibold uppercase" style={{ color: theme.mutedColor }}>Your Library</span>
              )}
            </div>
            {/* Mock playlists */}
            {["Liked Songs", "My Playlist", "Chill Mix"].map((name, i) => (
              <div key={i} className="flex items-center gap-1.5 px-1 py-1 rounded">
                <div className="w-5 h-5 rounded flex-shrink-0" style={{
                  background: i === 0 ? `linear-gradient(135deg, ${theme.primaryColor}80, #6366f180)` : `rgba(255,255,255,0.08)`
                }} />
                {layout.sidebarWidth !== "narrow" && (
                  <span className="text-[9px] truncate" style={{ color: theme.mutedColor }}>{name}</span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Main content */}
        <div className="flex-1 flex flex-col overflow-hidden" style={{ background: theme.cardColor }}>
          {/* TopBar */}
          <div
            className="flex items-center justify-between px-3 py-2 flex-shrink-0"
            style={{ background: theme.cardColor }}
          >
            <div className="flex items-center gap-1.5">
              <div className="flex gap-1">
                <button className="w-5 h-5 rounded-full flex items-center justify-center" style={{ background: "rgba(255,255,255,0.08)" }}>
                  <SkipBack className="w-2.5 h-2.5" style={{ color: theme.mutedColor }} />
                </button>
                <button className="w-5 h-5 rounded-full flex items-center justify-center" style={{ background: "rgba(255,255,255,0.08)" }}>
                  <SkipForward className="w-2.5 h-2.5" style={{ color: theme.mutedColor }} />
                </button>
              </div>
              {features.search && (
                <div className="flex items-center gap-1 rounded-full px-2 py-0.5" style={{ background: "rgba(255,255,255,0.1)", width: 80 }}>
                  <Search className="w-2 h-2" style={{ color: theme.mutedColor }} />
                  <span className="text-[8px]" style={{ color: theme.mutedColor }}>Search…</span>
                </div>
              )}
            </div>
            <div className="flex items-center gap-1">
              {features.notifications && <Bell className="w-3 h-3" style={{ color: theme.mutedColor }} />}
              {features.friends && <Users className="w-3 h-3" style={{ color: theme.mutedColor }} />}
              <div className="w-5 h-5 rounded-full" style={{ background: theme.primaryColor }}>
                <div className="w-full h-full rounded-full flex items-center justify-center">
                  <span className="text-[7px] font-bold text-white">S</span>
                </div>
              </div>
            </div>
          </div>

          {/* Gradient header */}
          <div className="relative px-3 pt-2 pb-3 flex-shrink-0"
            style={{ background: `linear-gradient(180deg, ${theme.primaryColor}25 0%, ${theme.cardColor} 100%)` }}>
            <span className="text-xs font-bold" style={{ color: theme.textColor }}>Good Evening</span>
            <div className="flex gap-1.5 mt-1.5">
              {["Music", "Jams"].map((tab, i) => (
                <span
                  key={i}
                  className="px-2 py-0.5 text-[9px] font-semibold rounded-full"
                  style={{
                    background: i === 0 ? theme.textColor : "rgba(255,255,255,0.1)",
                    color: i === 0 ? theme.backgroundColor : theme.textColor,
                  }}
                >
                  {tab}
                </span>
              ))}
            </div>
          </div>

          {/* Content grid */}
          <div className="flex-1 overflow-hidden px-3 pb-2">
            <p className="text-[9px] font-semibold mb-1.5" style={{ color: theme.textColor }}>Recently Played</p>
            <div className="grid grid-cols-4 gap-1.5">
              {[theme.primaryColor + "60", "#6366f160", "#f59e0b60", "#10b98160"].map((bg, i) => (
                <div key={i} className="rounded-md overflow-hidden" style={{ background: bg, aspectRatio: "1" }}>
                  <div className="w-full h-full flex items-center justify-center">
                    <Music2 className="w-3 h-3 text-white/40" />
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[9px] font-semibold mt-2 mb-1.5" style={{ color: theme.textColor }}>Local Music</p>
            <div className="space-y-1">
              {["Track One", "Track Two"].map((t, i) => (
                <div key={i} className="flex items-center gap-1.5 rounded-md px-1.5 py-1" style={{ background: "rgba(255,255,255,0.04)" }}>
                  <div className="w-5 h-5 rounded" style={{ background: `${theme.primaryColor}40` }} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[8px] truncate" style={{ color: theme.textColor }}>{t}</p>
                    <p className="text-[7px] truncate" style={{ color: theme.mutedColor }}>Artist Name</p>
                  </div>
                  <Play className="w-2.5 h-2.5" style={{ color: theme.mutedColor }} />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right sidebar */}
        {features.rightSidebar && (
          <div
            className="w-14 flex-shrink-0 flex flex-col overflow-hidden"
            style={{ background: theme.cardColor, borderLeft: `1px solid rgba(255,255,255,0.05)` }}
          >
            <div className="px-2 pt-2 pb-1">
              <p className="text-[8px] font-semibold uppercase" style={{ color: theme.mutedColor }}>Friends</p>
            </div>
            {["A", "B", "C"].map((l, i) => (
              <div key={i} className="flex flex-col items-center px-2 py-1.5 gap-0.5">
                <div className="w-6 h-6 rounded-full flex items-center justify-center text-[8px] font-bold text-white"
                  style={{ background: [theme.primaryColor + "80", "#6366f180", "#f59e0b80"][i] }}>
                  {l}
                </div>
                <div className="w-8 h-1 rounded" style={{ background: "rgba(255,255,255,0.06)" }} />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Player bar */}
      <div
        className="flex items-center justify-between px-3 py-2 flex-shrink-0"
        style={{
          background: theme.playerColor,
          borderTop: `1px solid rgba(255,255,255,0.08)`,
          height: 56,
        }}
      >
        {/* Left: track info */}
        <div className="flex items-center gap-2 w-1/3 min-w-0">
          {layout.showAlbumArt && (
            <div className="w-8 h-8 rounded-md flex-shrink-0" style={{ background: `${theme.primaryColor}50` }}>
              <div className="w-full h-full flex items-center justify-center">
                <Music2 className="w-4 h-4 text-white/60" />
              </div>
            </div>
          )}
          <div className="min-w-0">
            <p className="text-[9px] font-medium truncate" style={{ color: theme.textColor }}>Song Title</p>
            <p className="text-[8px] truncate" style={{ color: theme.mutedColor }}>Artist Name</p>
          </div>
          <Heart className="w-3 h-3 flex-shrink-0 ml-1" style={{ color: theme.mutedColor }} />
        </div>

        {/* Center: controls */}
        <div className="flex flex-col items-center gap-1 w-1/3">
          <div className="flex items-center gap-2">
            <Shuffle className="w-3 h-3" style={{ color: theme.mutedColor }} />
            <SkipBack className="w-3.5 h-3.5" style={{ color: theme.textColor }} />
            <button
              className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0"
              style={{ background: theme.textColor }}
            >
              <Play className="w-3 h-3" style={{ color: theme.backgroundColor, marginLeft: 1 }} />
            </button>
            <SkipForward className="w-3.5 h-3.5" style={{ color: theme.textColor }} />
            <Repeat className="w-3 h-3" style={{ color: theme.mutedColor }} />
          </div>
          {/* Progress bar */}
          <div className="flex items-center gap-1.5 w-full max-w-[120px]">
            <span className="text-[7px]" style={{ color: theme.mutedColor }}>1:23</span>
            <div className="flex-1 h-0.5 rounded-full" style={{ background: "rgba(255,255,255,0.15)" }}>
              <div className="h-full w-2/5 rounded-full" style={{ background: theme.primaryColor }} />
            </div>
            <span className="text-[7px]" style={{ color: theme.mutedColor }}>3:45</span>
          </div>
        </div>

        {/* Right: volume & extras */}
        <div className="flex items-center gap-1.5 w-1/3 justify-end">
          {features.queue && <ListMusic className="w-3 h-3" style={{ color: theme.mutedColor }} />}
          <Mic2 className="w-3 h-3" style={{ color: theme.mutedColor }} />
          <Volume2 className="w-3 h-3" style={{ color: theme.mutedColor }} />
          <div className="w-12 h-0.5 rounded-full" style={{ background: "rgba(255,255,255,0.15)" }}>
            <div className="h-full w-3/4 rounded-full" style={{ background: theme.textColor }} />
          </div>
          <MonitorSpeaker className="w-3 h-3" style={{ color: theme.mutedColor }} />
        </div>
      </div>
    </div>
  );
}

// ── Mobile Preview ─────────────────────────────────────────────────────────

function MobilePreview({ config }: { config: UIConfig }) {
  const { theme, navItems, branding, features, layout } = config;
  const mobileNav = navItems.filter(n => n.enabled && n.mobileVisible);

  return (
    <div
      className="rounded-2xl overflow-hidden border border-white/10 flex flex-col mx-auto"
      style={{ width: 220, height: 440, background: theme.backgroundColor, fontFamily: branding.primaryFont }}
    >
      {/* Mobile header */}
      <div className="flex items-center justify-between px-3 pt-4 pb-2 flex-shrink-0">
        <div className="w-7 h-7 rounded-full overflow-hidden" style={{ background: theme.primaryColor }}>
          <div className="w-full h-full flex items-center justify-center">
            <span className="text-[8px] font-bold text-white">S</span>
          </div>
        </div>
        <span className="text-xs font-bold" style={{ color: theme.textColor }}>{branding.appName}</span>
        <div className="flex items-center gap-1.5">
          {features.friends && (
            <div className="w-7 h-7 rounded-full flex items-center justify-center" style={{ background: "rgba(255,255,255,0.1)" }}>
              <Users className="w-3.5 h-3.5" style={{ color: theme.mutedColor }} />
            </div>
          )}
          {features.notifications && (
            <div className="w-7 h-7 rounded-full flex items-center justify-center" style={{ background: "rgba(255,255,255,0.1)" }}>
              <Bell className="w-3.5 h-3.5" style={{ color: theme.mutedColor }} />
            </div>
          )}
        </div>
      </div>

      {/* Content area */}
      <div className="flex-1 overflow-hidden px-3 py-1">
        {/* Gradient section */}
        <div className="rounded-lg overflow-hidden mb-2"
          style={{ background: `linear-gradient(180deg, ${theme.primaryColor}30 0%, ${theme.cardColor} 100%)`, padding: "8px" }}>
          <div className="flex gap-1 mb-2">
            {["Music", "Jams"].map((t, i) => (
              <span key={i} className="px-2 py-0.5 text-[8px] font-semibold rounded-full"
                style={{
                  background: i === 0 ? theme.textColor : "rgba(255,255,255,0.1)",
                  color: i === 0 ? theme.backgroundColor : theme.textColor,
                }}>
                {t}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1">
            {[theme.primaryColor + "80", "#6366f180", "#f59e0b80", "#10b98180"].map((bg, i) => (
              <div key={i} className="rounded-md flex items-center gap-1 px-1.5 py-1" style={{ background: bg }}>
                <div className="w-4 h-4 rounded" style={{ background: "rgba(255,255,255,0.2)" }} />
                <span className="text-[7px] truncate" style={{ color: theme.textColor }}>Playlist {i + 1}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Song list */}
        <p className="text-[9px] font-semibold mb-1" style={{ color: theme.textColor }}>Recently Played</p>
        <div className="space-y-1">
          {["Song A", "Song B", "Song C"].map((s, i) => (
            <div key={i} className="flex items-center gap-2 rounded-md px-1.5 py-1" style={{ background: i === 0 ? `${theme.primaryColor}15` : "rgba(255,255,255,0.03)" }}>
              <div className="w-6 h-6 rounded flex-shrink-0" style={{
                background: i === 0 ? `${theme.primaryColor}60` : "rgba(255,255,255,0.1)"
              }} />
              <div className="flex-1 min-w-0">
                <p className="text-[8px] font-medium truncate" style={{ color: theme.textColor }}>{s}</p>
                <p className="text-[7px] truncate" style={{ color: theme.mutedColor }}>Artist</p>
              </div>
              <MoreHorizontal className="w-3 h-3 flex-shrink-0" style={{ color: theme.mutedColor }} />
            </div>
          ))}
        </div>
      </div>

      {/* Mini player */}
      <div className="mx-2 mb-1 rounded-xl px-2 py-1.5 flex items-center gap-2" style={{ background: theme.cardColor }}>
        {layout.showAlbumArt && (
          <div className="w-8 h-8 rounded-lg flex-shrink-0" style={{ background: `${theme.primaryColor}50` }}>
            <div className="w-full h-full flex items-center justify-center">
              <Music2 className="w-4 h-4 text-white/60" />
            </div>
          </div>
        )}
        <div className="flex-1 min-w-0">
          <p className="text-[8px] font-medium truncate" style={{ color: theme.textColor }}>Now Playing</p>
          <div className="h-0.5 rounded-full mt-1" style={{ background: "rgba(255,255,255,0.1)" }}>
            <div className="h-full w-1/3 rounded-full" style={{ background: theme.primaryColor }} />
          </div>
        </div>
        <Play className="w-4 h-4 flex-shrink-0" style={{ color: theme.textColor }} />
        <SkipForward className="w-3.5 h-3.5 flex-shrink-0" style={{ color: theme.mutedColor }} />
      </div>

      {/* Mobile bottom nav */}
      <div
        className="flex items-center justify-around px-1 flex-shrink-0"
        style={{
          background: "#0a0a0a",
          borderTop: `1px solid rgba(255,255,255,0.08)`,
          height: 56,
        }}
      >
        {mobileNav.slice(0, 3).map((item) => {
          const Icon = ICON_MAP[item.icon] || Home;
          const isActive = item.id === "home";
          return (
            <div key={item.id} className="flex flex-col items-center gap-0.5 px-2">
              <Icon
                className="w-5 h-5"
                style={{ color: isActive ? theme.textColor : theme.mutedColor }}
                strokeWidth={isActive ? 2.5 : 1.5}
              />
              {layout.mobileNavLabels && (
                <span className="text-[8px]" style={{ color: isActive ? theme.textColor : theme.mutedColor }}>
                  {item.label}
                </span>
              )}
            </div>
          );
        })}
        <div className="flex flex-col items-center gap-0.5 px-2">
          <Plus className="w-5 h-5" style={{ color: theme.mutedColor }} strokeWidth={1.5} />
          {layout.mobileNavLabels && (
            <span className="text-[8px]" style={{ color: theme.mutedColor }}>Create</span>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────

export default function InterfacePage() {
  const [config, setConfig] = useState<UIConfig>(DEFAULT_CONFIG);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ text: string; type: "ok" | "err" } | null>(null);
  const [preview, setPreview] = useState<"desktop" | "mobile">("desktop");

  const flash = (text: string, type: "ok" | "err" = "ok") => {
    setMsg({ text, type });
    setTimeout(() => setMsg(null), 3000);
  };

  const load = async () => {
    setLoading(true);
    try {
      const data = await getSettings();
      if (data[PREVIEW_KEY]) {
        try {
          const parsed = JSON.parse(data[PREVIEW_KEY]);
          setConfig(c => ({ ...c, ...parsed, theme: { ...c.theme, ...parsed.theme }, features: { ...c.features, ...parsed.features }, layout: { ...c.layout, ...parsed.layout } }));
        } catch {}
      }
    } catch {}
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const save = async () => {
    setSaving(true);
    try {
      await updateSetting(PREVIEW_KEY, JSON.stringify(config));
      flash("Interface configuration saved");
    } catch (e: any) {
      flash(e.message, "err");
    } finally {
      setSaving(false);
    }
  };

  const updateTheme = (key: keyof UIConfig["theme"], value: any) =>
    setConfig(c => ({ ...c, theme: { ...c.theme, [key]: value } }));
  const updateFeatures = (key: keyof UIConfig["features"], value: boolean) =>
    setConfig(c => ({ ...c, features: { ...c.features, [key]: value } }));
  const updateLayout = (key: keyof UIConfig["layout"], value: any) =>
    setConfig(c => ({ ...c, layout: { ...c.layout, [key]: value } }));
  const updateBranding = (key: keyof UIConfig["branding"], value: string) =>
    setConfig(c => ({ ...c, branding: { ...c.branding, [key]: value } }));
  const updateNavItem = (id: string, key: keyof NavItem, value: any) =>
    setConfig(c => ({ ...c, navItems: c.navItems.map(n => n.id === id ? { ...n, [key]: value } : n) }));

  return (
    <div className="flex flex-col h-full gap-5 min-h-0">
      {/* Header */}
      <div className="flex items-center justify-between flex-shrink-0">
        <div>
          <h1 className="text-xl font-bold text-white">Interface Editor</h1>
          <p className="text-sm text-slate-400 mt-0.5">Live preview and precise control over the Svify app appearance</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={load} disabled={loading} className="p-2 rounded-lg bg-white/5 text-slate-400 hover:text-white transition">
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button onClick={save} disabled={saving || loading} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-pink-600 hover:bg-pink-500 text-sm text-white font-medium transition disabled:opacity-50">
            {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {saving ? "Saving…" : "Save Config"}
          </button>
        </div>
      </div>

      {msg && (
        <div className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm flex-shrink-0 ${
          msg.type === "ok"
            ? "bg-emerald-500/10 border border-emerald-500/20 text-emerald-400"
            : "bg-red-500/10 border border-red-500/20 text-red-400"
        }`}>
          {msg.type === "ok" ? <Check className="w-4 h-4" /> : null}
          {msg.text}
        </div>
      )}

      <div className="flex gap-5 flex-1 min-h-0 overflow-hidden">
        {/* ── Left: Editor ── */}
        <div className="w-80 flex-shrink-0 overflow-y-auto pr-1">
          {/* Navigation */}
          <Section title="Navigation" icon={Layout}>
            <div className="space-y-2">
              {config.navItems.map(item => (
                <div key={item.id} className="rounded-lg border border-white/5 overflow-hidden">
                  <div className="flex items-center gap-2 px-3 py-2.5 bg-white/3">
                    <div
                      className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                      style={{ background: item.enabled ? config.theme.primaryColor : "rgba(255,255,255,0.2)" }}
                    />
                    <input
                      type="text"
                      value={item.label}
                      onChange={e => updateNavItem(item.id, "label", e.target.value)}
                      className="flex-1 bg-transparent text-white text-xs font-medium outline-none min-w-0"
                    />
                    <select
                      value={item.icon}
                      onChange={e => updateNavItem(item.id, "icon", e.target.value)}
                      className="bg-white/5 border border-white/10 text-white rounded px-1.5 py-0.5 text-xs outline-none"
                    >
                      {ICON_OPTIONS.map(i => <option key={i} value={i}>{i}</option>)}
                    </select>
                  </div>
                  <div className="flex items-center gap-4 px-3 py-2 border-t border-white/5">
                    {[
                      { key: "enabled", label: "On" },
                      { key: "desktopVisible", label: "Desktop" },
                      { key: "mobileVisible", label: "Mobile" },
                    ].map(({ key, label }) => (
                      <label key={key} className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item[key as keyof NavItem] as boolean}
                          onChange={e => updateNavItem(item.id, key as keyof NavItem, e.target.checked)}
                          className="w-3 h-3 accent-pink-500"
                        />
                        <span className="text-xs text-slate-400">{label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Section>

          {/* Theme */}
          <Section title="Theme & Colors" icon={Palette}>
            <div className="divide-y divide-white/5">
              <ColorRow label="Primary Color" desc="Buttons, highlights, active states" value={config.theme.primaryColor} onChange={v => updateTheme("primaryColor", v)} />
              <ColorRow label="Background" desc="App background (#121212 by default)" value={config.theme.backgroundColor} onChange={v => updateTheme("backgroundColor", v)} />
              <ColorRow label="Sidebar" desc="Left sidebar background (pure black)" value={config.theme.sidebarColor} onChange={v => updateTheme("sidebarColor", v)} />
              <ColorRow label="Card / Content" desc="Main content area (#181818)" value={config.theme.cardColor} onChange={v => updateTheme("cardColor", v)} />
              <ColorRow label="Player Bar" desc="Bottom player background" value={config.theme.playerColor} onChange={v => updateTheme("playerColor", v)} />
              <ColorRow label="Text" desc="Primary text color" value={config.theme.textColor} onChange={v => updateTheme("textColor", v)} />
              <ColorRow label="Muted Text" desc="Secondary labels and icons" value={config.theme.mutedColor} onChange={v => updateTheme("mutedColor", v)} />
            </div>
          </Section>

          {/* Features */}
          <Section title="Features" icon={ToggleLeft}>
            <div className="space-y-2">
              {([
                { key: "jams", label: "Jams (Live Listening)", desc: "Live shared listening sessions" },
                { key: "friends", label: "Friends & Social", desc: "Friend activity, following" },
                { key: "premium", label: "Premium Tier", desc: "Show upgrade options" },
                { key: "signup", label: "User Registration", desc: "Allow new user signups" },
                { key: "search", label: "Search", desc: "Global search in top bar" },
                { key: "notifications", label: "Notifications", desc: "Bell icon in top bar" },
                { key: "uploadMusic", label: "Upload Music", desc: "Local music upload feature" },
                { key: "rightSidebar", label: "Friend Activity Sidebar", desc: "Right sidebar on desktop" },
                { key: "mobileDrawer", label: "Mobile Drawer Menu", desc: "Slide-out menu on mobile" },
                { key: "queue", label: "Queue Panel", desc: "Queue icon in player" },
              ] as { key: keyof UIConfig["features"]; label: string; desc: string }[]).map(({ key, label, desc }) => (
                <div key={key} className="flex items-center justify-between py-1.5 gap-3">
                  <div className="min-w-0">
                    <p className="text-sm text-white leading-none">{label}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{desc}</p>
                  </div>
                  <Toggle value={config.features[key]} onChange={v => updateFeatures(key, v)} color={config.theme.primaryColor} />
                </div>
              ))}
            </div>
          </Section>

          {/* Layout */}
          <Section title="Layout" icon={Layers} defaultOpen={false}>
            <div className="space-y-4">
              <div>
                <label className="text-xs text-slate-400 mb-1.5 block">Sidebar Width</label>
                <div className="flex gap-1.5">
                  {(["narrow", "normal", "wide"] as const).map(w => (
                    <button
                      key={w}
                      onClick={() => updateLayout("sidebarWidth", w)}
                      className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-medium transition capitalize ${
                        config.layout.sidebarWidth === w
                          ? "text-white"
                          : "text-slate-400 bg-white/5 hover:bg-white/10"
                      }`}
                      style={config.layout.sidebarWidth === w ? { background: config.theme.primaryColor + "30", color: config.theme.primaryColor } : {}}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-white">Mobile Nav Labels</p>
                  <p className="text-xs text-slate-500">Show text labels under nav icons</p>
                </div>
                <Toggle value={config.layout.mobileNavLabels} onChange={v => updateLayout("mobileNavLabels", v)} color={config.theme.primaryColor} />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-white">Show Album Art in Player</p>
                  <p className="text-xs text-slate-500">Display album cover in the player bar</p>
                </div>
                <Toggle value={config.layout.showAlbumArt} onChange={v => updateLayout("showAlbumArt", v)} color={config.theme.primaryColor} />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-white">Compact Mode</p>
                  <p className="text-xs text-slate-500">Reduce padding for denser layout</p>
                </div>
                <Toggle value={config.layout.compactMode} onChange={v => updateLayout("compactMode", v)} color={config.theme.primaryColor} />
              </div>
            </div>
          </Section>

          {/* Branding */}
          <Section title="Branding" icon={Type} defaultOpen={false}>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-slate-400 mb-1 block">App Name</label>
                <input
                  type="text"
                  value={config.branding.appName}
                  onChange={e => updateBranding("appName", e.target.value)}
                  className="w-full bg-white/5 border border-white/10 text-white rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Tagline</label>
                <input
                  type="text"
                  value={config.branding.tagline}
                  onChange={e => updateBranding("tagline", e.target.value)}
                  className="w-full bg-white/5 border border-white/10 text-white rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Primary Font</label>
                <select
                  value={config.branding.primaryFont}
                  onChange={e => updateBranding("primaryFont", e.target.value)}
                  className="w-full bg-white/5 border border-white/10 text-white rounded-lg px-3 py-2 text-sm outline-none"
                >
                  {FONT_OPTIONS.map(f => <option key={f} value={f}>{f}</option>)}
                </select>
              </div>
            </div>
          </Section>
        </div>

        {/* ── Right: Preview ── */}
        <div className="flex-1 flex flex-col min-h-0 min-w-0">
          {/* Preview controls */}
          <div className="flex items-center justify-between mb-4 flex-shrink-0">
            <div className="flex items-center gap-1 p-1 bg-white/5 rounded-lg">
              {([
                { id: "desktop", icon: Monitor, label: "Desktop" },
                { id: "mobile", icon: Smartphone, label: "Mobile" },
              ] as const).map(({ id, icon: Icon, label }) => (
                <button
                  key={id}
                  onClick={() => setPreview(id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition ${
                    preview === id ? "bg-[#1a1a1a] text-white shadow" : "text-slate-400 hover:text-white"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Eye className="w-3.5 h-3.5" />
              Live preview — changes apply instantly
            </div>
          </div>

          {/* Preview canvas */}
          <div className="flex-1 rounded-2xl bg-[#0a0a0a] border border-white/5 flex items-center justify-center overflow-auto p-6 min-h-0">
            {loading ? (
              <div className="flex items-center gap-2 text-slate-500 text-sm">
                <RefreshCw className="w-4 h-4 animate-spin" /> Loading config…
              </div>
            ) : preview === "desktop" ? (
              <div className="w-full max-w-2xl">
                <DesktopPreview config={config} />
              </div>
            ) : (
              <MobilePreview config={config} />
            )}
          </div>

          {/* Color preview chips */}
          <div className="mt-3 flex items-center gap-2 flex-wrap flex-shrink-0">
            {Object.entries(config.theme).map(([key, value]) => (
              <div key={key} className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded-full border border-white/10" style={{ background: value }} />
                <span className="text-xs text-slate-600">{key.replace(/([A-Z])/g, " $1").trim()}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
