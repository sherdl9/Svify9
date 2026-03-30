import { useEffect, useState } from "react";
import { useAdminStore } from "@/store/useAdminStore";
import { listAdmins, createAdmin, updateAdmin, deleteAdmin, listRoles } from "@/lib/api";
import { ShieldAlert, Plus, Trash2, Pencil, Check, X, RefreshCw, Crown, User, Shield, Link as LinkIcon } from "lucide-react";

interface AdminRole {
  id: string;
  name: string;
  color: string;
  permissions: string;
  description: string | null;
}

interface AdminRow {
  id: string;
  email: string;
  username: string;
  role: string;
  permissions: string | null;
  customRoleId: string | null;
  customRole: AdminRole | null;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string | null;
}

const RESOURCES = ["users", "settings", "database", "admins", "system", "logs", "interface"] as const;
const ACTIONS: Record<string, { key: string; label: string }[]> = {
  users:     [{ key: "read", label: "View" }, { key: "write", label: "Edit" }, { key: "delete", label: "Delete" }],
  settings:  [{ key: "read", label: "View" }, { key: "write", label: "Edit" }],
  database:  [{ key: "export", label: "Export" }, { key: "import", label: "Import" }],
  admins:    [{ key: "read", label: "View" }, { key: "write", label: "Edit" }, { key: "delete", label: "Delete" }],
  system:    [{ key: "read", label: "View" }, { key: "restart", label: "Restart" }, { key: "logs", label: "Logs" }],
  logs:      [{ key: "read", label: "View" }],
  interface: [{ key: "read", label: "View" }, { key: "write", label: "Edit" }],
};

const DEFAULT_PERMS: Record<string, string[]> = {
  users: ["read"], settings: ["read"], database: [], admins: [], system: ["read"], logs: ["read"], interface: ["read"],
};

