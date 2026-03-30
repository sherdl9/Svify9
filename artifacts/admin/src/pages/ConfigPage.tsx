import { useEffect, useState, useCallback } from "react";
import {
  Server, Globe, Lock, Database, Wifi, Shield, RefreshCw,
  Check, ChevronDown, ChevronRight, Trash2, AlertTriangle, Save, Eye, EyeOff
} from "lucide-react";
import { apiJSON, getSettings as fetchSettings, updateSetting } from "@/lib/api";

interface SettingsMap { [key: string]: string }

const API_BASE = "/admin";

async function setSettings(pairs: Record<string, string>) {
  await Promise.all(Object.entries(pairs).map(([k, v]) => updateSetting(k, v)));
}

function humanBytes(b: number) {
  if (!b) return "0 B";
  if (b < 1024) return `${b} B`;
  if (b < 1024 ** 2) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 ** 3) return `${(b / 1024 ** 2).toFixed(1)} MB`;
  return `${(b / 1024 ** 3).toFixed(2)} GB`;
}

function SectionCard({ title, icon: Icon, children, defaultOpen = true }: {
  title: string; icon: any; children: React.ReactNode; defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="bg-[#111] border border-white/5 rounded-xl overflow-hidden mb-4">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-white/3 transition"
      >
        <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
          <Icon className="w-4 h-4 text-pink-500" />
          {title}
        </div>
        {open ? <ChevronDown className="w-4 h-4 text-slate-500" /> : <ChevronRight className="w-4 h-4 text-slate-500" />}
      </button>
      {open && <div className="border-t border-white/5">{children}</div>}
    </div>
  );
}

function Field({ label, description, children }: { label: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-6 px-5 py-3.5 border-b border-white/5 last:border-0">
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-white">{label}</p>
        {description && <p className="text-xs text-slate-500 mt-0.5">{description}</p>}
      </div>
      <div className="flex-shrink-0 flex items-center">{children}</div>
    </div>
  );
}

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!value)}
      className={`relative w-10 rounded-full transition-colors`}
      style={{ height: 22, background: value ? "#FF2D95" : "rgba(255,255,255,0.1)" }}
    >
      <span
        className="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all"
        style={{ left: value ? 22 : 2 }}
      />
    </button>
  );
}

function TextInput({ value, onChange, placeholder, type = "text", mono = false }: {
  value: string; onChange: (v: string) => void; placeholder?: string; type?: string; mono?: boolean;
}) {
  return (
    <input
      type={type}
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      className={`bg-white/5 border border-white/10 text-white rounded-lg px-3 py-1.5 text-sm outline-none focus:border-pink-500/50 w-56 ${mono ? "font-mono" : ""}`}
    />
  );
}

