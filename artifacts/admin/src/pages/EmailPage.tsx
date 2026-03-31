import { useEffect, useState, useCallback } from "react";
import { apiJSON, apiFetch } from "@/lib/api";
import {
  Mail, Send, Inbox, FileText, Trash2, AlertOctagon, Star, Plus,
  X, ChevronRight, RefreshCw, Users, Crown, AtSign, Edit3,
  ArrowLeft, CheckCheck, MailOpen, Loader2, MailPlus, PenSquare,
  Sparkles, Megaphone, MoreVertical, Trash, MailCheck
} from "lucide-react";

const API = "/api/admin/mail";

interface Mailbox {
  id: string;
  name: string;
  address: string;
  description?: string;
  isActive: boolean;
  createdAt: string;
  unreadCount: number;
}

interface Message {
  id: string;
  mailboxId: string;
  folder: string;
  fromAddress: string;
  fromName?: string;
  toAddresses: string;
  subject: string;
  bodyText?: string;
  bodyHtml?: string;
  isRead: boolean;
  isStarred: boolean;
  recipientType?: string;
  recipientCount?: number;
  createdAt: string;
}

interface UserOption {
  id: string;
  displayName: string;
  username: string;
  email: string;
  isPremium: boolean;
}

type Folder = "inbox" | "sent" | "drafts" | "spam" | "trash";

const FOLDERS: { id: Folder; label: string; icon: any }[] = [
  { id: "inbox", label: "Inbox", icon: Inbox },
  { id: "sent", label: "Sent", icon: Send },
  { id: "drafts", label: "Drafts", icon: FileText },
  { id: "spam", label: "Spam", icon: AlertOctagon },
  { id: "trash", label: "Trash", icon: Trash2 },
];

function timeAgo(iso: string) {
  const d = new Date(iso).getTime();
  const diff = Date.now() - d;
  if (diff < 60000) return "just now";
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  if (diff < 604800000) return `${Math.floor(diff / 86400000)}d ago`;
  return new Date(iso).toLocaleDateString();
}

