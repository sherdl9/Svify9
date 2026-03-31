import { useEffect, useState, useCallback } from "react";
import {
  Server, Globe, Lock, Database, Wifi, Shield, RefreshCw,
  Check, ChevronDown, ChevronRight, Trash2, AlertTriangle, Save, Eye, EyeOff,
  Key, Copy, RotateCcw, Zap, CheckCheck, Mail, SendHorizontal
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
  const [ftpProtocol, setFtpProtocol] = useState("ftp");
  const [ftpTimeout, setFtpTimeout] = useState("30");
  const [ftpMaxConn, setFtpMaxConn] = useState("5");
  const [ftpSaving, setFtpSaving] = useState(false);
  const [ftpTesting, setFtpTesting] = useState(false);
  const [ftpTestResult, setFtpTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  // SMTP settings
  const [smtpEnabled, setSmtpEnabled] = useState(false);
  const [smtpHost, setSmtpHost] = useState("");
  const [smtpPort, setSmtpPort] = useState("587");
  const [smtpUser, setSmtpUser] = useState("");
  const [smtpPass, setSmtpPass] = useState("");
  const [smtpFrom, setSmtpFrom] = useState("");
  const [smtpSecure, setSmtpSecure] = useState(false);
  const [showSmtpPass, setShowSmtpPass] = useState(false);
  const [smtpSaving, setSmtpSaving] = useState(false);
  const [smtpTesting, setSmtpTesting] = useState(false);
  const [smtpTestTo, setSmtpTestTo] = useState("");
  const [smtpTestResult, setSmtpTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  // Endpoint auth
  const [apiKey, setApiKey] = useState("");
  const [apiKeyEnabled, setApiKeyEnabled] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [corsOrigins, setCorsOrigins] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [showWebhookSecret, setShowWebhookSecret] = useState(false);
  const [rotatingKey, setRotatingKey] = useState(false);
  const [rotatingWebhook, setRotatingWebhook] = useState(false);
  const [copied, setCopied] = useState<"key" | "webhook" | null>(null);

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
      setFtpProtocol(ftpCfg.protocol || "ftp");
      setFtpTimeout(String(ftpCfg.timeout || 30));
      setFtpMaxConn(String(ftpCfg.maxConnections || 5));

      setSmtpEnabled(s.smtp_enabled === "true");
      setSmtpHost(s.smtp_host || "");
      setSmtpPort(s.smtp_port || "587");
      setSmtpUser(s.smtp_user || "");
      setSmtpPass(s.smtp_pass || "");
      setSmtpFrom(s.smtp_from || "");
      setSmtpSecure(s.smtp_secure === "true");

      setApiKey(s.api_key || "");
      setApiKeyEnabled(s.api_key_enabled === "true");
      setCorsOrigins(s.cors_origins || "");
      setWebhookSecret(s.webhook_secret || "");

      // Auto-populate URL fields from current origin if not yet saved
      const origin = window.location.origin;
      if (!s.web_host_url) setWebHostUrl(origin);
      if (!s.admin_url) setAdminUrl(`${origin}/admin`);
      if (!s.api_url) setApiUrl(`${origin}/api`);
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
          protocol: ftpProtocol, timeout: Number(ftpTimeout), maxConnections: Number(ftpMaxConn),
        }),
        smtp_enabled: String(smtpEnabled),
        smtp_host: smtpHost,
        smtp_port: smtpPort,
        smtp_user: smtpUser,
        smtp_pass: smtpPass,
        smtp_from: smtpFrom,
        smtp_secure: String(smtpSecure),
        api_key_enabled: String(apiKeyEnabled),
        cors_origins: corsOrigins,
      });
      flash("All settings saved successfully");
    } catch (e: any) {
      flash(e.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const ftpConfig = () => ({
    host: ftpHost, port: Number(ftpPort), user: ftpUser,
    password: ftpPass, passive: ftpPassive, root: ftpRoot,
    protocol: ftpProtocol, timeout: Number(ftpTimeout), maxConnections: Number(ftpMaxConn),
  });

  const saveFtp = async () => {
    setFtpSaving(true);
    try {
      await updateSetting("ftp_config", JSON.stringify(ftpConfig()));
      flash("FTP settings saved");
    } catch (e: any) {
      flash(e.message, "error");
    } finally {
      setFtpSaving(false);
    }
  };

  const testFtp = async () => {
    setFtpTesting(true);
    setFtpTestResult(null);
    try {
      const r = await apiJSON(`${API_BASE}/ftp/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(ftpConfig()),
      });
      setFtpTestResult({ ok: true, msg: r.message });
    } catch (e: any) {
      setFtpTestResult({ ok: false, msg: e.message || "Connection failed" });
    } finally {
      setFtpTesting(false);
    }
  };

  const saveSmtp = async () => {
    setSmtpSaving(true);
    try {
      await setSettings({
        smtp_enabled: String(smtpEnabled),
        smtp_host: smtpHost,
        smtp_port: smtpPort,
        smtp_user: smtpUser,
        smtp_pass: smtpPass,
        smtp_from: smtpFrom,
        smtp_secure: String(smtpSecure),
      });
      flash("SMTP settings saved");
    } catch (e: any) {
      flash(e.message, "error");
    } finally {
      setSmtpSaving(false);
    }
  };

  const testSmtp = async () => {
    const to = smtpTestTo.trim();
    if (!to) { flash("Enter a recipient email to send the test to", "error"); return; }
    setSmtpTesting(true);
    setSmtpTestResult(null);
    try {
      const r = await apiJSON(`${API_BASE}/mail/smtp/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to }),
      });
      setSmtpTestResult({ ok: true, msg: r.message || "Test email sent" });
    } catch (e: any) {
      setSmtpTestResult({ ok: false, msg: e.message || "Test failed" });
    } finally {
      setSmtpTesting(false);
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

  const copyToClipboard = async (text: string, which: "key" | "webhook") => {
    await navigator.clipboard.writeText(text);
    setCopied(which);
    setTimeout(() => setCopied(null), 2000);
  };

  const rotateApiKey = async () => {
    setRotatingKey(true);
    try {
      const r = await apiJSON(`${API_BASE}/settings/rotate-api-key`, { method: "POST" });
      setApiKey(r.key);
      setShowApiKey(true);
      flash("New API key generated — copy it now, it will be masked when you leave this page");
    } catch (e: any) {
      flash(e.message, "error");
    } finally {
      setRotatingKey(false);
    }
  };

  const rotateWebhookSecret = async () => {
    setRotatingWebhook(true);
    try {
      const r = await apiJSON(`${API_BASE}/settings/rotate-webhook-secret`, { method: "POST" });
      setWebhookSecret(r.secret);
      setShowWebhookSecret(true);
      flash("New webhook secret generated — copy it now");
    } catch (e: any) {
      flash(e.message, "error");
    } finally {
      setRotatingWebhook(false);
    }
  };

  const autoDetectUrls = () => {
    const origin = window.location.origin;
    setWebHostUrl(origin);
    setAdminUrl(`${origin}/admin`);
    setApiUrl(`${origin}/api`);
    flash("URLs auto-detected from current domain");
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
        <div className="px-5 py-2.5 flex items-center justify-between border-b border-white/5">
          <p className="text-xs text-slate-500">These URLs are used in emails, OAuth callbacks, and API responses.</p>
          <button
            onClick={autoDetectUrls}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 text-xs border border-blue-500/20 transition"
          >
            <Zap className="w-3 h-3" />
            Auto-detect
          </button>
        </div>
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

      {/* Endpoint Auth */}
      <SectionCard title="Endpoint Authentication" icon={Key}>
        {/* API Key row */}
        <div className="px-5 py-4 border-b border-white/5">
          <div className="flex items-start justify-between gap-4 mb-3">
            <div>
              <p className="text-sm font-medium text-white">API Bearer Key</p>
              <p className="text-xs text-slate-500 mt-0.5">
                Bearer token used by external services to authenticate requests to <span className="font-mono text-slate-400">/api/*</span>
              </p>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <span className="text-xs text-slate-500">Require key</span>
              <Toggle value={apiKeyEnabled} onChange={setApiKeyEnabled} />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0 bg-white/5 border border-white/10 rounded-lg px-3 py-2 font-mono text-sm text-slate-300 overflow-hidden">
              {apiKey
                ? (showApiKey ? apiKey : `${apiKey.slice(0, 10)}${"•".repeat(28)}`)
                : <span className="text-slate-600 not-italic text-xs">No key generated yet</span>
              }
            </div>
            {apiKey && (
              <>
                <button
                  onClick={() => setShowApiKey(v => !v)}
                  className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition"
                  title={showApiKey ? "Hide key" : "Reveal key"}
                >
                  {showApiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
                <button
                  onClick={() => copyToClipboard(apiKey, "key")}
                  className={`p-2 rounded-lg transition ${copied === "key" ? "bg-emerald-500/20 text-emerald-400" : "bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white"}`}
                  title="Copy API key"
                >
                  {copied === "key" ? <CheckCheck className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </>
            )}
            <button
              onClick={rotateApiKey}
              disabled={rotatingKey}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-pink-600/20 hover:bg-pink-600/30 text-pink-400 text-xs border border-pink-500/20 transition disabled:opacity-50 flex-shrink-0"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${rotatingKey ? "animate-spin" : ""}`} />
              {rotatingKey ? "Generating…" : apiKey ? "Rotate" : "Generate"}
            </button>
          </div>
          {apiKey && showApiKey && (
            <p className="mt-2 text-xs text-amber-400 flex items-center gap-1.5">
              <Shield className="w-3 h-3" />
              Copy this key now — it will be masked once you navigate away.
            </p>
          )}
        </div>

        {/* CORS Origins */}
        <div className="px-5 py-4 border-b border-white/5">
          <div className="mb-2">
            <p className="text-sm font-medium text-white">Allowed CORS Origins</p>
            <p className="text-xs text-slate-500 mt-0.5">
              Origins allowed to make cross-origin requests to the API. One per line, or <span className="font-mono">*</span> to allow all.
            </p>
          </div>
          <textarea
            value={corsOrigins}
            onChange={e => setCorsOrigins(e.target.value)}
            placeholder={"https://myapp.example.com\nhttps://app2.example.com"}
            rows={3}
            className="w-full bg-white/5 border border-white/10 text-white text-sm rounded-lg px-3 py-2 outline-none focus:border-pink-500/50 font-mono resize-none"
          />
        </div>

        {/* Webhook Secret */}
        <div className="px-5 py-4">
          <div className="mb-3">
            <p className="text-sm font-medium text-white">Webhook Signing Secret</p>
            <p className="text-xs text-slate-500 mt-0.5">
              HMAC-SHA256 secret used to sign outgoing webhook payloads. Verify with <span className="font-mono text-slate-400">X-Svify-Signature</span> header.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0 bg-white/5 border border-white/10 rounded-lg px-3 py-2 font-mono text-sm text-slate-300 overflow-hidden">
              {webhookSecret
                ? (showWebhookSecret ? webhookSecret : `${webhookSecret.slice(0, 10)}${"•".repeat(28)}`)
                : <span className="text-slate-600 not-italic text-xs">No secret generated yet</span>
              }
            </div>
            {webhookSecret && (
              <>
                <button
                  onClick={() => setShowWebhookSecret(v => !v)}
                  className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition"
                  title={showWebhookSecret ? "Hide secret" : "Reveal secret"}
                >
                  {showWebhookSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
                <button
                  onClick={() => copyToClipboard(webhookSecret, "webhook")}
                  className={`p-2 rounded-lg transition ${copied === "webhook" ? "bg-emerald-500/20 text-emerald-400" : "bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white"}`}
                  title="Copy webhook secret"
                >
                  {copied === "webhook" ? <CheckCheck className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </>
            )}
            <button
              onClick={rotateWebhookSecret}
              disabled={rotatingWebhook}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-purple-600/20 hover:bg-purple-600/30 text-purple-400 text-xs border border-purple-500/20 transition disabled:opacity-50 flex-shrink-0"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${rotatingWebhook ? "animate-spin" : ""}`} />
              {rotatingWebhook ? "Generating…" : webhookSecret ? "Rotate" : "Generate"}
            </button>
          </div>
        </div>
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

      {/* SMTP / Email Config */}
      <SectionCard title="Email (SMTP)" icon={Mail} defaultOpen={false}>
        <Field label="Enable SMTP" description="Turn on to allow Svify to send real emails to users">
          <Toggle value={smtpEnabled} onChange={v => { setSmtpEnabled(v); setSmtpTestResult(null); }} />
        </Field>
        {smtpEnabled && (
          <>
            <Field label="SMTP Host" description="Your mail server hostname (e.g. smtp.gmail.com)">
              <TextInput value={smtpHost} onChange={v => { setSmtpHost(v); setSmtpTestResult(null); }} placeholder="smtp.example.com" mono />
            </Field>
            <Field label="Port" description="587 for STARTTLS · 465 for TLS · 25 for plain">
              <div className="flex items-center gap-2">
                <TextInput value={smtpPort} onChange={v => { setSmtpPort(v); setSmtpTestResult(null); }} placeholder="587" mono />
                <div className="flex gap-1">
                  {(["25", "465", "587"] as const).map(p => (
                    <button
                      key={p}
                      onClick={() => { setSmtpPort(p); setSmtpSecure(p === "465"); setSmtpTestResult(null); }}
                      className={`px-2 py-1 rounded text-xs font-mono transition border ${
                        smtpPort === p
                          ? "bg-pink-600 border-pink-500 text-white"
                          : "bg-white/5 border-white/10 text-slate-400 hover:text-white"
                      }`}
                    >{p}</button>
                  ))}
                </div>
              </div>
            </Field>
            <Field label="Username" description="SMTP account username / email address">
              <TextInput value={smtpUser} onChange={v => { setSmtpUser(v); setSmtpTestResult(null); }} placeholder="user@example.com" />
            </Field>
            <Field label="Password" description="SMTP account password or app-specific password">
              <div className="flex items-center gap-1.5">
                <TextInput
                  value={smtpPass}
                  onChange={v => { setSmtpPass(v); setSmtpTestResult(null); }}
                  placeholder="••••••••"
                  type={showSmtpPass ? "text" : "password"}
                />
                <button
                  onClick={() => setShowSmtpPass(v => !v)}
                  className="p-1.5 rounded-lg bg-white/5 text-slate-400 hover:text-white transition"
                >
                  {showSmtpPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </Field>
            <Field label="From Address" description="The email address that appears in the From header (defaults to username if blank)">
              <TextInput value={smtpFrom} onChange={setSmtpFrom} placeholder="noreply@example.com" />
            </Field>
            <Field label="Use TLS (SSL on port 465)" description="Enable for port 465 · leave off for STARTTLS on port 587">
              <Toggle value={smtpSecure} onChange={setSmtpSecure} />
            </Field>

            {/* Test email row */}
            <div className="px-5 py-4 border-t border-white/5">
              <p className="text-sm font-medium text-white mb-2">Send a Test Email</p>
              <p className="text-xs text-slate-500 mb-3">
                Verify your SMTP settings by sending a test message. Save your settings first, then enter a recipient address.
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="email"
                  value={smtpTestTo}
                  onChange={e => setSmtpTestTo(e.target.value)}
                  placeholder="recipient@example.com"
                  className="flex-1 bg-white/5 border border-white/10 text-white text-sm rounded-lg px-3 py-2 outline-none focus:border-pink-500/50 placeholder-slate-600"
                />
                <button
                  onClick={testSmtp}
                  disabled={smtpTesting || !smtpHost || !smtpUser}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 text-sm transition disabled:opacity-40 flex-shrink-0"
                >
                  <SendHorizontal className="w-3.5 h-3.5" />
                  {smtpTesting ? "Sending…" : "Send Test"}
                </button>
              </div>

              {smtpTestResult && (
                <div className={`mt-2 px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2 ${
                  smtpTestResult.ok
                    ? "bg-emerald-900/40 text-emerald-400 border border-emerald-700/40"
                    : "bg-red-900/40 text-red-400 border border-red-700/40"
                }`}>
                  {smtpTestResult.ok ? <Check className="w-3.5 h-3.5 flex-shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />}
                  {smtpTestResult.msg}
                </div>
              )}
            </div>
          </>
        )}

        {/* Save button */}
        <div className="flex items-center gap-2 px-5 py-4 border-t border-white/5">
          <button
            onClick={saveSmtp}
            disabled={smtpSaving}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-pink-600 hover:bg-pink-500 text-white text-sm font-medium transition disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {smtpSaving ? "Saving…" : "Save SMTP"}
          </button>
          {!smtpEnabled && (
            <p className="text-xs text-slate-500">
              Enable SMTP above — automated emails (welcome, password reset, etc.) will not be delivered until it is configured.
            </p>
          )}
        </div>
      </SectionCard>

      {/* FTP Config */}
      <SectionCard title="FTP Server" icon={Wifi} defaultOpen={false}>
        <Field label="Protocol" description="Connection protocol to use">
          <div className="flex gap-1.5">
            {(["ftp", "ftps", "sftp"] as const).map(p => (
              <button
                key={p}
                onClick={() => {
                  setFtpProtocol(p);
                  setFtpPort(p === "ftps" ? "990" : p === "sftp" ? "22" : "21");
                  setFtpTestResult(null);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-mono font-semibold uppercase transition border ${
                  ftpProtocol === p
                    ? "bg-pink-600 border-pink-500 text-white"
                    : "bg-white/5 border-white/10 text-slate-400 hover:text-white"
                }`}
              >{p}</button>
            ))}
          </div>
        </Field>
        <Field label="Host" description="Hostname or IP address of the server">
          <TextInput value={ftpHost} onChange={v => { setFtpHost(v); setFtpTestResult(null); }} placeholder="ftp.example.com" mono />
        </Field>
        <Field label="Port" description={`Default: ${ftpProtocol === "ftps" ? "990" : ftpProtocol === "sftp" ? "22" : "21"}`}>
          <TextInput value={ftpPort} onChange={setFtpPort} placeholder={ftpProtocol === "ftps" ? "990" : ftpProtocol === "sftp" ? "22" : "21"} mono />
        </Field>
        <Field label="Username" description="Account username for authentication">
          <TextInput value={ftpUser} onChange={v => { setFtpUser(v); setFtpTestResult(null); }} placeholder="ftpuser" />
        </Field>
        <Field label="Password" description="Account password">
          <div className="flex items-center gap-1.5">
            <TextInput value={ftpPass} onChange={v => { setFtpPass(v); setFtpTestResult(null); }} placeholder="••••••••" type={showFtpPass ? "text" : "password"} />
            <button onClick={() => setShowFtpPass(v => !v)} className="p-1.5 rounded-lg bg-white/5 text-slate-400 hover:text-white transition">
              {showFtpPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          </div>
        </Field>
        <Field label="Root Directory" description="Remote path to treat as the root for file access">
          <TextInput value={ftpRoot} onChange={setFtpRoot} placeholder="/" mono />
        </Field>
        <Field label="Connection Timeout" description="Seconds to wait before timing out">
          <TextInput value={ftpTimeout} onChange={setFtpTimeout} placeholder="30" mono />
        </Field>
        <Field label="Max Connections" description="Maximum simultaneous FTP connections allowed">
          <TextInput value={ftpMaxConn} onChange={setFtpMaxConn} placeholder="5" mono />
        </Field>
        <Field label="Passive Mode" description="Use PASV mode — recommended for most firewalls">
          <Toggle value={ftpPassive} onChange={setFtpPassive} />
        </Field>

        {/* Test result banner */}
        {ftpTestResult && (
          <div className={`mx-5 mb-3 px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2 ${
            ftpTestResult.ok
              ? "bg-emerald-900/40 text-emerald-400 border border-emerald-700/40"
              : "bg-red-900/40 text-red-400 border border-red-700/40"
          }`}>
            {ftpTestResult.ok ? <Check className="w-3.5 h-3.5 flex-shrink-0" /> : <span className="flex-shrink-0">✕</span>}
            {ftpTestResult.msg}
          </div>
        )}

        {/* Action buttons */}
        <div className="flex items-center gap-2 px-5 py-4 border-t border-white/5">
          <button
            onClick={testFtp}
            disabled={ftpTesting || !ftpHost || !ftpUser}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 text-sm transition disabled:opacity-40"
          >
            <Zap className="w-3.5 h-3.5" />
            {ftpTesting ? "Testing…" : "Test Connection"}
          </button>
          <button
            onClick={saveFtp}
            disabled={ftpSaving}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-pink-600 hover:bg-pink-500 text-white text-sm font-medium transition disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {ftpSaving ? "Saving…" : "Save FTP"}
          </button>
        </div>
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