export default function ConfigPage() {
  const [settings, setSettingsState] = useState<SettingsMap>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const [vacuumResult, setVacuumResult] = useState<{ bytesBefore: number; bytesAfter: number } | null>(null);
  const [vacuuming, setVacuuming] = useState(false);
  const [showFtpPass, setShowFtpPass] = useState(false);
  const [cleanConfirm, setCleanConfirm] = useState(false);

  // Local editable state — in sync with DB settings
  const [appName, setAppName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [registrationEnabled, setRegistrationEnabled] = useState(true);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [maxPlaylistsFree, setMaxPlaylistsFree] = useState("10");
  const [maxPlaylistsPremium, setMaxPlaylistsPremium] = useState("100");

  const [webHostUrl, setWebHostUrl] = useState("");
  const [adminUrl, setAdminUrl] = useState("");
  const [apiUrl, setApiUrl] = useState("");

  const [sessionDuration, setSessionDuration] = useState("7");
  const [minPasswordLength, setMinPasswordLength] = useState("8");
  const [requireEmailVerification, setRequireEmailVerification] = useState(false);
  const [loginAttemptLimit, setLoginAttemptLimit] = useState("5");

  const [ftpHost, setFtpHost] = useState("");
  const [ftpPort, setFtpPort] = useState("21");
  const [ftpUser, setFtpUser] = useState("");
  const [ftpPass, setFtpPass] = useState("");
  const [ftpPassive, setFtpPassive] = useState(true);
  const [ftpRoot, setFtpRoot] = useState("/");

  const flash = (text: string, type: "success" | "error" = "success") => {
    setMsg({ text, type });
    setTimeout(() => setMsg(null), 3500);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const s = await fetchSettings();
      setSettingsState(s);

      setAppName(s.app_name || "Svify");
      setContactEmail(s.contact_email || "");
      setRegistrationEnabled(s.registration_enabled !== "false");
      setMaintenanceMode(s.maintenance_mode === "true");
      setMaxPlaylistsFree(s.max_playlists_free || "10");
      setMaxPlaylistsPremium(s.max_playlists_premium || "100");

      setWebHostUrl(s.web_host_url || "");
      setAdminUrl(s.admin_url || "");
      setApiUrl(s.api_url || "");

      setSessionDuration(s.session_duration_days || "7");
      setMinPasswordLength(s.min_password_length || "8");
      setRequireEmailVerification(s.require_email_verification === "true");
      setLoginAttemptLimit(s.login_attempt_limit || "5");

      const ftpCfg = s.ftp_config ? JSON.parse(s.ftp_config) : {};
      setFtpHost(ftpCfg.host || "");
      setFtpPort(String(ftpCfg.port || 21));
      setFtpUser(ftpCfg.user || "");
      setFtpPass(ftpCfg.password || "");
      setFtpPassive(ftpCfg.passive !== false);
      setFtpRoot(ftpCfg.root || "/");
    } catch (e: any) {
      flash(e.message, "error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const saveAll = async () => {
    setSaving(true);
    try {
      await setSettings({
        app_name: appName,
        contact_email: contactEmail,
        registration_enabled: String(registrationEnabled),
        maintenance_mode: String(maintenanceMode),
        max_playlists_free: maxPlaylistsFree,
        max_playlists_premium: maxPlaylistsPremium,
        web_host_url: webHostUrl,
        admin_url: adminUrl,
        api_url: apiUrl,
        session_duration_days: sessionDuration,
        min_password_length: minPasswordLength,
        require_email_verification: String(requireEmailVerification),
        login_attempt_limit: loginAttemptLimit,
        ftp_config: JSON.stringify({
          host: ftpHost, port: Number(ftpPort), user: ftpUser,
          password: ftpPass, passive: ftpPassive, root: ftpRoot,
        }),
      });
      flash("All settings saved successfully");
    } catch (e: any) {
      flash(e.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const runVacuum = async () => {
    setVacuuming(true);
    try {
      const r = await apiJSON(`${API_BASE}/db/vacuum`, { method: "POST" });
      setVacuumResult(r);
      flash(`Database cleaned — freed ${humanBytes(r.bytesBefore - r.bytesAfter)}`);
    } catch (e: any) {
      flash(e.message, "error");
    } finally {
      setVacuuming(false);
      setCleanConfirm(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw className="w-6 h-6 animate-spin text-slate-500" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-white">Configuration</h1>
          <p className="text-sm text-slate-400 mt-0.5">Manage all system settings from one place</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={load} disabled={loading} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-sm text-slate-300 transition">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button onClick={saveAll} disabled={saving} className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-pink-600 hover:bg-pink-500 text-white text-sm font-medium transition disabled:opacity-60">
            <Save className="w-3.5 h-3.5" />
            {saving ? "Saving…" : "Save All"}
          </button>
        </div>
      </div>

      {msg && (
        <div className={`mb-4 px-4 py-2.5 rounded-lg text-sm flex items-center gap-2 ${
          msg.type === "success"
            ? "bg-emerald-500/10 border border-emerald-500/20 text-emerald-400"
            : "bg-red-500/10 border border-red-500/20 text-red-400"
        }`}>
          {msg.type === "success" ? <Check className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      {/* App Settings */}
      <SectionCard title="Application" icon={Globe}>
        <Field label="App Name" description="Display name shown to users">
          <TextInput value={appName} onChange={setAppName} placeholder="Svify" />
        </Field>
        <Field label="Contact Email" description="Admin email address shown on error pages">
          <TextInput value={contactEmail} onChange={setContactEmail} placeholder="admin@example.com" type="email" />
        </Field>
        <Field label="User Registration" description="Allow new users to create accounts">
          <Toggle value={registrationEnabled} onChange={setRegistrationEnabled} />
        </Field>
        <Field label="Maintenance Mode" description="Block all non-admin access with a maintenance page">
          <Toggle value={maintenanceMode} onChange={setMaintenanceMode} />
        </Field>
        <Field label="Max Playlists (Free)" description="Max number of playlists for free-tier users">
          <TextInput value={maxPlaylistsFree} onChange={setMaxPlaylistsFree} placeholder="10" mono />
        </Field>
        <Field label="Max Playlists (Premium)" description="Max number of playlists for premium users">
          <TextInput value={maxPlaylistsPremium} onChange={setMaxPlaylistsPremium} placeholder="100" mono />
        </Field>
      </SectionCard>

      {/* Server / URL Settings */}
      <SectionCard title="Server & URLs" icon={Server}>
        <Field label="Web Host URL" description="Public-facing URL of the main Svify web app">
          <TextInput value={webHostUrl} onChange={setWebHostUrl} placeholder="https://svify.example.com" mono />
        </Field>
        <Field label="Admin Panel URL" description="URL where the admin panel is accessible">
          <TextInput value={adminUrl} onChange={setAdminUrl} placeholder="https://svify.example.com/admin" mono />
        </Field>
        <Field label="API Server URL" description="Base URL for the API server">
          <TextInput value={apiUrl} onChange={setApiUrl} placeholder="https://api.svify.example.com" mono />
        </Field>
      </SectionCard>

      {/* Auth Settings */}
      <SectionCard title="Authentication" icon={Lock}>
        <Field label="Session Duration (days)" description="How long user login sessions remain valid">
          <TextInput value={sessionDuration} onChange={setSessionDuration} placeholder="7" mono />
        </Field>
        <Field label="Minimum Password Length" description="Minimum characters required for user passwords">
          <TextInput value={minPasswordLength} onChange={setMinPasswordLength} placeholder="8" mono />
        </Field>
        <Field label="Login Attempt Limit" description="Max failed login attempts before temporary lockout">
          <TextInput value={loginAttemptLimit} onChange={setLoginAttemptLimit} placeholder="5" mono />
        </Field>
        <Field label="Require Email Verification" description="New users must verify email before accessing the app">
          <Toggle value={requireEmailVerification} onChange={setRequireEmailVerification} />
        </Field>
      </SectionCard>

      {/* FTP Config */}
      <SectionCard title="FTP Server" icon={Wifi} defaultOpen={false}>
        <Field label="FTP Host" description="Hostname or IP address of the FTP server">
          <TextInput value={ftpHost} onChange={setFtpHost} placeholder="ftp.example.com" mono />
        </Field>
        <Field label="FTP Port" description="Port number (default: 21)">
          <TextInput value={ftpPort} onChange={setFtpPort} placeholder="21" mono />
        </Field>
        <Field label="Username" description="FTP account username">
          <TextInput value={ftpUser} onChange={setFtpUser} placeholder="ftpuser" />
        </Field>
        <Field label="Password" description="FTP account password">
          <div className="flex items-center gap-1.5">
            <TextInput value={ftpPass} onChange={setFtpPass} placeholder="••••••••" type={showFtpPass ? "text" : "password"} />
            <button onClick={() => setShowFtpPass(v => !v)} className="p-1.5 rounded-lg bg-white/5 text-slate-400 hover:text-white transition">
              {showFtpPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          </div>
        </Field>
        <Field label="Root Directory" description="FTP root path for file access">
          <TextInput value={ftpRoot} onChange={setFtpRoot} placeholder="/" mono />
        </Field>
        <Field label="Passive Mode" description="Use passive (PASV) mode for FTP connections">
          <Toggle value={ftpPassive} onChange={setFtpPassive} />
        </Field>
      </SectionCard>

      {/* Database Maintenance */}
      <SectionCard title="Database Maintenance" icon={Database} defaultOpen={false}>
        <div className="px-5 py-4 space-y-4">
          {/* Vacuum */}
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-white">Vacuum & Analyze</p>
              <p className="text-xs text-slate-500 mt-0.5">Reclaim unused space and optimize query planner statistics</p>
              {vacuumResult && (
                <p className="text-xs text-emerald-400 mt-1">
                  Cleaned: {humanBytes(vacuumResult.bytesBefore)} → {humanBytes(vacuumResult.bytesAfter)}
                  {" "}(freed {humanBytes(Math.max(0, vacuumResult.bytesBefore - vacuumResult.bytesAfter))})
                </p>
              )}
            </div>
            <button
              onClick={runVacuum}
              disabled={vacuuming}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm transition disabled:opacity-60 flex-shrink-0"
            >
              <Database className="w-3.5 h-3.5" />
              {vacuuming ? "Running…" : "Run Vacuum"}
            </button>
          </div>

          <div className="border-t border-white/5 pt-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-white">Clear All User Data</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Permanently removes all user accounts, sessions, playlists, and activity logs.
                  This action cannot be undone.
                </p>
              </div>
              {!cleanConfirm ? (
                <button
                  onClick={() => setCleanConfirm(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600/30 text-red-400 text-sm border border-red-500/20 transition flex-shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clean Database
                </button>
              ) : (
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className="text-xs text-red-400">Are you sure?</span>
                  <button
                    onClick={() => flash("Database clean not yet implemented — export a backup first", "error")}
                    className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm transition"
                  >
                    Confirm
                  </button>
                  <button onClick={() => setCleanConfirm(false)} className="px-3 py-1.5 rounded-lg bg-white/5 text-slate-300 text-sm transition">
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-white/5 pt-4">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Shield className="w-3.5 h-3.5" />
              Admin accounts and roles are preserved during database operations.
            </div>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
