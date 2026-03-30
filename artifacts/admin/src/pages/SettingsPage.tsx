import { useEffect, useState } from "react";
import { getSettings, updateSetting } from "@/lib/api";
import { Check, RefreshCw, Pencil, X } from "lucide-react";

interface SettingsMap { [key: string]: string }

const SETTING_LABELS: Record<string, { label: string; description: string; type: "text" | "toggle" }> = {
  registration_enabled: { label: "User Registration", description: "Allow new users to register accounts", type: "toggle" },
  maintenance_mode: { label: "Maintenance Mode", description: "Show maintenance page to all non-admin users", type: "toggle" },
  app_name: { label: "App Name", description: "The display name of the application", type: "text" },
  contact_email: { label: "Contact Email", description: "Admin contact email shown to users", type: "text" },
  max_playlists_free: { label: "Max Playlists (Free)", description: "Maximum playlists for non-premium users", type: "text" },
  max_playlists_premium: { label: "Max Playlists (Premium)", description: "Maximum playlists for premium users", type: "text" },
};

export default function SettingsPage() {
  const [settings, setSettings] = useState<SettingsMap>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getSettings();
      setSettings(data);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 3000); };

  const startEdit = (key: string) => {
    setEditing(key);
    setEditValue(settings[key] || "");
  };

  const save = async (key: string) => {
    setSaving(true);
    try {
      await updateSetting(key, editValue);
      setSettings(prev => ({ ...prev, [key]: editValue }));
      setEditing(null);
      flash(`"${SETTING_LABELS[key]?.label || key}" updated`);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleSetting = async (key: string) => {
    const current = settings[key];
    const newValue = current === "true" ? "false" : "true";
    setSaving(true);
    try {
      await updateSetting(key, newValue);
      setSettings(prev => ({ ...prev, [key]: newValue }));
      flash(`"${SETTING_LABELS[key]?.label || key}" updated`);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const allKeys = Object.keys({ ...SETTING_LABELS, ...settings });
  const uniqueKeys = [...new Set(allKeys)];

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-white">Settings</h1>
          <p className="text-sm text-slate-400 mt-0.5">Configure application settings</p>
        </div>
        <button onClick={load} disabled={loading} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-sm text-slate-300 transition">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && <div className="bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg px-4 py-3 text-sm mb-4">{error}</div>}
      {msg && <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-lg px-4 py-2.5 text-sm mb-4 flex items-center gap-2"><Check className="w-4 h-4" />{msg}</div>}

      <div className="bg-[#111] border border-white/5 rounded-xl divide-y divide-white/5 overflow-hidden">
        {loading ? (
          <div className="p-6 text-center text-slate-500 text-sm">Loading settings…</div>
        ) : uniqueKeys.length === 0 ? (
          <div className="p-6 text-center text-slate-500 text-sm">No settings found</div>
        ) : (
          uniqueKeys.map(key => {
            const meta = SETTING_LABELS[key];
            const value = settings[key] ?? "";
            const isToggle = meta?.type === "toggle";

            return (
              <div key={key} className="px-5 py-4 flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-white">{meta?.label || key}</p>
                  {meta?.description && <p className="text-xs text-slate-500 mt-0.5">{meta.description}</p>}
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  {isToggle ? (
                    <button
                      onClick={() => toggleSetting(key)}
                      disabled={saving}
                      className={`relative w-10 h-5.5 rounded-full transition-colors ${value === "true" ? "bg-emerald-600" : "bg-white/10"}`}
                      style={{ height: "22px" }}
                    >
                      <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${value === "true" ? "left-5" : "left-0.5"}`} />
                    </button>
                  ) : editing === key ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={editValue}
                        onChange={e => setEditValue(e.target.value)}
                        onKeyDown={e => { if (e.key === "Enter") save(key); if (e.key === "Escape") setEditing(null); }}
                        className="bg-white/5 border border-white/10 text-white rounded-lg px-2.5 py-1.5 text-sm outline-none focus:border-emerald-500/50 w-40"
                        autoFocus
                      />
                      <button onClick={() => save(key)} disabled={saving} className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition">
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => setEditing(null)} className="p-1.5 rounded-lg bg-white/5 text-slate-400 hover:text-white transition">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-slate-300 font-mono bg-white/5 px-2 py-1 rounded">{value || "—"}</span>
                      <button onClick={() => startEdit(key)} className="p-1.5 rounded-lg text-slate-500 hover:text-white hover:bg-white/5 transition">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
