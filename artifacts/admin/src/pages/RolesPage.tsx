import { useEffect, useState } from "react";
import { listRoles, createRole, updateRole, deleteRole } from "@/lib/api";
import { Shield, Plus, Pencil, Trash2, Check, X, RefreshCw, ChevronDown, ChevronUp } from "lucide-react";

interface Role {
  id: string;
  name: string;
  description: string | null;
  color: string;
  permissions: string;
  isBuiltin: boolean;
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

const PRESET_COLORS = [
  "#6366f1", "#8b5cf6", "#ec4899", "#FF2D95", "#f59e0b",
  "#10b981", "#06b6d4", "#3b82f6", "#ef4444", "#f97316",
];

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

  const toggleAll = (resource: string) => {
    const all = ACTIONS[resource].map(a => a.key);
    const cur = permissions[resource] || [];
    const hasAll = all.every(a => cur.includes(a));
    onChange({ ...permissions, [resource]: hasAll ? [] : all });
  };

  return (
    <div className="space-y-3">
      {RESOURCES.map(resource => {
        const cur = permissions[resource] || [];
        const allActions = ACTIONS[resource].map(a => a.key);
        const allSelected = allActions.every(a => cur.includes(a));
        return (
          <div key={resource} className="bg-white/[0.02] border border-white/5 rounded-lg p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">{resource}</span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => toggleAll(resource)}
                className={`text-xs px-2 py-0.5 rounded border transition ${allSelected ? "bg-emerald-500/20 border-emerald-500/30 text-emerald-400" : "bg-white/5 border-white/10 text-slate-500 hover:text-slate-300"}`}
              >
                {allSelected ? "Deselect all" : "Select all"}
              </button>
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {ACTIONS[resource].map(({ key, label }) => {
                const has = cur.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={disabled}
                    onClick={() => toggle(resource, key)}
                    className={`text-xs px-2.5 py-1 rounded-md border transition ${
                      has
                        ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-400"
                        : "bg-white/5 border-white/10 text-slate-500 hover:border-white/25 hover:text-slate-300"
                    } disabled:cursor-not-allowed`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

const DEFAULT_PERMS: Record<string, string[]> = {
  users: ["read"], settings: ["read"], database: [], admins: [], system: ["read"], logs: ["read"], interface: ["read"],
};

function parsePerms(raw: string): Record<string, string[]> {
  try { return JSON.parse(raw); } catch { return { ...DEFAULT_PERMS }; }
}

function countPerms(perms: Record<string, string[]>): number {
  return Object.values(perms).reduce((n, a) => n + a.length, 0);
}

export default function RolesPage() {
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const [form, setForm] = useState({ name: "", description: "", color: "#6366f1", permissions: { ...DEFAULT_PERMS } });
  const [editForm, setEditForm] = useState<any>({});

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 4000); };

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await listRoles();
      setRoles(data.roles);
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
      await createRole(form);
      flash("Role created");
      setShowCreate(false);
      setForm({ name: "", description: "", color: "#6366f1", permissions: { ...DEFAULT_PERMS } });
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const startEdit = (r: Role) => {
    setEditing(r.id);
    setEditForm({ name: r.name, description: r.description || "", color: r.color, permissions: parsePerms(r.permissions) });
    setExpanded(prev => new Set([...prev, r.id]));
  };

  const handleUpdate = async (id: string) => {
    setError("");
    try {
      await updateRole(id, editForm);
      flash("Role updated");
      setEditing(null);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Delete role "${name}"? Admins with this role will lose it.`)) return;
    setError("");
    try {
      await deleteRole(id);
      flash("Role deleted");
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const toggleExpand = (id: string) => {
    setExpanded(prev => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-white">Roles</h1>
          <p className="text-sm text-slate-400 mt-0.5">Create named roles with custom permission sets and assign them to admins</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} disabled={loading} className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 transition">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            onClick={() => { setShowCreate(v => !v); setError(""); }}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-sm text-white font-medium transition"
          >
            <Plus className="w-3.5 h-3.5" /> New Role
          </button>
        </div>
      </div>

      {error && <div className="bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg px-4 py-3 text-sm mb-4">{error}</div>}
      {msg && <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-lg px-4 py-2.5 text-sm mb-4 flex items-center gap-2"><Check className="w-4 h-4" />{msg}</div>}

      {/* Create Form */}
      {showCreate && (
        <form onSubmit={handleCreate} className="bg-[#111] border border-white/5 rounded-xl p-5 mb-5 space-y-4">
          <h2 className="text-sm font-semibold text-white">Create New Role</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-400 mb-1 block">Role Name <span className="text-red-400">*</span></label>
              <input
                type="text"
                value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Moderator, Editor, Support"
                className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-emerald-500/50"
                required
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 mb-1 block">Description</label>
              <input
                type="text"
                value={form.description}
                onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                placeholder="What can this role do?"
                className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-emerald-500/50"
              />
            </div>
          </div>
          <div>
            <label className="text-xs text-slate-400 mb-2 block">Badge Color</label>
            <div className="flex items-center gap-2 flex-wrap">
              {PRESET_COLORS.map(c => (
                <button key={c} type="button" onClick={() => setForm(f => ({ ...f, color: c }))}
                  className={`w-6 h-6 rounded-full transition-transform ${form.color === c ? "scale-125 ring-2 ring-white/40" : "hover:scale-110"}`}
                  style={{ backgroundColor: c }}
                />
              ))}
              <input type="color" value={form.color} onChange={e => setForm(f => ({ ...f, color: e.target.value }))}
                className="w-8 h-6 rounded border border-white/10 bg-transparent cursor-pointer" />
            </div>
          </div>
          <div>
            <label className="text-xs text-slate-400 mb-2 block">Permissions</label>
            <PermissionMatrix permissions={form.permissions} onChange={perms => setForm(f => ({ ...f, permissions: perms }))} />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold rounded-lg px-4 py-2 transition">
              Create Role
            </button>
            <button type="button" onClick={() => setShowCreate(false)} className="bg-white/5 text-slate-400 text-sm rounded-lg px-4 py-2 hover:bg-white/10 transition">
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Roles List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2].map(i => <div key={i} className="h-20 bg-white/5 rounded-xl animate-pulse" />)}
        </div>
      ) : roles.length === 0 ? (
        <div className="bg-[#111] border border-white/5 rounded-xl p-10 text-center">
          <Shield className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <p className="text-slate-400 text-sm font-medium mb-1">No roles yet</p>
          <p className="text-slate-600 text-xs">Create your first named role to start assigning it to admins</p>
        </div>
      ) : (
        <div className="space-y-3">
          {roles.map(role => {
            const perms = parsePerms(role.permissions);
            const isExpanded = expanded.has(role.id);
            const isEditing = editing === role.id;
            return (
              <div key={role.id} className="bg-[#111] border border-white/5 rounded-xl overflow-hidden">
                <div className="flex items-center gap-3 p-4">
                  <div className="w-8 h-8 rounded-lg flex-shrink-0" style={{ backgroundColor: role.color + "33", border: `1px solid ${role.color}55` }}>
                    <Shield className="w-4 h-4 m-auto mt-2" style={{ color: role.color }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-white">{role.name}</span>
                      <span className="text-xs px-1.5 py-0.5 rounded-full border font-medium" style={{ color: role.color, borderColor: role.color + "44", backgroundColor: role.color + "15" }}>
                        {countPerms(perms)} permissions
                      </span>
                      {role.isBuiltin && (
                        <span className="text-xs px-1.5 py-0.5 rounded border bg-white/5 border-white/10 text-slate-500">built-in</span>
                      )}
                    </div>
                    {role.description && <p className="text-xs text-slate-500 mt-0.5 truncate">{role.description}</p>}
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {!role.isBuiltin && (
                      <>
                        <button onClick={() => startEdit(role)} className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition">
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => handleDelete(role.id, role.name)} className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 transition">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    <button onClick={() => toggleExpand(role.id)} className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 transition">
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="px-4 pb-4 border-t border-white/5 pt-4">
                    {isEditing ? (
                      <div className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label className="text-xs text-slate-400 mb-1 block">Name</label>
                            <input type="text" value={editForm.name} onChange={e => setEditForm((f: any) => ({ ...f, name: e.target.value }))}
                              className="w-full bg-white/5 border border-white/10 text-white rounded-lg px-3 py-2 text-sm outline-none focus:border-emerald-500/50" />
                          </div>
                          <div>
                            <label className="text-xs text-slate-400 mb-1 block">Description</label>
                            <input type="text" value={editForm.description} onChange={e => setEditForm((f: any) => ({ ...f, description: e.target.value }))}
                              className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-emerald-500/50" />
                          </div>
                        </div>
                        <div>
                          <label className="text-xs text-slate-400 mb-2 block">Badge Color</label>
                          <div className="flex items-center gap-2 flex-wrap">
                            {PRESET_COLORS.map(c => (
                              <button key={c} type="button" onClick={() => setEditForm((f: any) => ({ ...f, color: c }))}
                                className={`w-6 h-6 rounded-full transition-transform ${editForm.color === c ? "scale-125 ring-2 ring-white/40" : "hover:scale-110"}`}
                                style={{ backgroundColor: c }}
                              />
                            ))}
                            <input type="color" value={editForm.color} onChange={e => setEditForm((f: any) => ({ ...f, color: e.target.value }))}
                              className="w-8 h-6 rounded border border-white/10 bg-transparent cursor-pointer" />
                          </div>
                        </div>
                        <div>
                          <label className="text-xs text-slate-400 mb-2 block">Permissions</label>
                          <PermissionMatrix permissions={editForm.permissions || {}} onChange={perms => setEditForm((f: any) => ({ ...f, permissions: perms }))} />
                        </div>
                        <div className="flex gap-2">
                          <button onClick={() => handleUpdate(role.id)} className="bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold rounded-lg px-4 py-2 transition flex items-center gap-1.5">
                            <Check className="w-3.5 h-3.5" /> Save
                          </button>
                          <button onClick={() => { setEditing(null); }} className="bg-white/5 text-slate-400 text-sm rounded-lg px-4 py-2 hover:bg-white/10 transition flex items-center gap-1.5">
                            <X className="w-3.5 h-3.5" /> Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {RESOURCES.map(resource => {
                          const actions = perms[resource] || [];
                          return (
                            <div key={resource} className="flex items-center gap-3">
                              <span className="text-xs text-slate-500 w-20 capitalize">{resource}</span>
                              {actions.length === 0 ? (
                                <span className="text-xs text-slate-700">no access</span>
                              ) : (
                                <div className="flex gap-1.5 flex-wrap">
                                  {actions.map(a => (
                                    <span key={a} className="text-xs px-1.5 py-0.5 rounded border bg-emerald-500/10 border-emerald-500/20 text-emerald-400 capitalize">{a}</span>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