function PermissionMatrix({ permissions, onChange, disabled }: {
  permissions: Record<string, string[]>;
  onChange: (p: Record<string, string[]>) => void;
  disabled?: boolean;
}) {
  const toggle = (resource: string, action: string) => {
    const cur = permissions[resource] || [];
    const has = cur.includes(action);
    onChange({ ...permissions, [resource]: has ? cur.filter(a => a !== action) : [...cur, action] });
  };

  return (
    <div className="space-y-2">
      {RESOURCES.map(resource => (
        <div key={resource} className="flex items-start gap-3">
          <span className="text-xs text-slate-500 w-20 pt-1 capitalize">{resource}</span>
          <div className="flex gap-1.5 flex-wrap">
            {ACTIONS[resource].map(({ key, label }) => {
              const has = (permissions[resource] || []).includes(key);
              return (
                <button key={key} type="button" disabled={disabled} onClick={() => toggle(resource, key)}
                  className={`text-xs px-2 py-0.5 rounded border transition ${
                    has ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-400" : "bg-white/5 border-white/10 text-slate-500 hover:border-white/25"
                  } disabled:opacity-50`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function RoleBadge({ role }: { role: AdminRow }) {
  if (role.role === "master") {
    return (
      <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border bg-yellow-500/10 border-yellow-500/25 text-yellow-400 font-medium">
        <Crown className="w-2.5 h-2.5" /> Master
      </span>
    );
  }
  if (role.customRole) {
    return (
      <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border font-medium" style={{ color: role.customRole.color, borderColor: role.customRole.color + "44", backgroundColor: role.customRole.color + "15" }}>
        <Shield className="w-2.5 h-2.5" /> {role.customRole.name}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border bg-blue-500/10 border-blue-500/25 text-blue-400 font-medium">
      <ShieldAlert className="w-2.5 h-2.5" /> Admin
    </span>
  );
}

export default function AdminsPage() {
  const { admin: currentAdmin } = useAdminStore();
  const [admins, setAdmins] = useState<AdminRow[]>([]);
  const [roles, setRoles] = useState<AdminRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [permMode, setPermMode] = useState<"role" | "custom">("role");
  const [editPermMode, setEditPermMode] = useState<"role" | "custom">("role");

  const [form, setForm] = useState({
    email: "", username: "", password: "",
    customRoleId: "",
    permissions: { ...DEFAULT_PERMS } as Record<string, string[]>,
  });
  const [editForm, setEditForm] = useState<any>({});

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 4000); };

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [adminData, roleData] = await Promise.all([listAdmins(), listRoles()]);
      setAdmins(adminData.admins);
      setRoles(roleData.roles);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const payload: any = { email: form.email, username: form.username, password: form.password };
      if (permMode === "role" && form.customRoleId) {
        payload.customRoleId = form.customRoleId;
      } else {
        payload.permissions = form.permissions;
      }
      await createAdmin(payload);
      flash("Admin created successfully");
      setShowCreate(false);
      setForm({ email: "", username: "", password: "", customRoleId: "", permissions: { ...DEFAULT_PERMS } });
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const startEdit = (a: AdminRow) => {
    setEditing(a.id);
    let perms = { ...DEFAULT_PERMS };
    try { perms = JSON.parse(a.permissions || "{}"); } catch {}
    const hasRole = !!a.customRoleId;
    setEditPermMode(hasRole ? "role" : "custom");
    setEditForm({
      email: a.email,
      username: a.username,
      password: "",
      customRoleId: a.customRoleId || "",
      permissions: perms,
      isActive: a.isActive,
    });
  };

  const handleUpdate = async (id: string) => {
    setError("");
    try {
      const updates: any = { isActive: editForm.isActive };
      if (editForm.password) updates.password = editForm.password;
      if (isMaster) {
        updates.email = editForm.email;
        updates.username = editForm.username;
      }
      if (editPermMode === "role") {
        updates.customRoleId = editForm.customRoleId || null;
      } else {
        updates.customRoleId = null;
        updates.permissions = editForm.permissions;
      }
      await updateAdmin(id, updates);
      flash("Admin updated");
      setEditing(null);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleDelete = async (id: string, username: string) => {
    if (!confirm(`Delete admin "${username}"? This cannot be undone.`)) return;
    setError("");
    try {
      await deleteAdmin(id);
      flash("Admin deleted");
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const isMaster = currentAdmin?.role === "master";

  const inputCls = "w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-emerald-500/50";
  const selectCls = "w-full bg-[#1a1a1a] border border-white/10 text-white rounded-lg px-3 py-2 text-sm outline-none focus:border-emerald-500/50";

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-white">Admin Accounts</h1>
          <p className="text-sm text-slate-400 mt-0.5">Manage admin access, roles, and permissions</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} disabled={loading} className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 transition">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
          {isMaster && (
            <button onClick={() => { setShowCreate(v => !v); setError(""); }}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-sm text-white font-medium transition">
              <Plus className="w-3.5 h-3.5" /> Add Admin
            </button>
          )}
        </div>
      </div>

      {error && <div className="bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg px-4 py-3 text-sm mb-4">{error}</div>}
      {msg && <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-lg px-4 py-2.5 text-sm mb-4 flex items-center gap-2"><Check className="w-4 h-4" />{msg}</div>}

      {/* Create form */}
      {showCreate && (
        <div className="bg-[#111] border border-white/5 rounded-xl p-5 mb-5">
          <h2 className="text-sm font-semibold text-white mb-4">Create New Admin</h2>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Email <span className="text-red-400">*</span></label>
                <input type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                  placeholder="admin@example.com" className={inputCls} required />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Username <span className="text-red-400">*</span></label>
                <input type="text" value={form.username} onChange={e => setForm(f => ({ ...f, username: e.target.value }))}
                  placeholder="adminuser" className={inputCls} required />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Password <span className="text-red-400">*</span></label>
                <input type="password" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                  placeholder="Min. 8 characters" className={inputCls} required />
              </div>
            </div>

            {/* Permissions mode */}
            <div>
              <label className="text-xs text-slate-400 mb-2 block">Permissions Source</label>
              <div className="flex gap-2 mb-3">
                <button type="button" onClick={() => setPermMode("role")}
                  className={`px-3 py-1.5 rounded-lg text-sm border transition ${permMode === "role" ? "bg-emerald-600/20 border-emerald-500/40 text-emerald-400" : "bg-white/5 border-white/10 text-slate-400 hover:text-white"}`}>
                  Use a Role
                </button>
                <button type="button" onClick={() => setPermMode("custom")}
                  className={`px-3 py-1.5 rounded-lg text-sm border transition ${permMode === "custom" ? "bg-emerald-600/20 border-emerald-500/40 text-emerald-400" : "bg-white/5 border-white/10 text-slate-400 hover:text-white"}`}>
                  Custom Permissions
                </button>
              </div>
              {permMode === "role" ? (
                roles.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-white/5 rounded-lg px-3 py-2.5">
                    No roles created yet. <a href="/admin/roles" className="text-emerald-400 underline">Create a role first</a> or use custom permissions.
                  </p>
                ) : (
                  <div>
                    <select value={form.customRoleId} onChange={e => setForm(f => ({ ...f, customRoleId: e.target.value }))} className={selectCls}>
                      <option value="">— No role (no permissions) —</option>
                      {roles.map(r => <option key={r.id} value={r.id}>{r.name}{r.description ? ` — ${r.description}` : ""}</option>)}
                    </select>
                    {form.customRoleId && (() => {
                      const r = roles.find(x => x.id === form.customRoleId);
                      if (!r) return null;
                      const perms = (() => { try { return JSON.parse(r.permissions); } catch { return {}; } })();
                      const flat = Object.entries(perms).flatMap(([res, acts]: any) => acts.map((a: string) => `${res}:${a}`));
                      return flat.length > 0 ? (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {flat.map(p => <span key={p} className="text-xs px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">{p}</span>)}
                        </div>
                      ) : <p className="text-xs text-slate-600 mt-1.5">This role has no permissions set.</p>;
                    })()}
                  </div>
                )
              ) : (
                <PermissionMatrix permissions={form.permissions} onChange={perms => setForm(f => ({ ...f, permissions: perms }))} />
              )}
            </div>

            <div className="flex gap-2">
              <button type="submit" className="bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold rounded-lg px-4 py-2 transition">Create Admin</button>
              <button type="button" onClick={() => setShowCreate(false)} className="bg-white/5 text-slate-400 text-sm rounded-lg px-4 py-2 hover:bg-white/10 transition">Cancel</button>
            </div>
          </form>
        </div>
      )}

      {/* Admin list */}
      <div className="space-y-3">
        {loading ? (
          [...Array(3)].map((_, i) => <div key={i} className="h-20 bg-white/5 rounded-xl animate-pulse" />)
        ) : admins.length === 0 ? (
          <div className="text-slate-500 text-sm text-center py-8">No admin accounts found</div>
        ) : admins.map(a => (
          <div key={a.id} className="bg-[#111] border border-white/5 rounded-xl p-5">
            {editing === a.id ? (
              <div className="space-y-4">
                {/* Only master can edit email/username */}
                {isMaster && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-slate-400 mb-1 block">Email</label>
                      <input type="email" value={editForm.email} onChange={e => setEditForm((f: any) => ({ ...f, email: e.target.value }))} className={inputCls} />
                    </div>
                    <div>
                      <label className="text-xs text-slate-400 mb-1 block">Username</label>
                      <input type="text" value={editForm.username} onChange={e => setEditForm((f: any) => ({ ...f, username: e.target.value }))} className={inputCls} />
                    </div>
                  </div>
                )}
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">New Password <span className="text-slate-600">(leave blank to keep)</span></label>
                  <input type="password" value={editForm.password} onChange={e => setEditForm((f: any) => ({ ...f, password: e.target.value }))}
                    placeholder="New password…" className={inputCls} />
                </div>

                {a.role !== "master" && (
                  <>
                    <div>
                      <label className="text-xs text-slate-400 mb-2 block">Permissions Source</label>
                      <div className="flex gap-2 mb-3">
                        <button type="button" onClick={() => setEditPermMode("role")}
                          className={`px-3 py-1.5 rounded-lg text-sm border transition ${editPermMode === "role" ? "bg-emerald-600/20 border-emerald-500/40 text-emerald-400" : "bg-white/5 border-white/10 text-slate-400 hover:text-white"}`}>
                          Use a Role
                        </button>
                        <button type="button" onClick={() => setEditPermMode("custom")}
                          className={`px-3 py-1.5 rounded-lg text-sm border transition ${editPermMode === "custom" ? "bg-emerald-600/20 border-emerald-500/40 text-emerald-400" : "bg-white/5 border-white/10 text-slate-400 hover:text-white"}`}>
                          Custom Permissions
                        </button>
                      </div>
                      {editPermMode === "role" ? (
                        <select value={editForm.customRoleId} onChange={e => setEditForm((f: any) => ({ ...f, customRoleId: e.target.value }))} className={selectCls}>
                          <option value="">— No role —</option>
                          {roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                        </select>
                      ) : (
                        <PermissionMatrix permissions={editForm.permissions || {}} onChange={perms => setEditForm((f: any) => ({ ...f, permissions: perms }))} />
                      )}
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={editForm.isActive} onChange={e => setEditForm((f: any) => ({ ...f, isActive: e.target.checked }))}
                        className="w-3.5 h-3.5 rounded accent-emerald-500" />
                      <span className="text-xs text-slate-300">Account Active</span>
                    </label>
                  </>
                )}

                <div className="flex gap-2">
                  <button onClick={() => handleUpdate(a.id)} className="bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold rounded-lg px-4 py-2 transition flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5" /> Save
                  </button>
                  <button onClick={() => setEditing(null)} className="bg-white/5 text-slate-400 text-sm rounded-lg px-4 py-2 hover:bg-white/10 transition flex items-center gap-1.5">
                    <X className="w-3.5 h-3.5" /> Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${a.role === "master" ? "bg-yellow-500/20" : "bg-white/5"}`}>
                    {a.role === "master" ? <Crown className="w-4 h-4 text-yellow-400" /> : <User className="w-4 h-4 text-slate-400" />}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-semibold text-white">{a.username}</p>
                      <RoleBadge role={a} />
                      {!a.isActive && <span className="text-xs px-1.5 py-0.5 rounded border bg-red-500/10 border-red-500/20 text-red-400">Disabled</span>}
                      {a.id === currentAdmin?.id && <span className="text-xs text-slate-600">(you)</span>}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{a.email}</p>
                    <p className="text-xs text-slate-700 mt-0.5">
                      Last login: {a.lastLoginAt ? new Date(a.lastLoginAt).toLocaleString() : "Never"}
                    </p>
                  </div>
                </div>
                {(isMaster || a.id === currentAdmin?.id) && (
                  <div className="flex gap-1.5 flex-shrink-0">
                    {(isMaster || a.id === currentAdmin?.id) && a.role !== "master" && (
                      <button onClick={() => startEdit(a)} className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {isMaster && a.role === "master" && a.id === currentAdmin?.id && (
                      <button onClick={() => startEdit(a)} className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition" title="Edit master account">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {isMaster && a.id !== currentAdmin?.id && a.role !== "master" && (
                      <button onClick={() => handleDelete(a.id, a.username)} className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 transition">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