function flash(msg: string, type: "ok" | "error" = "ok") {
  const el = document.createElement("div");
  el.className = `fixed bottom-6 right-6 z-[9999] px-4 py-2.5 rounded-xl text-sm font-medium shadow-xl transition-all ${
    type === "ok" ? "bg-emerald-600 text-white" : "bg-red-600 text-white"
  }`;
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

export default function EmailPage() {
  const [mailboxes, setMailboxes] = useState<Mailbox[]>([]);
  const [selectedMailboxId, setSelectedMailboxId] = useState<string | null>(null);
  const [folder, setFolder] = useState<Folder>("inbox");
  const [messages, setMessages] = useState<Message[]>([]);
  const [selectedMessage, setSelectedMessage] = useState<Message | null>(null);
  const [loadingMailboxes, setLoadingMailboxes] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [view, setView] = useState<"list" | "compose" | "message">("list");

  // Compose state
  const [compSubject, setCompSubject] = useState("");
  const [compBody, setCompBody] = useState("");
  const [compRecipType, setCompRecipType] = useState<"all" | "premium" | "custom" | "specific">("all");
  const [compCustomEmails, setCompCustomEmails] = useState("");
  const [compSpecificUsers, setCompSpecificUsers] = useState<string[]>([]);
  const [userOptions, setUserOptions] = useState<UserOption[]>([]);
  const [sending, setSending] = useState(false);

  // New mailbox modal
  const [showNewMailbox, setShowNewMailbox] = useState(false);
  const [newName, setNewName] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [creatingMailbox, setCreatingMailbox] = useState(false);

  // Delete confirm
  const [deleteMailboxId, setDeleteMailboxId] = useState<string | null>(null);
  const [deletingMailbox, setDeletingMailbox] = useState(false);

  const selectedMailbox = mailboxes.find(m => m.id === selectedMailboxId) ?? null;

  const loadMailboxes = useCallback(async () => {
    try {
      const data = await apiJSON(`${API}/mailboxes`);
      setMailboxes(data);
      if (data.length && !selectedMailboxId) {
        setSelectedMailboxId(data[0].id);
      }
    } catch (e: any) {
      flash(e.message, "error");
    } finally {
      setLoadingMailboxes(false);
    }
  }, [selectedMailboxId]);

  const loadMessages = useCallback(async () => {
    if (!selectedMailboxId) return;
    setLoadingMessages(true);
    try {
      const data = await apiJSON(`${API}/messages?mailboxId=${selectedMailboxId}&folder=${folder}`);
      setMessages(data);
      setSelectedMessage(null);
    } catch (e: any) {
      flash(e.message, "error");
    } finally {
      setLoadingMessages(false);
    }
  }, [selectedMailboxId, folder]);

  useEffect(() => { loadMailboxes(); }, []);
  useEffect(() => { loadMessages(); }, [selectedMailboxId, folder]);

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
    } else {
      setSelectedMessage(msg);
    }
  };

  const toggleStar = async (msg: Message, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await apiJSON(`${API}/messages/${msg.id}`, { method: "PATCH", body: JSON.stringify({ isStarred: !msg.isStarred }) });
      setMessages(prev => prev.map(m => m.id === msg.id ? { ...m, isStarred: !m.isStarred } : m));
      if (selectedMessage?.id === msg.id) setSelectedMessage(prev => prev ? { ...prev, isStarred: !prev.isStarred } : prev);
    } catch (e: any) { flash(e.message, "error"); }
  };

  const moveToFolder = async (msgId: string, targetFolder: string) => {
    try {
      await apiJSON(`${API}/messages/${msgId}`, { method: "PATCH", body: JSON.stringify({ folder: targetFolder }) });
      setMessages(prev => prev.filter(m => m.id !== msgId));
      if (selectedMessage?.id === msgId) { setSelectedMessage(null); setView("list"); }
      flash(`Moved to ${targetFolder}`);
    } catch (e: any) { flash(e.message, "error"); }
  };

  const deleteMessage = async (msgId: string) => {
    try {
      const msg = messages.find(m => m.id === msgId);
      await apiFetch(`${API}/messages/${msgId}`, { method: "DELETE" });
      setMessages(prev => prev.filter(m => m.id !== msgId));
      if (selectedMessage?.id === msgId) { setSelectedMessage(null); setView("list"); }
      flash(msg?.folder === "trash" ? "Deleted permanently" : "Moved to trash");
    } catch (e: any) { flash(e.message, "error"); }
  };

  const handleSend = async () => {
    if (!selectedMailboxId || !compSubject.trim() || !compBody.trim()) {
      flash("Mailbox, subject and body are required", "error");
      return;
    }
    setSending(true);
    try {
      const r = await apiJSON(`${API}/send`, {
        method: "POST",
        body: JSON.stringify({
          mailboxId: selectedMailboxId,
          subject: compSubject,
          bodyText: compBody,
          recipientType: compRecipType,
          customEmails: compCustomEmails,
          specificUserIds: compSpecificUsers,
        }),
      });
      flash(`Sent to ${r.recipientCount} recipient${r.recipientCount !== 1 ? "s" : ""}`);
      setCompSubject(""); setCompBody(""); setCompCustomEmails(""); setCompSpecificUsers([]);
      setView("list");
      setFolder("sent");
      loadMessages();
    } catch (e: any) {
      flash(e.message, "error");
    } finally {
      setSending(false);
    }
  };

  const handleCreateMailbox = async () => {
    if (!newName.trim() || !newAddress.trim()) {
      flash("Name and address are required", "error");
      return;
    }
    setCreatingMailbox(true);
    try {
      const mb = await apiJSON(`${API}/mailboxes`, {
        method: "POST",
        body: JSON.stringify({ name: newName, address: newAddress, description: newDesc }),
      });
      setMailboxes(prev => [...prev, { ...mb, unreadCount: 0 }]);
      setSelectedMailboxId(mb.id);
      setNewName(""); setNewAddress(""); setNewDesc("");
      setShowNewMailbox(false);
      flash(`Mailbox "${mb.name}" created`);
    } catch (e: any) {
      flash(e.message, "error");
    } finally {
      setCreatingMailbox(false);
    }
  };

  const handleDeleteMailbox = async () => {
    if (!deleteMailboxId) return;
    setDeletingMailbox(true);
    try {
      await apiFetch(`${API}/mailboxes/${deleteMailboxId}`, { method: "DELETE" });
      setMailboxes(prev => prev.filter(m => m.id !== deleteMailboxId));
      if (selectedMailboxId === deleteMailboxId) {
        const remaining = mailboxes.filter(m => m.id !== deleteMailboxId);
        setSelectedMailboxId(remaining[0]?.id ?? null);
      }
      setDeleteMailboxId(null);
      flash("Mailbox deleted");
    } catch (e: any) {
      flash(e.message, "error");
    } finally {
      setDeletingMailbox(false);
    }
  };

  const openCompose = async () => {
    setView("compose");
    if (!userOptions.length) {
      try {
        const data = await apiJSON(`${API}/users`);
        setUserOptions(data);
      } catch {}
    }
  };

  const toList: string[] = selectedMessage ? JSON.parse(selectedMessage.toAddresses || "[]") : [];

  return (
    <div className="flex h-[calc(100vh-80px)] gap-0 -m-4 md:-m-6 overflow-hidden">

      {/* ── Left sidebar ── */}
      <div className="w-56 flex-shrink-0 bg-[#111] border-r border-white/5 flex flex-col">
        {/* Compose button */}
        <div className="p-3 border-b border-white/5">
          <button
            onClick={openCompose}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-sm font-semibold transition"
          >
            <PenSquare className="w-4 h-4" /> Compose
          </button>
        </div>

        {/* Folders */}
        <div className="px-2 py-2 space-y-0.5">
          {FOLDERS.map(f => {
            const unread = f.id === "inbox" && selectedMailbox ? selectedMailbox.unreadCount : 0;
            return (
              <button
                key={f.id}
                onClick={() => { setFolder(f.id); setView("list"); setSelectedMessage(null); }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition ${
                  folder === f.id
                    ? "bg-white/8 text-white font-medium"
                    : "text-slate-400 hover:text-white hover:bg-white/5"
                }`}
              >
                <f.icon className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="flex-1 text-left">{f.label}</span>
                {unread > 0 && (
                  <span className="text-xs bg-pink-600 text-white rounded-full px-1.5 py-0.5 font-bold">{unread}</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Mailboxes */}
        <div className="flex-1 overflow-y-auto px-2 py-2 border-t border-white/5">
          <div className="flex items-center justify-between px-3 mb-1.5">
            <p className="text-[10px] uppercase tracking-widest text-slate-600 font-semibold">Mailboxes</p>
            <button onClick={() => setShowNewMailbox(true)} className="text-slate-500 hover:text-pink-400 transition">
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          {loadingMailboxes ? (
            <div className="flex justify-center py-4"><Loader2 className="w-4 h-4 animate-spin text-slate-500" /></div>
          ) : mailboxes.length === 0 ? (
            <button
              onClick={() => setShowNewMailbox(true)}
              className="w-full flex flex-col items-center gap-1 py-4 text-slate-600 hover:text-slate-400 transition text-xs"
            >
              <MailPlus className="w-4 h-4" />
              Add mailbox
            </button>
          ) : (
            <div className="space-y-0.5">
              {mailboxes.map(mb => (
                <div key={mb.id} className="group flex items-center gap-1">
                  <button
                    onClick={() => { setSelectedMailboxId(mb.id); setView("list"); }}
                    className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-lg text-xs transition min-w-0 ${
                      selectedMailboxId === mb.id
                        ? "bg-emerald-600/15 text-emerald-400 border border-emerald-600/25"
                        : "text-slate-400 hover:text-white hover:bg-white/5"
                    }`}
                  >
                    <Mail className="w-3 h-3 flex-shrink-0" />
                    <span className="truncate">{mb.address}</span>
                    {mb.unreadCount > 0 && (
                      <span className="ml-auto text-[10px] bg-pink-600/80 text-white rounded-full px-1.5 leading-4">{mb.unreadCount}</span>
                    )}
                  </button>
                  <button
                    onClick={() => setDeleteMailboxId(mb.id)}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-600 hover:text-red-400 transition"
                  >
                    <Trash className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Message list ── */}
      <div className="w-72 flex-shrink-0 border-r border-white/5 flex flex-col bg-[#0e0e0e]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/5">
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold text-white capitalize">{folder}</p>
            {loadingMessages && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-500" />}
          </div>
          <button onClick={loadMessages} className="text-slate-500 hover:text-white transition">
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-white/5">
          {!selectedMailboxId ? (
            <div className="flex flex-col items-center justify-center h-full gap-2 text-slate-600">
              <Mail className="w-8 h-8" />
              <p className="text-xs">Select a mailbox</p>
            </div>
          ) : messages.length === 0 && !loadingMessages ? (
            <div className="flex flex-col items-center justify-center h-full gap-2 text-slate-600">
              <MailCheck className="w-8 h-8" />
              <p className="text-xs">No messages in {folder}</p>
            </div>
          ) : (
            messages.map(msg => (
              <button
                key={msg.id}
                onClick={() => openMessage(msg)}
                className={`w-full text-left px-4 py-3 hover:bg-white/4 transition group relative ${
                  selectedMessage?.id === msg.id ? "bg-white/5" : ""
                }`}
              >
                <div className="flex items-start gap-2">
                  <div className={`w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0 ${msg.isRead ? "bg-transparent" : "bg-pink-500"}`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <p className={`text-xs truncate ${msg.isRead ? "text-slate-400" : "text-white font-semibold"}`}>
                        {folder === "sent"
                          ? (() => {
                              const addrs: string[] = JSON.parse(msg.toAddresses || "[]");
                              return addrs.length === 0 ? "—"
                                : addrs.length === 1 ? addrs[0]
                                : `${addrs[0]} +${addrs.length - 1}`;
                            })()
                          : msg.fromName || msg.fromAddress}
                      </p>
                      <span className="text-[10px] text-slate-600 flex-shrink-0">{timeAgo(msg.createdAt)}</span>
                    </div>
                    <p className={`text-xs truncate mb-0.5 ${msg.isRead ? "text-slate-500" : "text-slate-300"}`}>{msg.subject}</p>
                    <p className="text-[11px] text-slate-600 truncate">{msg.bodyText?.slice(0, 60) ?? ""}</p>
                  </div>
                  <button
                    onClick={e => toggleStar(msg, e)}
                    className="flex-shrink-0 mt-0.5"
                  >
                    <Star className={`w-3.5 h-3.5 ${msg.isStarred ? "fill-yellow-400 text-yellow-400" : "text-slate-700 hover:text-yellow-400"} transition`} />
                  </button>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* ── Right panel: Compose | Message viewer ── */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#0D0D0D]">
        {/* === COMPOSE VIEW === */}
        {view === "compose" && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/5">
              <div className="flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-pink-400" />
                <h2 className="text-sm font-semibold text-white">New Announcement / Promo</h2>
              </div>
              <button onClick={() => setView("list")} className="text-slate-500 hover:text-white transition">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* From mailbox */}
              <div>
                <label className="text-xs text-slate-400 mb-1.5 block flex items-center gap-1.5">
                  <Mail className="w-3 h-3" /> From Mailbox
                </label>
                <select
                  value={selectedMailboxId ?? ""}
                  onChange={e => setSelectedMailboxId(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 text-white rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50"
                >
                  {mailboxes.map(mb => (
                    <option key={mb.id} value={mb.id}>{mb.name} &lt;{mb.address}&gt;</option>
                  ))}
                </select>
              </div>

              {/* Recipients */}
              <div>
                <label className="text-xs text-slate-400 mb-2 block flex items-center gap-1.5">
                  <Users className="w-3 h-3" /> Recipients
                </label>
                <div className="flex flex-wrap gap-2 mb-3">
                  {([
                    { v: "all", icon: Users, label: "All Users" },
                    { v: "premium", icon: Crown, label: "Premium Only" },
                    { v: "specific", icon: AtSign, label: "Specific Users" },
                    { v: "custom", icon: Edit3, label: "Custom Emails" },
                  ] as const).map(({ v, icon: Icon, label }) => (
                    <button
                      key={v}
                      onClick={() => setCompRecipType(v)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                        compRecipType === v
                          ? "bg-pink-600 border-pink-500 text-white"
                          : "bg-white/5 border-white/10 text-slate-400 hover:text-white"
                      }`}
                    >
                      <Icon className="w-3 h-3" />{label}
                    </button>
                  ))}
                </div>

                {compRecipType === "custom" && (
                  <textarea
                    value={compCustomEmails}
                    onChange={e => setCompCustomEmails(e.target.value)}
                    placeholder="Enter emails separated by commas, semicolons, or newlines…"
                    rows={3}
                    className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50 resize-none font-mono"
                  />
                )}

                {compRecipType === "specific" && (
                  <div className="max-h-48 overflow-y-auto bg-white/3 border border-white/8 rounded-lg divide-y divide-white/5">
                    {userOptions.length === 0 ? (
                      <div className="px-3 py-3 text-xs text-slate-600 text-center">Loading users…</div>
                    ) : userOptions.map(u => (
                      <label key={u.id} className="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-white/5 transition">
                        <input
                          type="checkbox"
                          checked={compSpecificUsers.includes(u.id)}
                          onChange={e => setCompSpecificUsers(prev =>
                            e.target.checked ? [...prev, u.id] : prev.filter(id => id !== u.id)
                          )}
                          className="accent-pink-500"
                        />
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

              {/* Subject */}
              <div>
                <label className="text-xs text-slate-400 mb-1.5 block">Subject</label>
                <input
                  type="text"
                  value={compSubject}
                  onChange={e => setCompSubject(e.target.value)}
                  placeholder="Email subject…"
                  className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50"
                />
              </div>

              {/* Body */}
              <div>
                <label className="text-xs text-slate-400 mb-1.5 block">Message</label>
                <textarea
                  value={compBody}
                  onChange={e => setCompBody(e.target.value)}
                  placeholder="Write your announcement or promotional message here…"
                  rows={10}
                  className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50 resize-none leading-relaxed"
                />
              </div>
            </div>

            {/* Send bar */}
            <div className="px-6 py-4 border-t border-white/5 flex items-center justify-between">
              <p className="text-xs text-slate-500">
                {compRecipType === "custom"
                  ? `${compCustomEmails.split(/[\n,;]+/).filter(Boolean).length} email(s)`
                  : compRecipType === "specific"
                  ? `${compSpecificUsers.length} user(s) selected`
                  : compRecipType === "premium" ? "Premium subscribers" : "All users"}
              </p>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setView("list")}
                  className="px-4 py-2 rounded-lg bg-white/5 text-slate-400 hover:text-white text-sm transition"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSend}
                  disabled={sending || !compSubject.trim() || !compBody.trim() || !selectedMailboxId}
                  className="flex items-center gap-2 px-5 py-2 rounded-lg bg-pink-600 hover:bg-pink-500 text-white text-sm font-semibold transition disabled:opacity-50"
                >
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
            <div className="flex items-center gap-3 px-6 py-3 border-b border-white/5">
              <button onClick={() => { setView("list"); }} className="text-slate-500 hover:text-white transition">
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  onClick={e => toggleStar(selectedMessage, e as any)}
                  className="p-1.5 rounded-lg hover:bg-white/5 transition"
                >
                  <Star className={`w-4 h-4 ${selectedMessage.isStarred ? "fill-yellow-400 text-yellow-400" : "text-slate-500 hover:text-yellow-400"}`} />
                </button>
                {folder !== "spam" && (
                  <button
                    onClick={() => moveToFolder(selectedMessage.id, "spam")}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-orange-400 hover:bg-white/5 transition"
                    title="Mark as spam"
                  >
                    <AlertOctagon className="w-4 h-4" />
                  </button>
                )}
                <button
                  onClick={() => deleteMessage(selectedMessage.id)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-white/5 transition"
                  title={folder === "trash" ? "Delete permanently" : "Move to trash"}
                >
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
                    <p className="text-sm font-semibold text-white">
                      {selectedMessage.fromName || selectedMessage.fromAddress}
                    </p>
                    <p className="text-xs text-slate-500">&lt;{selectedMessage.fromAddress}&gt;</p>
                  </div>
                  <div className="flex items-center gap-1 flex-wrap mt-0.5">
                    <p className="text-xs text-slate-500">
                      To: {toList.length === 0 ? "—"
                        : toList.length <= 3 ? toList.join(", ")
                        : `${toList.slice(0, 3).join(", ")} +${toList.length - 3} more`}
                    </p>
                    {selectedMessage.recipientCount != null && selectedMessage.recipientCount > 0 && (
                      <span className="text-xs text-slate-600">({selectedMessage.recipientCount} total)</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">{new Date(selectedMessage.createdAt).toLocaleString()}</p>
                </div>

                {selectedMessage.recipientType && (
                  <div className="flex-shrink-0">
                    {selectedMessage.recipientType === "all" && (
                      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-blue-900/40 text-blue-400 border border-blue-700/30">
                        <Users className="w-2.5 h-2.5" /> All Users
                      </span>
                    )}
                    {selectedMessage.recipientType === "premium" && (
                      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-yellow-900/40 text-yellow-400 border border-yellow-700/30">
                        <Crown className="w-2.5 h-2.5" /> Premium
                      </span>
                    )}
                    {selectedMessage.recipientType === "custom" && (
                      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-purple-900/40 text-purple-400 border border-purple-700/30">
                        <Edit3 className="w-2.5 h-2.5" /> Custom
                      </span>
                    )}
                    {selectedMessage.recipientType === "specific" && (
                      <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-white/10">
                        <AtSign className="w-2.5 h-2.5" /> Specific
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Body */}
              <div className="prose-sm prose-invert max-w-none">
                {selectedMessage.bodyText
                  ? selectedMessage.bodyText.split("\n").map((line, i) => (
                    <p key={i} className="text-slate-300 text-sm leading-relaxed mb-1">
                      {line || <br />}
                    </p>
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

      {/* ── New Mailbox Modal ── */}
      {showNewMailbox && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-[#1a1a1a] border border-white/10 rounded-2xl w-full max-w-sm shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
              <div className="flex items-center gap-2">
                <MailPlus className="w-4 h-4 text-pink-400" />
                <h3 className="text-sm font-semibold text-white">New Mailbox</h3>
              </div>
              <button onClick={() => setShowNewMailbox(false)} className="text-slate-500 hover:text-white transition">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="text-xs text-slate-400 mb-1.5 block">Display Name</label>
                <input
                  type="text"
                  value={newName}
                  onChange={e => setNewName(e.target.value)}
                  placeholder="Announcements"
                  className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1.5 block">Email Address</label>
                <input
                  type="email"
                  value={newAddress}
                  onChange={e => setNewAddress(e.target.value)}
                  placeholder="announcements@svify.com"
                  className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50 font-mono"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1.5 block">Description <span className="text-slate-600">(optional)</span></label>
                <input
                  type="text"
                  value={newDesc}
                  onChange={e => setNewDesc(e.target.value)}
                  placeholder="For platform announcements"
                  className="w-full bg-white/5 border border-white/10 text-white placeholder:text-slate-600 rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 px-5 pb-5">
              <button onClick={() => setShowNewMailbox(false)} className="px-4 py-2 rounded-lg bg-white/5 text-slate-400 text-sm hover:text-white transition">Cancel</button>
              <button
                onClick={handleCreateMailbox}
                disabled={creatingMailbox || !newName.trim() || !newAddress.trim()}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-pink-600 hover:bg-pink-500 text-white text-sm font-medium transition disabled:opacity-50"
              >
                {creatingMailbox ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                Create
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Delete Mailbox Confirm ── */}
      {deleteMailboxId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-[#1a1a1a] border border-white/10 rounded-2xl w-full max-w-sm shadow-2xl p-6">
            <div className="flex items-start gap-3 mb-4">
              <div className="w-9 h-9 rounded-full bg-red-900/40 flex items-center justify-center flex-shrink-0">
                <Trash2 className="w-4 h-4 text-red-400" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white mb-1">Delete Mailbox?</h3>
                <p className="text-xs text-slate-400">
                  All messages in <span className="text-white font-mono">{mailboxes.find(m => m.id === deleteMailboxId)?.address}</span> will be permanently deleted.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDeleteMailboxId(null)} className="px-4 py-2 rounded-lg bg-white/5 text-slate-400 text-sm hover:text-white transition">Cancel</button>
              <button
                onClick={handleDeleteMailbox}
                disabled={deletingMailbox}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm font-medium transition disabled:opacity-50"
              >
                {deletingMailbox ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
