import { useEffect, useState, useCallback } from "react";
import { apiJSON, apiFetch } from "@/lib/api";
import {
  Mail, Send, Inbox, FileText, Trash2, AlertOctagon, Star, Plus, X,
  RefreshCw, Users, Crown, AtSign, Edit3, ArrowLeft, Loader2, MailPlus,
  PenSquare, Sparkles, Megaphone, Trash, MailCheck, Settings2, Eye, EyeOff,
  HardDrive, KeyRound, Check, MailOpen, CircleOff, AlertTriangle
} from "lucide-react";

const API = "/admin/mail";

interface Mailbox {
  id: string; name: string; address: string; description?: string;
  isActive: boolean; createdAt: string;
  storageLimitMb: number; hasPassword: boolean;
  messageCount: number; unreadCount: number; storageUsedKb: number;
}

interface Message {
  id: string; mailboxId: string; folder: string;
  fromAddress: string; fromName?: string; toAddresses: string;
  subject: string; bodyText?: string; bodyHtml?: string;
  isRead: boolean; isStarred: boolean;
  recipientType?: string; recipientCount?: number; createdAt: string;
}

interface UserOption {
  id: string; displayName: string; username: string; email: string; isPremium: boolean;
}

interface EmailTemplate {
  id: string | null; type: string; label: string | null; vars: string | null;
  mailboxId: string | null; subject: string; bodyText: string;
  isEnabled: boolean; updatedAt: string | null;
}

type Folder = "inbox" | "sent" | "drafts" | "spam" | "trash";
type View = "list" | "compose" | "message" | "mailboxes" | "automated";

const FOLDERS: { id: Folder; label: string; icon: any }[] = [
  { id: "inbox", label: "Inbox", icon: Inbox },
  { id: "sent", label: "Sent", icon: Send },
  { id: "drafts", label: "Drafts", icon: FileText },
  { id: "spam", label: "Spam", icon: AlertOctagon },
  { id: "trash", label: "Trash", icon: Trash2 },
];

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60000) return "just now";
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  if (diff < 604800000) return `${Math.floor(diff / 86400000)}d ago`;
  return new Date(iso).toLocaleDateString();
}

function flash(msg: string, type: "ok" | "error" = "ok") {
  const el = document.createElement("div");
  el.className = `fixed bottom-6 right-6 z-[9999] px-4 py-2.5 rounded-xl text-sm font-medium shadow-xl ${
    type === "ok" ? "bg-emerald-600 text-white" : "bg-red-600 text-white"
  }`;
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function validateEmail(addr: string) {
  return /^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/.test(addr);
}

function StorageBar({ usedKb, limitMb }: { usedKb: number; limitMb: number }) {
  const limitKb = limitMb * 1024;
  const pct = Math.min(100, Math.round((usedKb / limitKb) * 100));
  const color = pct > 90 ? "bg-red-500" : pct > 70 ? "bg-yellow-500" : "bg-emerald-500";
  const fmt = (kb: number) => kb < 1024 ? `${kb} KB` : `${(kb / 1024).toFixed(1)} MB`;
  return (
    <div>
      <div className="flex justify-between text-[10px] text-slate-500 mb-1">
        <span>{fmt(usedKb)} used</span><span>{limitMb} MB limit</span>
      </div>
      <div className="h-1 bg-white/5 rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${color} transition-all`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function PasswordStrength({ password }: { password: string }) {
  if (!password) return null;
  let score = 0;
  if (password.length >= 8) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  const label = ["Weak", "Fair", "Good", "Strong"][score - 1] ?? "Weak";
  const color = ["bg-red-500", "bg-orange-500", "bg-yellow-500", "bg-emerald-500"][score - 1] ?? "bg-red-500";
  return (
    <div className="mt-1.5">
      <div className="flex gap-1 mb-1">
        {[0,1,2,3].map(i => (
          <div key={i} className={`h-1 flex-1 rounded-full ${i < score ? color : "bg-white/10"}`} />
        ))}
      </div>
      <p className="text-[10px] text-slate-500">{label}</p>
    </div>
  );
}

export default function EmailPage() {
  const [mailboxes, setMailboxes] = useState<Mailbox[]>([]);
  const [selectedMailboxId, setSelectedMailboxId] = useState<string | null>(null);
  const [folder, setFolder] = useState<Folder>("inbox");
  const [messages, setMessages] = useState<Message[]>([]);
  const [selectedMessage, setSelectedMessage] = useState<Message | null>(null);
  const [loadingMailboxes, setLoadingMailboxes] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [view, setView] = useState<View>("list");

  // Compose
  const [compSubject, setCompSubject] = useState("");
  const [compBody, setCompBody] = useState("");
  const [compRecipType, setCompRecipType] = useState<"all"|"premium"|"custom"|"specific">("all");
  const [compCustomEmails, setCompCustomEmails] = useState("");
  const [compSpecificUsers, setCompSpecificUsers] = useState<string[]>([]);
  const [userOptions, setUserOptions] = useState<UserOption[]>([]);
  const [sending, setSending] = useState(false);

  // Auto-detected domain
  const [detectedDomain, setDetectedDomain] = useState<string>("");

  // SMTP status
  const [smtpConfigured, setSmtpConfigured] = useState<boolean | null>(null);

  // Create mailbox modal
  const [showCreate, setShowCreate] = useState(false);
  const [cName, setCName] = useState("");
  const [cLocal, setCLocal] = useState("");
  const [cPassword, setCPassword] = useState("");
  const [cShowPass, setCShowPass] = useState(false);
  const [cStorageLimit, setCStorageLimit] = useState("500");
  const [cDesc, setCDesc] = useState("");
  const [cLocalError, setCLocalError] = useState("");
  const [creating, setCreating] = useState(false);

  // Edit mailbox modal
  const [editMailbox, setEditMailbox] = useState<Mailbox | null>(null);
  const [eName, setEName] = useState("");
  const [eLocal, setELocal] = useState("");
  const [eDesc, setEDesc] = useState("");
  const [eStorage, setEStorage] = useState("");
  const [eLocalError, setELocalError] = useState("");
  const [editing, setEditing] = useState(false);

  // Reset password modal
  const [resetMailbox, setResetMailbox] = useState<Mailbox | null>(null);
  const [rPassword, setRPassword] = useState("");
  const [rShowPass, setRShowPass] = useState(false);
  const [resetting, setResetting] = useState(false);

  // Delete confirm
  const [deleteMailboxId, setDeleteMailboxId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Automated email templates
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState<string | null>(null);
  const [deletingTemplate, setDeletingTemplate] = useState<string | null>(null);

  // New template modal
  const [showNewTemplate, setShowNewTemplate] = useState(false);
  const [newTmplLabel, setNewTmplLabel] = useState("");
  const [newTmplType, setNewTmplType] = useState("");
  const [newTmplVarsInput, setNewTmplVarsInput] = useState("");
  const [newTmplSaving, setNewTmplSaving] = useState(false);

  const selectedMailbox = mailboxes.find(m => m.id === selectedMailboxId) ?? null;

  const loadMailboxes = useCallback(async () => {
    setLoadingMailboxes(true);
    try {
      const data: Mailbox[] = await apiJSON(`${API}/mailboxes`);
      setMailboxes(data);
      if (data.length && !selectedMailboxId) setSelectedMailboxId(data[0].id);
    } catch (e: any) { flash(e.message, "error"); }
    finally { setLoadingMailboxes(false); }
  }, [selectedMailboxId]);

  const loadMessages = useCallback(async () => {
    if (!selectedMailboxId) return;
    setLoadingMessages(true);
    try {
      const data = await apiJSON(`${API}/messages?mailboxId=${selectedMailboxId}&folder=${folder}`);
      setMessages(data);
      setSelectedMessage(null);
    } catch (e: any) { flash(e.message, "error"); }
    finally { setLoadingMessages(false); }
  }, [selectedMailboxId, folder]);

  useEffect(() => {
    loadMailboxes();
    apiJSON(`${API}/domain`).then((d: { domain: string }) => setDetectedDomain(d.domain)).catch(() => {});
    apiJSON(`${API}/smtp/status`)
      .then((d: { configured: boolean }) => setSmtpConfigured(d.configured))
      .catch(() => setSmtpConfigured(false));
  }, []);
  useEffect(() => { if (view !== "mailboxes") loadMessages(); }, [selectedMailboxId, folder]);

  const openMessage = async (msg: Message) => {
    setView("message");
    if (!msg.isRead) {
      try {
        const full = await apiJSON(`${API}/messages/${msg.id}`);
        setSelectedMessage(full);
        setMessages(prev => prev.map(m => m.id === msg.id ? { ...m, isRead: true } : m));
        setMailboxes(prev => prev.map(mb => mb.id === selectedMailboxId
          ? { ...mb, unreadCount: Math.max(0, mb.unreadCount - 1) } : mb));
      } catch { setSelectedMessage(msg); }
    } else { setSelectedMessage(msg); }
  };

  const toggleStar = async (msg: Message, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await apiJSON(`${API}/messages/${msg.id}`, { method: "PATCH", body: JSON.stringify({ isStarred: !msg.isStarred }) });
      setMessages(prev => prev.map(m => m.id === msg.id ? { ...m, isStarred: !m.isStarred } : m));
      if (selectedMessage?.id === msg.id) setSelectedMessage(p => p ? { ...p, isStarred: !p.isStarred } : p);
    } catch (e: any) { flash(e.message, "error"); }
  };

  const moveToFolder = async (msgId: string, f: string) => {
    try {
      await apiJSON(`${API}/messages/${msgId}`, { method: "PATCH", body: JSON.stringify({ folder: f }) });
      setMessages(prev => prev.filter(m => m.id !== msgId));
      if (selectedMessage?.id === msgId) { setSelectedMessage(null); setView("list"); }
      flash(`Moved to ${f}`);
    } catch (e: any) { flash(e.message, "error"); }
  };

  const deleteMessage = async (msgId: string) => {
    const msg = messages.find(m => m.id === msgId);
    try {
      await apiFetch(`${API}/messages/${msgId}`, { method: "DELETE" });
      setMessages(prev => prev.filter(m => m.id !== msgId));
      if (selectedMessage?.id === msgId) { setSelectedMessage(null); setView("list"); }
      flash(msg?.folder === "trash" ? "Deleted permanently" : "Moved to trash");
    } catch (e: any) { flash(e.message, "error"); }
  };

  const handleSend = async () => {
    if (!selectedMailboxId || !compSubject.trim() || !compBody.trim()) {
      flash("Mailbox, subject and body are required", "error"); return;
    }
    setSending(true);
    try {
      const res = await apiFetch(`${API}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mailboxId: selectedMailboxId, subject: compSubject, bodyText: compBody, recipientType: compRecipType, customEmails: compCustomEmails, specificUserIds: compSpecificUsers }),
      });
      const data = await res.json();

      if (data.smtpMissing) {
        // Email saved as draft — guide user to configure SMTP
        setSmtpConfigured(false);
        setView("list"); setFolder("drafts"); loadMessages();
        flash("SMTP is not configured — email saved as Draft. Go to Config → Email (SMTP) to set up your mail server.", "error");
        return;
      }

      if (!res.ok) {
        flash(data.error || `HTTP ${res.status}`, "error");
        return;
      }

      flash(`Sent to ${data.recipientCount} recipient${data.recipientCount !== 1 ? "s" : ""}`);
      setSmtpConfigured(true);
      setCompSubject(""); setCompBody(""); setCompCustomEmails(""); setCompSpecificUsers([]);
      setView("list"); setFolder("sent"); loadMessages();
    } catch (e: any) { flash(e.message, "error"); }
    finally { setSending(false); }
  };

  const handleCreateMailbox = async () => {
    setCLocalError("");
    if (!cName.trim() || !cLocal.trim()) { flash("Name and username are required", "error"); return; }
    if (!/^[a-zA-Z0-9._%+\-]+$/.test(cLocal)) { setCLocalError("Only letters, numbers, dots, underscores, hyphens and + allowed"); return; }
    if (cPassword && cPassword.length < 6) { flash("Password must be at least 6 characters", "error"); return; }
    const address = `${cLocal.toLowerCase().trim()}@${detectedDomain}`;
    setCreating(true);
    try {
      const mb: Mailbox = await apiJSON(`${API}/mailboxes`, {
        method: "POST",
        body: JSON.stringify({ name: cName, address, description: cDesc, password: cPassword || undefined, storageLimitMb: Number(cStorageLimit) || 500 }),
      });
      setMailboxes(prev => [...prev, mb]);
      setSelectedMailboxId(mb.id);
      setCName(""); setCLocal(""); setCPassword(""); setCDesc(""); setCStorageLimit("500");
      setShowCreate(false);
      flash(`Mailbox "${mb.address}" created`);
    } catch (e: any) {
      if (e.message.includes("already exists")) setCLocalError("This username is already taken on this domain");
      else flash(e.message, "error");
    } finally { setCreating(false); }
  };

  const openEdit = (mb: Mailbox) => {
    const local = mb.address.split("@")[0] ?? mb.address;
    setEditMailbox(mb); setEName(mb.name); setELocal(local); setEDesc(mb.description || ""); setEStorage(String(mb.storageLimitMb)); setELocalError("");
  };

  const handleEditMailbox = async () => {
    if (!editMailbox) return;
    setELocalError("");
    if (!/^[a-zA-Z0-9._%+\-]+$/.test(eLocal)) { setELocalError("Only letters, numbers, dots, underscores, hyphens and + allowed"); return; }
    const address = `${eLocal.toLowerCase().trim()}@${detectedDomain}`;
    setEditing(true);
    try {
      const mb: Mailbox = await apiJSON(`${API}/mailboxes/${editMailbox.id}`, {
        method: "PATCH",
        body: JSON.stringify({ name: eName, address, description: eDesc, storageLimitMb: Number(eStorage) }),
      });
      setMailboxes(prev => prev.map(m => m.id === mb.id ? mb : m));
      setEditMailbox(null);
      flash("Mailbox updated");
    } catch (e: any) {
      if (e.message.includes("already exists")) setELocalError("This username is already taken on this domain");
      else flash(e.message, "error");
    } finally { setEditing(false); }
  };

  const handleResetPassword = async () => {
    if (!resetMailbox) return;
    if (rPassword.length < 6) { flash("Password must be at least 6 characters", "error"); return; }
    setResetting(true);
    try {
      await apiJSON(`${API}/mailboxes/${resetMailbox.id}`, { method: "PATCH", body: JSON.stringify({ password: rPassword }) });
      setMailboxes(prev => prev.map(m => m.id === resetMailbox.id ? { ...m, hasPassword: true } : m));
      setResetMailbox(null); setRPassword("");
      flash("Password updated");
    } catch (e: any) { flash(e.message, "error"); }
    finally { setResetting(false); }
  };

  const handleDeleteMailbox = async () => {
    if (!deleteMailboxId) return;
    setDeleting(true);
    try {
      await apiFetch(`${API}/mailboxes/${deleteMailboxId}`, { method: "DELETE" });
      setMailboxes(prev => prev.filter(m => m.id !== deleteMailboxId));
      if (selectedMailboxId === deleteMailboxId) setSelectedMailboxId(mailboxes.filter(m => m.id !== deleteMailboxId)[0]?.id ?? null);
      setDeleteMailboxId(null);
      flash("Mailbox deleted");
    } catch (e: any) { flash(e.message, "error"); }
    finally { setDeleting(false); }
  };

  const loadTemplates = useCallback(async () => {
    setLoadingTemplates(true);
    try { setTemplates(await apiJSON(`${API}/templates`)); }
    catch (e: any) { flash(e.message, "error"); }
    finally { setLoadingTemplates(false); }
  }, []);

  const saveTemplate = async (tmpl: EmailTemplate) => {
    setSavingTemplate(tmpl.type);
    try {
      const varsArr = tmpl.vars ? (typeof tmpl.vars === "string" ? JSON.parse(tmpl.vars) : tmpl.vars) : null;
      const updated: EmailTemplate = await apiJSON(`${API}/templates/${tmpl.type}`, {
        method: "PUT",
        body: JSON.stringify({ mailboxId: tmpl.mailboxId, subject: tmpl.subject, bodyText: tmpl.bodyText, isEnabled: tmpl.isEnabled, label: tmpl.label, vars: varsArr }),
      });
      setTemplates(prev => prev.map(t => t.type === updated.type ? updated : t));
      flash("Template saved");
    } catch (e: any) { flash(e.message, "error"); }
    finally { setSavingTemplate(null); }
  };

  const createTemplate = async () => {
    if (!newTmplLabel.trim() || !newTmplType.trim()) return;
    setNewTmplSaving(true);
    try {
      const vars = newTmplVarsInput.trim()
        ? newTmplVarsInput.split(",").map(v => `{{${v.trim().replace(/[{}]/g, "")}}}`).filter(Boolean)
        : [];
      const created: EmailTemplate = await apiJSON(`${API}/templates`, {
        method: "POST",
        body: JSON.stringify({ type: newTmplType.trim(), label: newTmplLabel.trim(), vars, subject: "", bodyText: "", isEnabled: false }),
      });
      setTemplates(prev => [...prev, created]);
      setShowNewTemplate(false);
      setNewTmplLabel(""); setNewTmplType(""); setNewTmplVarsInput("");
      flash("Template created");
    } catch (e: any) { flash(e.message, "error"); }
    finally { setNewTmplSaving(false); }
  };

  const deleteTemplate = async (type: string) => {
    setDeletingTemplate(type);
    try {
      await apiFetch(`${API}/templates/${type}`, { method: "DELETE" });
      setTemplates(prev => prev.filter(t => t.type !== type));
      flash("Template deleted");
    } catch (e: any) { flash(e.message, "error"); }
    finally { setDeletingTemplate(null); }
  };

  const openCompose = async () => {
    setView("compose");
    if (!userOptions.length) { try { setUserOptions(await apiJSON(`${API}/users`)); } catch {} }
  };

  const toList: string[] = selectedMessage ? JSON.parse(selectedMessage.toAddresses || "[]") : [];

  return (
    <div className="flex flex-col h-[calc(100vh-80px)] -m-4 md:-m-6 overflow-hidden">

      {/* ── SMTP warning banner ── */}
      {smtpConfigured === false && (
        <div className="flex-shrink-0 flex items-center gap-3 px-5 py-2.5 bg-amber-950/60 border-b border-amber-500/25 text-amber-300 text-xs">
          <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 text-amber-400" />
          <span className="flex-1">
            <strong className="text-amber-200">SMTP is not configured.</strong>{" "}
            Emails cannot be delivered until you add your mail server credentials.
            Sent emails are saved as Drafts instead.
          </span>
          <a
            href="/admin/config"
            className="flex-shrink-0 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/30 text-amber-200 font-medium transition"
          >
            Configure SMTP →
          </a>
        </div>
      )}

      <div className="flex flex-1 overflow-hidden">

      {/* ── Sidebar ── */}
      <div className="w-52 flex-shrink-0 bg-[#111] border-r border-white/5 flex flex-col">
        <div className="p-3 border-b border-white/5 space-y-1.5">
          <button onClick={openCompose} className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-sm font-semibold transition">
            <PenSquare className="w-4 h-4" /> Compose
          </button>
          <button
            onClick={() => setView("mailboxes")}
            className={`w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-medium transition border ${
              view === "mailboxes" ? "bg-white/8 border-white/10 text-white" : "bg-white/3 border-white/5 text-slate-500 hover:text-white hover:bg-white/5"
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" /> Manage Mailboxes
          </button>
          <button
            onClick={() => { setView("automated"); if (!templates.length) loadTemplates(); }}
            className={`w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-medium transition border ${
              view === "automated" ? "bg-white/8 border-white/10 text-white" : "bg-white/3 border-white/5 text-slate-500 hover:text-white hover:bg-white/5"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" /> Automated Emails
          </button>
        </div>

        <div className="px-2 py-2 space-y-0.5">
          {FOLDERS.map(f => {
            const unread = f.id === "inbox" && selectedMailbox ? selectedMailbox.unreadCount : 0;
            return (
              <button key={f.id} onClick={() => { setFolder(f.id); setView("list"); setSelectedMessage(null); }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition ${
                  folder === f.id && view !== "mailboxes" ? "bg-white/8 text-white font-medium" : "text-slate-400 hover:text-white hover:bg-white/5"
                }`}>
                <f.icon className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="flex-1 text-left">{f.label}</span>
                {unread > 0 && <span className="text-[10px] bg-pink-600 text-white rounded-full px-1.5 py-0.5 font-bold">{unread}</span>}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto px-2 py-2 border-t border-white/5">
          <div className="flex items-center justify-between px-3 mb-1.5">
            <p className="text-[10px] uppercase tracking-widest text-slate-600 font-semibold">Mailboxes</p>
            <button onClick={() => setShowCreate(true)} className="text-slate-500 hover:text-pink-400 transition"><Plus className="w-3.5 h-3.5" /></button>
          </div>
          {loadingMailboxes ? (
            <div className="flex justify-center py-4"><Loader2 className="w-4 h-4 animate-spin text-slate-500" /></div>
          ) : mailboxes.length === 0 ? (
            <button onClick={() => setShowCreate(true)} className="w-full flex flex-col items-center gap-1 py-4 text-slate-600 hover:text-slate-400 transition text-xs">
              <MailPlus className="w-4 h-4" /> Add mailbox
            </button>
          ) : (
            <div className="space-y-0.5">
              {mailboxes.map(mb => (
                <button key={mb.id} onClick={() => { setSelectedMailboxId(mb.id); setView("list"); }}
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs transition min-w-0 ${
                    selectedMailboxId === mb.id && view !== "mailboxes" ? "bg-emerald-600/15 text-emerald-400 border border-emerald-600/25" : "text-slate-400 hover:text-white hover:bg-white/5"
                  }`}>
                  <Mail className="w-3 h-3 flex-shrink-0" />
                  <span className="truncate flex-1">{mb.address}</span>
                  {mb.unreadCount > 0 && <span className="text-[10px] bg-pink-600/80 text-white rounded-full px-1.5 leading-4">{mb.unreadCount}</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Message list ── */}
      {view !== "mailboxes" && (
        <div className="w-72 flex-shrink-0 border-r border-white/5 flex flex-col bg-[#0e0e0e]">
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/5">
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-white capitalize">{folder}</p>
              {loadingMessages && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-500" />}
            </div>
            <button onClick={loadMessages} className="text-slate-500 hover:text-white transition"><RefreshCw className="w-3.5 h-3.5" /></button>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-white/5">
            {!selectedMailboxId ? (
              <div className="flex flex-col items-center justify-center h-full gap-2 text-slate-600">
                <Mail className="w-8 h-8" /><p className="text-xs">Select a mailbox</p>
              </div>
            ) : messages.length === 0 && !loadingMessages ? (
              <div className="flex flex-col items-center justify-center h-full gap-2 text-slate-600">
                <MailCheck className="w-8 h-8" /><p className="text-xs">No messages in {folder}</p>
              </div>
            ) : messages.map(msg => (
              <button key={msg.id} onClick={() => openMessage(msg)}
                className={`w-full text-left px-4 py-3 hover:bg-white/4 transition group ${selectedMessage?.id === msg.id ? "bg-white/5" : ""}`}>
                <div className="flex items-start gap-2">
                  <div className={`w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0 ${msg.isRead ? "bg-transparent" : "bg-pink-500"}`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <p className={`text-xs truncate ${msg.isRead ? "text-slate-400" : "text-white font-semibold"}`}>
                        {folder === "sent" ? (() => { const a: string[] = JSON.parse(msg.toAddresses || "[]"); return a.length === 0 ? "—" : a.length === 1 ? a[0] : `${a[0]} +${a.length - 1}`; })() : (msg.fromName || msg.fromAddress)}
                      </p>
                      <span className="text-[10px] text-slate-600 flex-shrink-0">{timeAgo(msg.createdAt)}</span>
                    </div>
                    <p className={`text-xs truncate mb-0.5 ${msg.isRead ? "text-slate-500" : "text-slate-300"}`}>{msg.subject}</p>
                    <p className="text-[11px] text-slate-600 truncate">{msg.bodyText?.slice(0, 60) ?? ""}</p>
                  </div>
                  <button onClick={e => toggleStar(msg, e)} className="flex-shrink-0 mt-0.5">
                    <Star className={`w-3.5 h-3.5 ${msg.isStarred ? "fill-yellow-400 text-yellow-400" : "text-slate-700 hover:text-yellow-400"} transition`} />
                  </button>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Right panel ── */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#0D0D0D] overflow-hidden">

        {/* === MAILBOX MANAGEMENT === */}
        {view === "mailboxes" && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/5 flex-shrink-0">
              <div className="flex items-center gap-2">
                <Settings2 className="w-4 h-4 text-pink-400" />
                <h2 className="text-sm font-semibold text-white">Mailbox Manager</h2>
                <span className="text-xs text-slate-500 bg-white/5 px-2 py-0.5 rounded-full">{mailboxes.length}</span>
              </div>
              <button onClick={() => setShowCreate(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-pink-600 hover:bg-pink-500 text-white text-xs font-medium transition">
                <Plus className="w-3.5 h-3.5" /> New Mailbox
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {loadingMailboxes ? (
                <div className="flex justify-center pt-16"><Loader2 className="w-6 h-6 animate-spin text-slate-500" /></div>
              ) : mailboxes.length === 0 ? (
                <div className="flex flex-col items-center justify-center pt-20 gap-3 text-slate-600">
                  <MailPlus className="w-10 h-10" />
                  <p className="text-sm">No mailboxes yet</p>
                  <button onClick={() => setShowCreate(true)} className="text-xs text-pink-500 hover:text-pink-400 transition">Create your first mailbox →</button>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
                  {mailboxes.map(mb => (
                    <div key={mb.id} className="bg-[#111] border border-white/5 rounded-xl p-4 flex flex-col gap-3">
                      {/* Header */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 mb-0.5">
                            <div className={`w-2 h-2 rounded-full flex-shrink-0 ${mb.isActive ? "bg-emerald-500" : "bg-slate-600"}`} />
                            <p className="text-sm font-semibold text-white truncate">{mb.name}</p>
                          </div>
                          <p className="text-xs text-slate-500 font-mono truncate">{mb.address}</p>
                          {mb.description && <p className="text-[11px] text-slate-600 mt-0.5 truncate">{mb.description}</p>}
                        </div>
                        <div className="flex items-center gap-1 flex-shrink-0">
                          {mb.hasPassword && <span title="Password protected"><KeyRound className="w-3 h-3 text-slate-600" /></span>}
                        </div>
                      </div>

                      {/* Stats row */}
                      <div className="flex gap-3 text-xs">
                        <div className="flex-1 bg-white/3 rounded-lg px-2.5 py-1.5 text-center">
                          <p className="text-white font-semibold">{mb.messageCount}</p>
                          <p className="text-slate-600">messages</p>
                        </div>
                        <div className="flex-1 bg-white/3 rounded-lg px-2.5 py-1.5 text-center">
                          <p className="text-pink-400 font-semibold">{mb.unreadCount}</p>
                          <p className="text-slate-600">unread</p>
                        </div>
                        <div className="flex-1 bg-white/3 rounded-lg px-2.5 py-1.5 text-center">
                          <p className="text-white font-semibold">{mb.storageLimitMb} MB</p>
                          <p className="text-slate-600">limit</p>
                        </div>
                      </div>

                      {/* Storage bar */}
                      <StorageBar usedKb={mb.storageUsedKb} limitMb={mb.storageLimitMb} />

                      {/* Created date */}
                      <p className="text-[10px] text-slate-700">Created {timeAgo(mb.createdAt)}</p>

                      {/* Actions */}
                      <div className="flex items-center gap-1.5 pt-1 border-t border-white/5">
                        <button
                          onClick={() => { setSelectedMailboxId(mb.id); setView("list"); setFolder("inbox"); }}
                          className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg bg-white/5 text-slate-400 hover:text-white hover:bg-white/10 text-xs transition"
                        >
                          <Inbox className="w-3 h-3" /> Open
                        </button>
                        <button
                          onClick={() => openEdit(mb)}
                          className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg bg-white/5 text-slate-400 hover:text-white hover:bg-white/10 text-xs transition"
                        >
                          <Edit3 className="w-3 h-3" /> Edit
                        </button>
                        <button
                          onClick={() => { setResetMailbox(mb); setRPassword(""); setRShowPass(false); }}
                          className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg bg-white/5 text-slate-400 hover:text-blue-400 hover:bg-blue-900/20 text-xs transition"
                        >
                          <KeyRound className="w-3 h-3" /> Password
                        </button>
                        <button
                          onClick={() => setDeleteMailboxId(mb.id)}
                          className="py-1.5 px-2 rounded-lg bg-white/5 text-slate-600 hover:text-red-400 hover:bg-red-900/20 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* === AUTOMATED EMAILS === */}
        {view === "automated" && (() => {
          const SYSTEM_CARDS: Record<string, { title: string; desc: string; vars: string[]; icon: any }> = {
            welcome: { title: "Welcome Email", desc: "Sent to new users immediately after they sign up.", vars: ["{{displayName}}", "{{email}}"], icon: MailPlus },
            password_reset: { title: "Password Reset Email", desc: "Sent when a user requests a password reset link.", vars: ["{{displayName}}", "{{email}}", "{{resetLink}}", "{{resetToken}}"], icon: KeyRound },
          };
          const isSystem = (type: string) => type in SYSTEM_CARDS;

          const TemplateCard = ({ tmpl }: { tmpl: EmailTemplate }) => {
            const sys = SYSTEM_CARDS[tmpl.type];
            const title = sys?.title ?? (tmpl.label || tmpl.type);
            const desc = sys?.desc ?? null;
            const Icon = sys?.icon ?? Sparkles;
            const vars: string[] = sys?.vars ?? (tmpl.vars ? JSON.parse(tmpl.vars) : []);
            const isSaving = savingTemplate === tmpl.type;
            const isDeleting = deletingTemplate === tmpl.type;

            const updateField = (field: keyof EmailTemplate, value: any) =>
              setTemplates(prev => prev.map(t => t.type === tmpl.type ? { ...t, [field]: value } : t));

            return (
              <div className="bg-[#111] border border-white/5 rounded-xl overflow-hidden">
                <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`w-7 h-7 rounded-lg flex-shrink-0 flex items-center justify-center ${sys ? "bg-pink-900/30" : "bg-indigo-900/30"}`}>
                      <Icon className={`w-3.5 h-3.5 ${sys ? "text-pink-400" : "text-indigo-400"}`} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-white truncate">{title}</p>
                        {!sys && (
                          <span className="text-[9px] font-mono bg-white/5 border border-white/8 text-slate-500 px-1.5 py-0.5 rounded flex-shrink-0">{tmpl.type}</span>
                        )}
                      </div>
                      {desc && <p className="text-[11px] text-slate-500">{desc}</p>}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0 ml-3">
                    {!sys && (
                      <button
                        onClick={() => deleteTemplate(tmpl.type)}
                        disabled={isDeleting}
                        className="p-1.5 rounded-lg hover:bg-red-900/30 text-slate-600 hover:text-red-400 transition"
                        title="Delete template"
                      >
                        {isDeleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash className="w-3.5 h-3.5" />}
                      </button>
                    )}
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <span className="text-xs text-slate-500">{tmpl.isEnabled ? "Enabled" : "Disabled"}</span>
                      <div
                        onClick={() => updateField("isEnabled", !tmpl.isEnabled)}
                        className={`relative w-9 h-5 rounded-full transition cursor-pointer ${tmpl.isEnabled ? "bg-emerald-500" : "bg-white/15"}`}
                      >
                        <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${tmpl.isEnabled ? "translate-x-4" : ""}`} />
                      </div>
                    </label>
                  </div>
                </div>
                <div className="p-5 space-y-4">
                  <div>
                    <label className="text-xs text-slate-400 mb-1.5 block flex items-center gap-1.5">
                      <Mail className="w-3 h-3" /> Send From Mailbox
                    </label>
                    {mailboxes.length === 0 ? (
                      <p className="text-xs text-slate-600 py-2">No mailboxes available — <button onClick={() => setShowCreate(true)} className="text-pink-500 hover:text-pink-400">create one first</button></p>
                    ) : (
                      <select
                        value={tmpl.mailboxId ?? ""}
                        onChange={e => updateField("mailboxId", e.target.value || null)}
                        className="w-full bg-white/5 border border-white/10 text-white rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50"
                      >
                        <option value="">— Select a mailbox —</option>
                        {mailboxes.map(mb => <option key={mb.id} value={mb.id}>{mb.name} &lt;{mb.address}&gt;</option>)}
                      </select>
                    )}
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 mb-1.5 block">Subject</label>
                    <input
                      type="text"
                      value={tmpl.subject}
                      onChange={e => updateField("subject", e.target.value)}
                      placeholder="Email subject…"
                      className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 mb-1.5 block">Body</label>
                    <textarea
                      value={tmpl.bodyText}
                      onChange={e => updateField("bodyText", e.target.value)}
                      rows={8}
                      className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50 resize-none font-mono leading-relaxed"
                    />
                    {vars.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {vars.map(v => (
                          <span key={v} className="text-[10px] font-mono bg-white/5 border border-white/8 text-slate-400 px-1.5 py-0.5 rounded">{v}</span>
                        ))}
                      </div>
                    )}
                    <p className="text-[10px] text-slate-600 mt-1">Use the tags above as placeholders — they are replaced automatically when the email is sent.</p>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    {tmpl.updatedAt && <p className="text-[10px] text-slate-700">Last saved {timeAgo(tmpl.updatedAt)}</p>}
                    <div className="ml-auto">
                      <button
                        onClick={() => saveTemplate(tmpl)}
                        disabled={isSaving || !tmpl.subject.trim()}
                        className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-pink-600 hover:bg-pink-500 text-white text-xs font-medium transition disabled:opacity-50"
                      >
                        {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        {isSaving ? "Saving…" : "Save Template"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          };

          return (
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="flex items-center gap-2 px-6 py-4 border-b border-white/5 flex-shrink-0">
                <Sparkles className="w-4 h-4 text-pink-400" />
                <h2 className="text-sm font-semibold text-white">Automated Emails</h2>
                <span className="text-xs text-slate-500 bg-white/5 px-2 py-0.5 rounded-full ml-1">system-triggered</span>
                <div className="ml-auto">
                  <button
                    onClick={() => setShowNewTemplate(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/8 border border-white/8 text-slate-300 text-xs font-medium transition"
                  >
                    <Plus className="w-3.5 h-3.5" /> New Template
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                <p className="text-xs text-slate-500">Configure automated emails sent by the system. Each template can be sent from any mailbox with fully customizable subject and body.</p>
                {loadingTemplates ? (
                  <div className="flex justify-center pt-12"><Loader2 className="w-5 h-5 animate-spin text-slate-500" /></div>
                ) : (
                  <>
                    <div className="space-y-6">
                      {templates.filter(t => isSystem(t.type)).map(tmpl => <TemplateCard key={tmpl.type} tmpl={tmpl} />)}
                    </div>
                    {templates.filter(t => !isSystem(t.type)).length > 0 && (
                      <>
                        <div className="flex items-center gap-3">
                          <div className="flex-1 h-px bg-white/5" />
                          <span className="text-[10px] text-slate-600 uppercase tracking-wider">Custom Templates</span>
                          <div className="flex-1 h-px bg-white/5" />
                        </div>
                        <div className="space-y-6">
                          {templates.filter(t => !isSystem(t.type)).map(tmpl => <TemplateCard key={tmpl.type} tmpl={tmpl} />)}
                        </div>
                      </>
                    )}
                    {templates.length === 0 && !loadingTemplates && (
                      <div className="text-center pt-12">
                        <Sparkles className="w-8 h-8 text-slate-700 mx-auto mb-3" />
                        <p className="text-sm text-slate-600">No templates yet</p>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })()}

        {/* === NEW TEMPLATE MODAL === */}
        {showNewTemplate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setShowNewTemplate(false)}>
            <div className="bg-[#111] border border-white/10 rounded-2xl w-full max-w-md mx-4 shadow-2xl" onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-400" />
                  <p className="text-sm font-semibold text-white">New Automated Email Template</p>
                </div>
                <button onClick={() => setShowNewTemplate(false)} className="text-slate-500 hover:text-white transition"><X className="w-4 h-4" /></button>
              </div>
              <div className="p-5 space-y-4">
                <div>
                  <label className="text-xs text-slate-400 mb-1.5 block">Template Name <span className="text-red-400">*</span></label>
                  <input
                    type="text"
                    value={newTmplLabel}
                    onChange={e => {
                      setNewTmplLabel(e.target.value);
                      if (!newTmplType || newTmplType === newTmplLabel.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, ""))
                        setNewTmplType(e.target.value.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, ""));
                    }}
                    placeholder="Order Confirmation"
                    className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-indigo-500/50"
                    autoFocus
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 mb-1.5 block">Trigger ID <span className="text-red-400">*</span></label>
                  <input
                    type="text"
                    value={newTmplType}
                    onChange={e => setNewTmplType(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
                    placeholder="order_confirmation"
                    className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm font-mono outline-none focus:border-indigo-500/50"
                  />
                  <p className="text-[10px] text-slate-600 mt-1">Used in code to trigger this email: <code className="text-slate-500">sendAutomatedEmail("{newTmplType || "id"}", …)</code></p>
                </div>
                <div>
                  <label className="text-xs text-slate-400 mb-1.5 block">Placeholder Variables <span className="text-slate-600">(optional, comma-separated)</span></label>
                  <input
                    type="text"
                    value={newTmplVarsInput}
                    onChange={e => setNewTmplVarsInput(e.target.value)}
                    placeholder="orderId, total, customerName"
                    className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm font-mono outline-none focus:border-indigo-500/50"
                  />
                  {newTmplVarsInput.trim() && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {newTmplVarsInput.split(",").map(v => v.trim()).filter(Boolean).map(v => (
                        <span key={v} className="text-[10px] font-mono bg-white/5 border border-white/8 text-slate-400 px-1.5 py-0.5 rounded">{"{{" + v + "}}"}</span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex justify-end gap-2 px-5 pb-5">
                <button onClick={() => setShowNewTemplate(false)} className="px-4 py-2 rounded-lg bg-white/5 text-slate-400 text-sm hover:text-white transition">Cancel</button>
                <button
                  onClick={createTemplate}
                  disabled={newTmplSaving || !newTmplLabel.trim() || !newTmplType.trim()}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition disabled:opacity-50"
                >
                  {newTmplSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  {newTmplSaving ? "Creating…" : "Create Template"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* === COMPOSE === */}
        {view === "compose" && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/5 flex-shrink-0">
              <div className="flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-pink-400" />
                <h2 className="text-sm font-semibold text-white">New Announcement / Promo</h2>
              </div>
              <button onClick={() => setView("list")} className="text-slate-500 hover:text-white transition"><X className="w-4 h-4" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {smtpConfigured === false && (
                <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-amber-950/50 border border-amber-500/25 text-xs text-amber-300">
                  <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 text-amber-400" />
                  <div className="flex-1">
                    <p className="font-semibold text-amber-200 mb-0.5">SMTP not configured — email will not be delivered</p>
                    <p className="text-amber-400/80">Your message will be saved as a Draft instead of sent.{" "}
                      <a href="/admin/config" className="underline hover:text-amber-200 transition">Configure SMTP in Config settings</a> to enable real email delivery.
                    </p>
                  </div>
                </div>
              )}
              <div>
                <label className="text-xs text-slate-400 mb-1.5 block flex items-center gap-1.5"><Mail className="w-3 h-3" /> From Mailbox</label>
                <select value={selectedMailboxId ?? ""} onChange={e => setSelectedMailboxId(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 text-white rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50">
                  {mailboxes.map(mb => <option key={mb.id} value={mb.id}>{mb.name} &lt;{mb.address}&gt;</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-2 block flex items-center gap-1.5"><Users className="w-3 h-3" /> Recipients</label>
                <div className="flex flex-wrap gap-2 mb-3">
                  {([{ v: "all", icon: Users, label: "All Users" }, { v: "premium", icon: Crown, label: "Premium Only" }, { v: "specific", icon: AtSign, label: "Specific Users" }, { v: "custom", icon: Edit3, label: "Custom Emails" }] as const).map(({ v, icon: Icon, label }) => (
                    <button key={v} onClick={() => setCompRecipType(v)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition ${compRecipType === v ? "bg-pink-600 border-pink-500 text-white" : "bg-white/5 border-white/10 text-slate-400 hover:text-white"}`}>
                      <Icon className="w-3 h-3" />{label}
                    </button>
                  ))}
                </div>
                {compRecipType === "custom" && (
                  <textarea value={compCustomEmails} onChange={e => setCompCustomEmails(e.target.value)}
                    placeholder="Enter emails separated by commas, semicolons, or newlines…" rows={3}
                    className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50 resize-none font-mono" />
                )}
                {compRecipType === "specific" && (
                  <div className="max-h-48 overflow-y-auto bg-white/3 border border-white/8 rounded-lg divide-y divide-white/5">
                    {userOptions.length === 0 ? <div className="px-3 py-3 text-xs text-slate-600 text-center">Loading users…</div>
                      : userOptions.map(u => (
                        <label key={u.id} className="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-white/5 transition">
                          <input type="checkbox" checked={compSpecificUsers.includes(u.id)}
                            onChange={e => setCompSpecificUsers(prev => e.target.checked ? [...prev, u.id] : prev.filter(id => id !== u.id))}
                            className="accent-pink-500" />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs text-white truncate">{u.displayName || u.username}</p>
                            <p className="text-[10px] text-slate-500 truncate">{u.email}</p>
                          </div>
                          {u.isPremium && <Crown className="w-3 h-3 text-yellow-400 flex-shrink-0" />}
                        </label>
                      ))}
                  </div>
                )}
                {(compRecipType === "all" || compRecipType === "premium") && (
                  <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-pink-400" />
                    {compRecipType === "all" ? "All registered users" : "Users with Premium subscription"}
                  </p>
                )}
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1.5 block">Subject</label>
                <input type="text" value={compSubject} onChange={e => setCompSubject(e.target.value)} placeholder="Email subject…"
                  className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50" />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1.5 block">Message</label>
                <textarea value={compBody} onChange={e => setCompBody(e.target.value)} placeholder="Write your announcement or promotional message here…"
                  rows={10} className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50 resize-none leading-relaxed" />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-white/5 flex items-center justify-between flex-shrink-0">
              <p className="text-xs text-slate-500">
                {compRecipType === "custom" ? `${compCustomEmails.split(/[\n,;]+/).filter(Boolean).length} email(s)` : compRecipType === "specific" ? `${compSpecificUsers.length} user(s) selected` : compRecipType === "premium" ? "Premium subscribers" : "All users"}
              </p>
              <div className="flex items-center gap-2">
                <button onClick={() => setView("list")} className="px-4 py-2 rounded-lg bg-white/5 text-slate-400 hover:text-white text-sm transition">Cancel</button>
                <button onClick={handleSend} disabled={sending || !compSubject.trim() || !compBody.trim() || !selectedMailboxId}
                  className="flex items-center gap-2 px-5 py-2 rounded-lg bg-pink-600 hover:bg-pink-500 text-white text-sm font-semibold transition disabled:opacity-50">
                  {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  {sending ? "Sending…" : "Send"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* === MESSAGE VIEW === */}
        {view === "message" && selectedMessage && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="flex items-center gap-3 px-6 py-3 border-b border-white/5 flex-shrink-0">
              <button onClick={() => setView("list")} className="text-slate-500 hover:text-white transition"><ArrowLeft className="w-4 h-4" /></button>
              <div className="flex items-center gap-2 ml-auto">
                <button onClick={e => toggleStar(selectedMessage, e as any)} className="p-1.5 rounded-lg hover:bg-white/5 transition">
                  <Star className={`w-4 h-4 ${selectedMessage.isStarred ? "fill-yellow-400 text-yellow-400" : "text-slate-500 hover:text-yellow-400"}`} />
                </button>
                {folder !== "spam" && (
                  <button onClick={() => moveToFolder(selectedMessage.id, "spam")} className="p-1.5 rounded-lg text-slate-500 hover:text-orange-400 hover:bg-white/5 transition" title="Mark as spam">
                    <AlertOctagon className="w-4 h-4" />
                  </button>
                )}
                <button onClick={() => deleteMessage(selectedMessage.id)} className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-white/5 transition">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              <h1 className="text-lg font-bold text-white mb-4">{selectedMessage.subject}</h1>
              <div className="flex items-start gap-4 mb-6 pb-4 border-b border-white/5">
                <div className="w-9 h-9 rounded-full bg-emerald-800 flex items-center justify-center flex-shrink-0">
                  <Mail className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <p className="text-sm font-semibold text-white">{selectedMessage.fromName || selectedMessage.fromAddress}</p>
                    <p className="text-xs text-slate-500">&lt;{selectedMessage.fromAddress}&gt;</p>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    To: {toList.length === 0 ? "—" : toList.length <= 3 ? toList.join(", ") : `${toList.slice(0, 3).join(", ")} +${toList.length - 3} more`}
                    {selectedMessage.recipientCount != null && selectedMessage.recipientCount > 0 && <span className="text-slate-600 ml-1">({selectedMessage.recipientCount} total)</span>}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">{new Date(selectedMessage.createdAt).toLocaleString()}</p>
                </div>
                {selectedMessage.recipientType && (
                  <span className="flex-shrink-0 inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border bg-white/5 text-slate-400 border-white/10">
                    {selectedMessage.recipientType === "all" ? <><Users className="w-2.5 h-2.5" /> All</>
                      : selectedMessage.recipientType === "premium" ? <><Crown className="w-2.5 h-2.5" /> Premium</>
                      : selectedMessage.recipientType === "custom" ? <><Edit3 className="w-2.5 h-2.5" /> Custom</>
                      : <><AtSign className="w-2.5 h-2.5" /> Specific</>}
                  </span>
                )}
              </div>
              <div className="space-y-1">
                {selectedMessage.bodyText
                  ? selectedMessage.bodyText.split("\n").map((line, i) => (
                    <p key={i} className="text-slate-300 text-sm leading-relaxed">{line || <br />}</p>
                  ))
                  : <p className="text-slate-500 text-sm italic">No body content</p>}
              </div>
            </div>
          </div>
        )}

        {/* === EMPTY STATE === */}
        {view === "list" && (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-700">
            <MailOpen className="w-12 h-12" />
            <p className="text-sm">Select a message to read</p>
            <button onClick={openCompose} className="flex items-center gap-1.5 text-xs text-pink-500 hover:text-pink-400 transition mt-1">
              <PenSquare className="w-3.5 h-3.5" /> Or compose a new announcement
            </button>
          </div>
        )}
      </div>
      </div>{/* end flex-1 overflow-hidden row */}

      {/* ═══════════════════════════════════════════
          MODALS
      ═══════════════════════════════════════════ */}

      {/* Create Mailbox */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-[#1a1a1a] border border-white/10 rounded-2xl w-full max-w-md shadow-2xl flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
              <div className="flex items-center gap-2"><MailPlus className="w-4 h-4 text-pink-400" /><h3 className="text-sm font-semibold text-white">New Mailbox</h3></div>
              <button onClick={() => setShowCreate(false)} className="text-slate-500 hover:text-white transition"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-4 overflow-y-auto">
              <div>
                <label className="text-xs text-slate-400 mb-1.5 block">Display Name</label>
                <input type="text" value={cName} onChange={e => setCName(e.target.value)} placeholder="Support"
                  className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50" />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1.5 block">Email Address</label>
                <div className={`flex items-center bg-white/5 border rounded-lg overflow-hidden focus-within:border-pink-500/50 ${cLocalError ? "border-red-500/50" : "border-white/10"}`}>
                  <input
                    type="text"
                    value={cLocal}
                    onChange={e => { setCLocal(e.target.value.toLowerCase().replace(/\s/g, "")); setCLocalError(""); }}
                    placeholder="support"
                    className="flex-1 min-w-0 bg-transparent pl-3 py-2 text-sm font-mono text-white placeholder:text-slate-600 outline-none"
                  />
                  <span className="flex-shrink-0 max-w-[52%] truncate text-slate-400 text-sm font-mono pl-0.5 pr-3 py-2 select-none">
                    @{detectedDomain || "…"}
                  </span>
                </div>
                {cLocalError && <p className="text-xs text-red-400 mt-1">{cLocalError}</p>}
                <p className="text-[10px] text-slate-700 mt-1">Domain is automatically set from your server configuration</p>
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1.5 block flex items-center gap-1.5"><KeyRound className="w-3 h-3" /> Password <span className="text-slate-600">(optional)</span></label>
                <div className="flex items-center gap-1.5">
                  <input type={cShowPass ? "text" : "password"} value={cPassword} onChange={e => setCPassword(e.target.value)} placeholder="Mailbox password…" autoComplete="new-password"
                    className="flex-1 bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50" />
                  <button onClick={() => setCShowPass(v => !v)} className="p-2 rounded-lg bg-white/5 text-slate-400 hover:text-white transition">
                    {cShowPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <PasswordStrength password={cPassword} />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1.5 block flex items-center gap-1.5"><HardDrive className="w-3 h-3" /> Storage Limit (MB)</label>
                <input type="number" value={cStorageLimit} onChange={e => setCStorageLimit(e.target.value)} min={50} max={50000} step={50} placeholder="500"
                  className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50" />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1.5 block">Description <span className="text-slate-600">(optional)</span></label>
                <input type="text" value={cDesc} onChange={e => setCDesc(e.target.value)} placeholder="For customer support inquiries"
                  className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50" />
              </div>
            </div>
            <div className="flex justify-end gap-2 px-5 pb-5">
              <button onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-lg bg-white/5 text-slate-400 text-sm hover:text-white transition">Cancel</button>
              <button onClick={handleCreateMailbox} disabled={creating || !cName.trim() || !cLocal.trim()}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-pink-600 hover:bg-pink-500 text-white text-sm font-medium transition disabled:opacity-50">
                {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />} Create
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Mailbox */}
      {editMailbox && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-[#1a1a1a] border border-white/10 rounded-2xl w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
              <div className="flex items-center gap-2"><Edit3 className="w-4 h-4 text-pink-400" /><h3 className="text-sm font-semibold text-white">Edit Mailbox</h3></div>
              <button onClick={() => setEditMailbox(null)} className="text-slate-500 hover:text-white transition"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="text-xs text-slate-400 mb-1.5 block">Display Name</label>
                <input type="text" value={eName} onChange={e => setEName(e.target.value)} placeholder="Support"
                  className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50" />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1.5 block">Email Address</label>
                <div className={`flex items-center bg-white/5 border rounded-lg overflow-hidden focus-within:border-pink-500/50 ${eLocalError ? "border-red-500/50" : "border-white/10"}`}>
                  <input
                    type="text"
                    value={eLocal}
                    onChange={e => { setELocal(e.target.value.toLowerCase().replace(/\s/g, "")); setELocalError(""); }}
                    className="flex-1 min-w-0 bg-transparent pl-3 py-2 text-sm font-mono text-white outline-none"
                  />
                  <span className="flex-shrink-0 max-w-[52%] truncate text-slate-400 text-sm font-mono pl-0.5 pr-3 py-2 select-none">
                    @{detectedDomain || "…"}
                  </span>
                </div>
                {eLocalError && <p className="text-xs text-red-400 mt-1">{eLocalError}</p>}
                <p className="text-[10px] text-slate-700 mt-1">Domain is fixed by server configuration</p>
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1.5 block flex items-center gap-1.5"><HardDrive className="w-3 h-3" /> Storage Limit (MB)</label>
                <input type="number" value={eStorage} onChange={e => setEStorage(e.target.value)} min={50} max={50000} step={50}
                  className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50" />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1.5 block">Description</label>
                <input type="text" value={eDesc} onChange={e => setEDesc(e.target.value)} placeholder="Optional description"
                  className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50" />
              </div>
            </div>
            <div className="flex justify-end gap-2 px-5 pb-5">
              <button onClick={() => setEditMailbox(null)} className="px-4 py-2 rounded-lg bg-white/5 text-slate-400 text-sm hover:text-white transition">Cancel</button>
              <button onClick={handleEditMailbox} disabled={editing}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-pink-600 hover:bg-pink-500 text-white text-sm font-medium transition disabled:opacity-50">
                {editing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Password */}
      {resetMailbox && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-[#1a1a1a] border border-white/10 rounded-2xl w-full max-w-sm shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
              <div className="flex items-center gap-2"><KeyRound className="w-4 h-4 text-blue-400" /><h3 className="text-sm font-semibold text-white">Reset Password</h3></div>
              <button onClick={() => setResetMailbox(null)} className="text-slate-500 hover:text-white transition"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5">
              <p className="text-xs text-slate-500 mb-4">Set a new password for <span className="text-white font-mono">{resetMailbox.address}</span></p>
              <div className="flex items-center gap-1.5 mb-1">
                <input type={rShowPass ? "text" : "password"} value={rPassword} onChange={e => setRPassword(e.target.value)}
                  placeholder="New password…" autoComplete="new-password"
                  className="flex-1 bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-blue-500/50" />
                <button onClick={() => setRShowPass(v => !v)} className="p-2 rounded-lg bg-white/5 text-slate-400 hover:text-white transition">
                  {rShowPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
              <PasswordStrength password={rPassword} />
            </div>
            <div className="flex justify-end gap-2 px-5 pb-5">
              <button onClick={() => setResetMailbox(null)} className="px-4 py-2 rounded-lg bg-white/5 text-slate-400 text-sm hover:text-white transition">Cancel</button>
              <button onClick={handleResetPassword} disabled={resetting || rPassword.length < 6}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition disabled:opacity-50">
                {resetting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />} Update Password
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Mailbox Confirm */}
      {deleteMailboxId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-[#1a1a1a] border border-white/10 rounded-2xl w-full max-w-sm shadow-2xl p-6">
            <div className="flex items-start gap-3 mb-4">
              <div className="w-9 h-9 rounded-full bg-red-900/40 flex items-center justify-center flex-shrink-0">
                <AlertTriangle className="w-4 h-4 text-red-400" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white mb-1">Delete Mailbox?</h3>
                <p className="text-xs text-slate-400">All messages in <span className="text-white font-mono">{mailboxes.find(m => m.id === deleteMailboxId)?.address}</span> will be permanently deleted. This cannot be undone.</p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDeleteMailboxId(null)} className="px-4 py-2 rounded-lg bg-white/5 text-slate-400 text-sm hover:text-white transition">Cancel</button>
              <button onClick={handleDeleteMailbox} disabled={deleting}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm font-medium transition disabled:opacity-50">
                {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />} Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
