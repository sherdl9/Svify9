import { useEffect, useState, useRef, useCallback } from "react";
import Editor from "@monaco-editor/react";
import { getSettings, updateSetting, apiFetch, adminHeaders } from "@/lib/api";
import {
  Monitor, Smartphone, ChevronDown, ChevronRight, Save, RefreshCw,
  Home, Search, Library, Radio, Users, Music2, Bell, Heart, Star,
  SkipBack, SkipForward, Play, Volume2, Repeat, Shuffle,
  Plus, Mic2, ListMusic, MonitorSpeaker, MoreHorizontal,
  Palette, Layout, Layers, ToggleLeft, Type, Eye,
  File, Folder, FolderOpen, Bot, Send, X, ChevronLeft,
  Zap, Check, Loader2, Code2, Settings2, RotateCcw, Copy,
  Terminal, PanelBottomOpen, PanelBottomClose, ExternalLink,
} from "lucide-react";

// ── Types ────────────────────────────────────────────────────────────────────

interface FileNode {
  name: string;
  path: string;
  type: "file" | "dir";
  children?: FileNode[];
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  pending?: boolean;
}

interface NavItem {
  id: string; label: string; icon: string; href: string;
  mobileVisible: boolean; desktopVisible: boolean; enabled: boolean;
}

interface UIConfig {
  navItems: NavItem[];
  theme: { primaryColor: string; backgroundColor: string; sidebarColor: string; cardColor: string; playerColor: string; textColor: string; mutedColor: string };
  features: { jams: boolean; friends: boolean; premium: boolean; signup: boolean; search: boolean; notifications: boolean; uploadMusic: boolean; rightSidebar: boolean; mobileDrawer: boolean; queue: boolean };
  branding: { appName: string; tagline: string; primaryFont: string };
  layout: { sidebarWidth: "narrow" | "normal" | "wide"; playerPosition: "bottom" | "floating"; mobileNavLabels: boolean; compactMode: boolean; showAlbumArt: boolean };
}

const DEFAULT_CONFIG: UIConfig = {
  navItems: [
    { id: "home", label: "Home", icon: "Home", href: "/", mobileVisible: true, desktopVisible: true, enabled: true },
    { id: "search", label: "Search", icon: "Search", href: "/search", mobileVisible: true, desktopVisible: true, enabled: true },
    { id: "library", label: "Library", icon: "Library", href: "/library", mobileVisible: true, desktopVisible: true, enabled: true },
    { id: "jams", label: "Jams", icon: "Radio", href: "/jams", mobileVisible: false, desktopVisible: true, enabled: true },
    { id: "friends", label: "Friends", icon: "Users", href: "/friends", mobileVisible: false, desktopVisible: true, enabled: true },
  ],
  theme: { primaryColor: "#FF2D95", backgroundColor: "#121212", sidebarColor: "#000000", cardColor: "#181818", playerColor: "#181818", textColor: "#FFFFFF", mutedColor: "#B3B3B3" },
  features: { jams: true, friends: true, premium: true, signup: true, search: true, notifications: true, uploadMusic: true, rightSidebar: true, mobileDrawer: true, queue: true },
  branding: { appName: "Svify", tagline: "Music for everyone", primaryFont: "Inter" },
  layout: { sidebarWidth: "normal", playerPosition: "bottom", mobileNavLabels: true, compactMode: false, showAlbumArt: true },
};

const ICON_MAP: Record<string, React.ComponentType<any>> = { Home, Search, Library, Radio, Users, Music2, Bell, Heart, Star };
const ICON_OPTIONS = ["Home", "Search", "Library", "Radio", "Users", "Music2", "Bell", "Heart", "Star"];
const FONT_OPTIONS = ["Inter", "Roboto", "DM Sans", "Nunito", "Poppins", "System UI"];

const API = "/api/admin";

// ── File icon helper ─────────────────────────────────────────────────────────

function getFileColor(name: string): string {
  if (name.endsWith(".tsx") || name.endsWith(".jsx")) return "#61dafb";
  if (name.endsWith(".ts") || name.endsWith(".js")) return "#f7df1e";
  if (name.endsWith(".css")) return "#563d7c";
  if (name.endsWith(".json")) return "#f97316";
  if (name.endsWith(".md")) return "#94a3b8";
  if (name.endsWith(".svg")) return "#4ade80";
  return "#94a3b8";
}

function getLang(path: string): string {
  if (path.endsWith(".tsx") || path.endsWith(".jsx")) return "typescriptreact";
  if (path.endsWith(".ts")) return "typescript";
  if (path.endsWith(".js")) return "javascript";
  if (path.endsWith(".css")) return "css";
  if (path.endsWith(".json")) return "json";
  if (path.endsWith(".md")) return "markdown";
  if (path.endsWith(".html")) return "html";
  return "plaintext";
}

// ── Small UI helpers ─────────────────────────────────────────────────────────

function Toggle({ value, onChange, color }: { value: boolean; onChange: (v: boolean) => void; color?: string }) {
  return (
    <button onClick={() => onChange(!value)}
      className="relative rounded-full flex-shrink-0 transition-colors"
      style={{ width: 36, height: 20, background: value ? (color || "#FF2D95") : "rgba(255,255,255,0.12)" }}>
      <span className="absolute top-[2px] w-4 h-4 rounded-full bg-white transition-all shadow-sm"
        style={{ left: value ? 18 : 2 }} />
    </button>
  );
}

function ColorRow({ label, desc, value, onChange }: { label: string; desc?: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div><p className="text-sm text-white">{label}</p>{desc && <p className="text-xs text-slate-500 mt-0.5">{desc}</p>}</div>
      <div className="flex items-center gap-2 flex-shrink-0">
        <input type="color" value={value} onChange={e => onChange(e.target.value)}
          className="w-7 h-7 rounded border border-white/10 bg-transparent cursor-pointer p-0.5" />
        <input type="text" value={value}
          onChange={e => e.target.value.match(/^#[0-9a-fA-F]{0,6}$/) && onChange(e.target.value)}
          className="w-20 bg-white/5 border border-white/10 text-white rounded px-2 py-1 text-xs font-mono outline-none focus:border-pink-500/50" />
      </div>
    </div>
  );
}

// ── File Tree Component ───────────────────────────────────────────────────────

function FileTree({ nodes, selectedPath, onSelect, level = 0 }: {
  nodes: FileNode[]; selectedPath: string; onSelect: (node: FileNode) => void; level?: number;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    const s = new Set<string>();
    nodes.filter(n => n.type === "dir").forEach(n => { if (level === 0) s.add(n.path); });
    return s;
  });

  return (
    <div>
      {nodes.map(node => (
        <div key={node.path}>
          <button
            onClick={() => {
              if (node.type === "dir") {
                setExpanded(prev => { const s = new Set(prev); s.has(node.path) ? s.delete(node.path) : s.add(node.path); return s; });
              } else {
                onSelect(node);
              }
            }}
            className={`w-full flex items-center gap-1.5 px-2 py-[3px] rounded text-xs transition-colors hover:bg-white/6 ${selectedPath === node.path ? "bg-white/8 text-white" : "text-slate-400"}`}
            style={{ paddingLeft: `${8 + level * 12}px` }}
          >
            {node.type === "dir" ? (
              <>
                {expanded.has(node.path) ? <ChevronDown className="w-3 h-3 text-slate-500 flex-shrink-0" /> : <ChevronRight className="w-3 h-3 text-slate-500 flex-shrink-0" />}
                {expanded.has(node.path) ? <FolderOpen className="w-3.5 h-3.5 text-amber-400/80 flex-shrink-0" /> : <Folder className="w-3.5 h-3.5 text-amber-400/60 flex-shrink-0" />}
                <span className="truncate">{node.name}</span>
              </>
            ) : (
              <>
                <span className="w-3 flex-shrink-0" />
                <File className="w-3.5 h-3.5 flex-shrink-0" style={{ color: getFileColor(node.name) }} />
                <span className="truncate" style={{ color: selectedPath === node.path ? "#fff" : getFileColor(node.name) + "cc" }}>{node.name}</span>
              </>
            )}
          </button>
          {node.type === "dir" && expanded.has(node.path) && node.children && (
            <FileTree nodes={node.children} selectedPath={selectedPath} onSelect={onSelect} level={level + 1} />
          )}
        </div>
      ))}
    </div>
  );
}

// ── AI Message Renderer ───────────────────────────────────────────────────────

function AIMessage({ msg, onApply }: { msg: ChatMessage; onApply?: (code: string) => void }) {
  const [copied, setCopied] = useState(false);

  if (msg.role === "user") {
    return (
      <div className="flex justify-end mb-3">
        <div className="max-w-[82%] px-3.5 py-2.5 rounded-2xl rounded-br-md bg-pink-600/20 border border-pink-500/20 text-sm text-white leading-relaxed">
          {msg.content}
        </div>
      </div>
    );
  }

  const parts: { type: "text" | "code"; content: string; lang?: string }[] = [];
  const codeBlockRe = /```(\w+)?\n?([\s\S]*?)```/g;
  let last = 0, match;
  while ((match = codeBlockRe.exec(msg.content)) !== null) {
    if (match.index > last) parts.push({ type: "text", content: msg.content.slice(last, match.index) });
    parts.push({ type: "code", content: match[2].trim(), lang: match[1] || "text" });
    last = match.index + match[0].length;
  }
  if (last < msg.content.length) parts.push({ type: "text", content: msg.content.slice(last) });

  return (
    <div className="mb-4">
      <div className="flex items-center gap-2 mb-1.5">
        <div className="w-5 h-5 rounded-full bg-gradient-to-br from-pink-500 to-violet-600 flex items-center justify-center flex-shrink-0">
          <Bot className="w-3 h-3 text-white" />
        </div>
        <span className="text-xs text-slate-500 font-medium">Svify Agent</span>
      </div>
      <div className="ml-7 space-y-2">
        {parts.map((p, i) =>
          p.type === "text" ? (
            <p key={i} className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">{p.content}</p>
          ) : (
            <div key={i} className="rounded-lg overflow-hidden border border-white/8">
              <div className="flex items-center justify-between px-3 py-1.5 bg-white/5 border-b border-white/8">
                <span className="text-[10px] text-slate-500 font-mono">{p.lang}</span>
                <div className="flex items-center gap-2">
                  {onApply && (
                    <button onClick={() => onApply(p.content)}
                      className="flex items-center gap-1 text-[10px] text-emerald-400 hover:text-emerald-300 transition">
                      <Zap className="w-3 h-3" /> Apply
                    </button>
                  )}
                  <button onClick={() => { navigator.clipboard.writeText(p.content); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
                    className="flex items-center gap-1 text-[10px] text-slate-500 hover:text-white transition">
                    {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
              <pre className="p-3 text-xs text-slate-200 font-mono overflow-x-auto bg-[#0d1117] max-h-64"
                style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                <code>{p.content}</code>
              </pre>
            </div>
          )
        )}
      </div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function InterfacePage() {
  // UI Config
  const [config, setConfig] = useState<UIConfig>(DEFAULT_CONFIG);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // File Library
  const [fileTree, setFileTree] = useState<FileNode[]>([]);
  const [fileTreeLoading, setFileTreeLoading] = useState(true);
  const [selectedFile, setSelectedFile] = useState<FileNode | null>(null);
  const [fileContent, setFileContent] = useState<string>("");
  const [fileLoading, setFileLoading] = useState(false);
  const [fileSaving, setFileSaving] = useState(false);
  const [fileSaved, setFileSaved] = useState(false);
  const [editorValue, setEditorValue] = useState<string>("");
  const [isDirty, setIsDirty] = useState(false);

  // Layout state
  const [mainTab, setMainTab] = useState<"code" | "settings">("settings");
  const [settingsTab, setSettingsTab] = useState<"theme" | "features" | "nav" | "branding" | "layout">("theme");
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "phone">("desktop");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [chatOpen, setChatOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(true);

  // AI Chat
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const chatInputRef = useRef<HTMLTextAreaElement>(null);
  const previewRef = useRef<HTMLIFrameElement>(null);

  // Load settings
  useEffect(() => {
    getSettings().then(settings => {
      const raw = settings?.find((s: any) => s.key === "ui_config")?.value;
      if (raw) { try { setConfig(JSON.parse(raw)); } catch {} }
    }).catch(() => {});
  }, []);

  // Load file tree
  useEffect(() => {
    apiFetch("/admin/files")
      .then(r => r.json())
      .then(d => setFileTree(d.tree || []))
      .catch(() => {})
      .finally(() => setFileTreeLoading(false));
  }, []);

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages]);

  // Load file content when selected
  const handleSelectFile = useCallback(async (node: FileNode) => {
    if (node.type !== "file") return;
    setSelectedFile(node);
    setMainTab("code");
    setFileLoading(true);
    setIsDirty(false);
    try {
      const r = await apiFetch(`/admin/files/content?path=${encodeURIComponent(node.path)}`);
      const d = await r.json();
      setFileContent(d.content || "");
      setEditorValue(d.content || "");
    } catch {
      setFileContent("// Failed to load file");
      setEditorValue("// Failed to load file");
    } finally {
      setFileLoading(false);
    }
  }, []);

  // Save file
  const handleSaveFile = useCallback(async () => {
    if (!selectedFile) return;
    setFileSaving(true);
    try {
      await apiFetch("/admin/files/write", {
        method: "POST",
        body: JSON.stringify({ path: selectedFile.path, content: editorValue }),
      });
      setFileContent(editorValue);
      setIsDirty(false);
      setFileSaved(true);
      setTimeout(() => setFileSaved(false), 2000);
    } catch {} finally {
      setFileSaving(false);
    }
  }, [selectedFile, editorValue]);

  // Save UI config
  const handleSaveConfig = useCallback(async () => {
    setSaving(true);
    try {
      await updateSetting("ui_config", JSON.stringify(config));
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch {} finally {
      setSaving(false);
    }
  }, [config]);

  // Send AI message
  const sendMessage = useCallback(async () => {
    const msg = chatInput.trim();
    if (!msg || chatLoading) return;
    setChatInput("");
    const userMsg: ChatMessage = { role: "user", content: msg };
    const pendingMsg: ChatMessage = { role: "assistant", content: "", pending: true };
    setChatMessages(prev => [...prev, userMsg, pendingMsg]);
    setChatLoading(true);

    try {
      const history = [...chatMessages, userMsg].map(m => ({ role: m.role, content: m.content }));
      const body: any = { messages: history };
      if (selectedFile && fileContent) {
        body.fileContext = { path: selectedFile.path, content: fileContent };
      }
      const res = await apiFetch("/admin/ai/chat", {
        method: "POST", body: JSON.stringify(body),
      });
      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let full = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const text = decoder.decode(value, { stream: true });
        for (const line of text.split("\n")) {
          if (!line.startsWith("data: ")) continue;
          try {
            const d = JSON.parse(line.slice(6));
            if (d.content) { full += d.content; setChatMessages(prev => { const a = [...prev]; a[a.length - 1] = { role: "assistant", content: full }; return a; }); }
            if (d.done) { setChatMessages(prev => { const a = [...prev]; a[a.length - 1] = { role: "assistant", content: full }; return a; }); }
          } catch {}
        }
      }
    } catch (err: any) {
      setChatMessages(prev => { const a = [...prev]; a[a.length - 1] = { role: "assistant", content: `Error: ${err.message}` }; return a; });
    } finally {
      setChatLoading(false);
    }
  }, [chatInput, chatMessages, chatLoading, selectedFile, fileContent]);

  // Apply AI code to editor
  const handleApplyCode = useCallback((code: string) => {
    if (!selectedFile) return;
    setEditorValue(code);
    setIsDirty(true);
  }, [selectedFile]);

  // Refresh preview
  const refreshPreview = () => {
    if (previewRef.current) {
      previewRef.current.src = previewRef.current.src;
    }
  };

  const patchConfig = (patch: Partial<UIConfig>) => setConfig(prev => ({ ...prev, ...patch }));

  const svifyUrl = `${window.location.origin}/svify/`;

  return (
    <div className="h-full flex flex-col bg-[#0d1117] overflow-hidden" style={{ fontFamily: "var(--font-sans, Inter, sans-serif)" }}>

      {/* ── Top Bar ── */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-white/6 bg-[#161b22] flex-shrink-0">
        <div className="flex items-center gap-1.5 mr-2">
          <div className="w-6 h-6 rounded-md bg-gradient-to-br from-pink-500 to-violet-600 flex items-center justify-center">
            <Music2 className="w-3.5 h-3.5 text-white" />
          </div>
          <span className="text-sm font-semibold text-white">Svify Interface</span>
        </div>

        {/* Main tabs */}
        <div className="flex items-center gap-0.5 bg-white/4 rounded-lg p-0.5">
          <button onClick={() => setMainTab("code")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${mainTab === "code" ? "bg-white/10 text-white shadow-sm" : "text-slate-500 hover:text-slate-300"}`}>
            <Code2 className="w-3.5 h-3.5" /> Code
          </button>
          <button onClick={() => setMainTab("settings")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${mainTab === "settings" ? "bg-white/10 text-white shadow-sm" : "text-slate-500 hover:text-slate-300"}`}>
            <Settings2 className="w-3.5 h-3.5" /> UI Config
          </button>
        </div>

        <div className="flex-1" />

        {/* Right controls */}
        <div className="flex items-center gap-2">
          {/* Preview toggle */}
          <button onClick={() => setPreviewOpen(o => !o)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs transition-all ${previewOpen ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/20" : "bg-white/5 text-slate-500 hover:text-white border border-white/8"}`}>
            <Eye className="w-3.5 h-3.5" />
            {previewOpen ? "Preview On" : "Preview"}
          </button>

          {/* AI toggle */}
          <button onClick={() => setChatOpen(o => !o)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs transition-all ${chatOpen ? "bg-pink-500/15 text-pink-400 border border-pink-500/20" : "bg-white/5 text-slate-500 hover:text-white border border-white/8"}`}>
            <Bot className="w-3.5 h-3.5" />
            Agent
          </button>

          {/* Save button */}
          {mainTab === "settings" ? (
            <button onClick={handleSaveConfig} disabled={saving}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-pink-600 hover:bg-pink-500 text-white transition disabled:opacity-50">
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : saved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              {saved ? "Saved!" : "Save Config"}
            </button>
          ) : selectedFile && isDirty ? (
            <button onClick={handleSaveFile} disabled={fileSaving}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white transition disabled:opacity-50">
              {fileSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : fileSaved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              {fileSaved ? "Saved!" : "Save File"}
            </button>
          ) : null}
        </div>
      </div>

      {/* ── Body ── */}
      <div className="flex flex-1 overflow-hidden">

        {/* ── Left: File Library ── */}
        <div className={`flex flex-col border-r border-white/6 bg-[#161b22] transition-all flex-shrink-0 ${sidebarOpen ? "w-56" : "w-10"}`}>
          {/* Sidebar header */}
          <div className="flex items-center justify-between px-2 py-2 border-b border-white/6">
            {sidebarOpen && <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1">File Library</span>}
            <button onClick={() => setSidebarOpen(o => !o)}
              className="p-1.5 rounded-md hover:bg-white/8 text-slate-500 hover:text-white transition ml-auto">
              {sidebarOpen ? <ChevronLeft className="w-3.5 h-3.5" /> : <Folder className="w-3.5 h-3.5" />}
            </button>
          </div>

          {sidebarOpen && (
            <div className="flex-1 overflow-y-auto py-1 px-1">
              {fileTreeLoading ? (
                <div className="flex items-center gap-2 px-2 py-3 text-slate-600 text-xs">
                  <Loader2 className="w-3 h-3 animate-spin" /> Loading…
                </div>
              ) : fileTree.length === 0 ? (
                <p className="text-xs text-slate-600 px-3 py-2">No files found</p>
              ) : (
                <FileTree nodes={fileTree} selectedPath={selectedFile?.path ?? ""} onSelect={handleSelectFile} />
              )}
            </div>
          )}

          {!sidebarOpen && (
            <div className="flex flex-col items-center py-2 gap-1">
              <File className="w-4 h-4 text-slate-600" />
            </div>
          )}
        </div>

        {/* ── Center: Editor / Settings ── */}
        <div className="flex flex-col flex-1 overflow-hidden min-w-0">

          {/* Code Tab */}
          {mainTab === "code" && (
            <div className="flex flex-col flex-1 overflow-hidden">
              {/* File breadcrumb */}
              <div className="flex items-center gap-2 px-3 py-1.5 bg-[#161b22] border-b border-white/6 flex-shrink-0">
                {selectedFile ? (
                  <div className="flex items-center gap-1.5">
                    <File className="w-3.5 h-3.5 flex-shrink-0" style={{ color: getFileColor(selectedFile.name) }} />
                    <span className="text-xs text-slate-400 font-mono">{selectedFile.path}</span>
                    {isDirty && <span className="w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0" title="Unsaved changes" />}
                  </div>
                ) : (
                  <span className="text-xs text-slate-600 italic">Select a file from the library →</span>
                )}
                {selectedFile && (
                  <div className="ml-auto flex items-center gap-1">
                    <button onClick={() => { setEditorValue(fileContent); setIsDirty(false); }}
                      className="p-1 rounded hover:bg-white/8 text-slate-600 hover:text-slate-400 transition" title="Revert">
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>

              {/* Monaco editor */}
              <div className="flex-1 overflow-hidden">
                {fileLoading ? (
                  <div className="flex items-center justify-center h-full gap-2 text-slate-600">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading file…
                  </div>
                ) : selectedFile ? (
                  <Editor
                    height="100%"
                    language={getLang(selectedFile.path)}
                    value={editorValue}
                    onChange={v => { setEditorValue(v ?? ""); setIsDirty((v ?? "") !== fileContent); }}
                    theme="vs-dark"
                    options={{
                      fontSize: 13, fontFamily: "JetBrains Mono, Fira Code, monospace",
                      minimap: { enabled: false }, lineNumbers: "on",
                      scrollBeyondLastLine: false, wordWrap: "on",
                      renderWhitespace: "none", padding: { top: 12 },
                      smoothScrolling: true, cursorBlinking: "smooth",
                    }}
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center h-full gap-4 text-center">
                    <div className="w-14 h-14 rounded-2xl bg-white/4 flex items-center justify-center">
                      <Code2 className="w-7 h-7 text-slate-600" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-500">No file selected</p>
                      <p className="text-xs text-slate-700 mt-1">Choose a file from the File Library to start editing</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Settings Tab */}
          {mainTab === "settings" && (
            <div className="flex flex-col flex-1 overflow-hidden">
              {/* Settings sub-tabs */}
              <div className="flex items-center gap-0.5 px-3 py-2 border-b border-white/6 bg-[#161b22] flex-shrink-0 overflow-x-auto">
                {([
                  { id: "theme", icon: Palette, label: "Theme" },
                  { id: "features", icon: ToggleLeft, label: "Features" },
                  { id: "nav", icon: Layout, label: "Navigation" },
                  { id: "branding", icon: Type, label: "Branding" },
                  { id: "layout", icon: Layers, label: "Layout" },
                ] as const).map(tab => (
                  <button key={tab.id} onClick={() => setSettingsTab(tab.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap ${settingsTab === tab.id ? "bg-white/10 text-white" : "text-slate-500 hover:text-slate-300"}`}>
                    <tab.icon className="w-3.5 h-3.5" />{tab.label}
                  </button>
                ))}
              </div>

              <div className="flex-1 overflow-y-auto p-4">

                {/* Theme */}
                {settingsTab === "theme" && (
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-widest mb-3">Color Palette</p>
                    {(Object.entries(config.theme) as [keyof typeof config.theme, string][]).map(([key, val]) => (
                      <ColorRow key={key} label={key.replace(/([A-Z])/g, " $1").replace(/^./, s => s.toUpperCase())}
                        value={val} onChange={v => patchConfig({ theme: { ...config.theme, [key]: v } })} />
                    ))}
                  </div>
                )}

                {/* Features */}
                {settingsTab === "features" && (
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-widest mb-3">Feature Flags</p>
                    {(Object.entries(config.features) as [keyof typeof config.features, boolean][]).map(([key, val]) => (
                      <div key={key} className="flex items-center justify-between py-2.5 border-b border-white/4">
                        <span className="text-sm text-white capitalize">{key.replace(/([A-Z])/g, " $1")}</span>
                        <Toggle value={val} onChange={v => patchConfig({ features: { ...config.features, [key]: v } })} />
                      </div>
                    ))}
                  </div>
                )}

                {/* Navigation */}
                {settingsTab === "nav" && (
                  <div>
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-widest mb-3">Navigation Items</p>
                    <div className="space-y-2">
                      {config.navItems.map((item, idx) => (
                        <div key={item.id} className="p-3 rounded-xl bg-white/3 border border-white/6">
                          <div className="flex items-center gap-2 mb-2">
                            <input value={item.label} onChange={e => { const n = [...config.navItems]; n[idx] = { ...item, label: e.target.value }; patchConfig({ navItems: n }); }}
                              className="flex-1 bg-white/6 border border-white/10 text-white text-sm rounded px-2 py-1 outline-none focus:border-pink-500/50" />
                            <select value={item.icon}
                              onChange={e => { const n = [...config.navItems]; n[idx] = { ...item, icon: e.target.value }; patchConfig({ navItems: n }); }}
                              className="bg-white/6 border border-white/10 text-white text-xs rounded px-2 py-1 outline-none">
                              {ICON_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                            </select>
                            <Toggle value={item.enabled} onChange={v => { const n = [...config.navItems]; n[idx] = { ...item, enabled: v }; patchConfig({ navItems: n }); }} />
                          </div>
                          <div className="flex items-center gap-4 text-xs text-slate-500">
                            <label className="flex items-center gap-1.5 cursor-pointer">
                              <input type="checkbox" checked={item.desktopVisible}
                                onChange={e => { const n = [...config.navItems]; n[idx] = { ...item, desktopVisible: e.target.checked }; patchConfig({ navItems: n }); }}
                                className="accent-pink-500 rounded" />
                              Desktop
                            </label>
                            <label className="flex items-center gap-1.5 cursor-pointer">
                              <input type="checkbox" checked={item.mobileVisible}
                                onChange={e => { const n = [...config.navItems]; n[idx] = { ...item, mobileVisible: e.target.checked }; patchConfig({ navItems: n }); }}
                                className="accent-pink-500 rounded" />
                              Mobile
                            </label>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Branding */}
                {settingsTab === "branding" && (
                  <div className="space-y-4">
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-widest">Brand Settings</p>
                    {[
                      { label: "App Name", key: "appName" as const },
                      { label: "Tagline", key: "tagline" as const },
                    ].map(({ label, key }) => (
                      <div key={key}>
                        <p className="text-xs text-slate-400 mb-1">{label}</p>
                        <input value={config.branding[key]} onChange={e => patchConfig({ branding: { ...config.branding, [key]: e.target.value } })}
                          className="w-full bg-white/5 border border-white/10 text-white rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50" />
                      </div>
                    ))}
                    <div>
                      <p className="text-xs text-slate-400 mb-1">Primary Font</p>
                      <select value={config.branding.primaryFont} onChange={e => patchConfig({ branding: { ...config.branding, primaryFont: e.target.value } })}
                        className="w-full bg-white/5 border border-white/10 text-white rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50">
                        {FONT_OPTIONS.map(f => <option key={f} value={f}>{f}</option>)}
                      </select>
                    </div>
                  </div>
                )}

                {/* Layout */}
                {settingsTab === "layout" && (
                  <div className="space-y-4">
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-widest">Layout Options</p>
                    <div>
                      <p className="text-xs text-slate-400 mb-1">Sidebar Width</p>
                      <div className="flex gap-2">
                        {(["narrow", "normal", "wide"] as const).map(w => (
                          <button key={w} onClick={() => patchConfig({ layout: { ...config.layout, sidebarWidth: w } })}
                            className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all ${config.layout.sidebarWidth === w ? "bg-pink-600 text-white" : "bg-white/5 text-slate-400 hover:text-white"}`}>
                            {w.charAt(0).toUpperCase() + w.slice(1)}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="text-xs text-slate-400 mb-1">Player Position</p>
                      <div className="flex gap-2">
                        {(["bottom", "floating"] as const).map(p => (
                          <button key={p} onClick={() => patchConfig({ layout: { ...config.layout, playerPosition: p } })}
                            className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all ${config.layout.playerPosition === p ? "bg-pink-600 text-white" : "bg-white/5 text-slate-400 hover:text-white"}`}>
                            {p.charAt(0).toUpperCase() + p.slice(1)}
                          </button>
                        ))}
                      </div>
                    </div>
                    {[
                      { label: "Mobile Nav Labels", key: "mobileNavLabels" as const },
                      { label: "Compact Mode", key: "compactMode" as const },
                      { label: "Show Album Art", key: "showAlbumArt" as const },
                    ].map(({ label, key }) => (
                      <div key={key} className="flex items-center justify-between py-2 border-b border-white/4">
                        <span className="text-sm text-white">{label}</span>
                        <Toggle value={config.layout[key] as boolean} onChange={v => patchConfig({ layout: { ...config.layout, [key]: v } })} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* ── Right: Live Preview ── */}
        {previewOpen && (
          <div className={`flex flex-col border-l border-white/6 bg-[#161b22] flex-shrink-0 ${previewDevice === "phone" ? "w-80" : "w-[440px]"}`} style={{ minWidth: 280 }}>
            {/* Preview header */}
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-white/6 flex-shrink-0">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Live Preview</span>
              <div className="flex items-center gap-1.5">
                <button onClick={() => setPreviewDevice("phone")}
                  className={`p-1.5 rounded-md transition-all ${previewDevice === "phone" ? "bg-white/10 text-white" : "text-slate-600 hover:text-slate-400"}`} title="Phone">
                  <Smartphone className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => setPreviewDevice("desktop")}
                  className={`p-1.5 rounded-md transition-all ${previewDevice === "desktop" ? "bg-white/10 text-white" : "text-slate-600 hover:text-slate-400"}`} title="Desktop">
                  <Monitor className="w-3.5 h-3.5" />
                </button>
                <button onClick={refreshPreview} className="p-1.5 rounded-md text-slate-600 hover:text-slate-400 transition" title="Refresh">
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
                <a href={svifyUrl} target="_blank" rel="noopener noreferrer"
                  className="p-1.5 rounded-md text-slate-600 hover:text-slate-400 transition" title="Open in new tab">
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            {/* Iframe container */}
            <div className="flex-1 overflow-hidden flex items-center justify-center bg-[#0d1117] p-2">
              {previewDevice === "phone" ? (
                <div className="relative flex-shrink-0" style={{ width: 280, height: "calc(100% - 24px)" }}>
                  {/* Phone frame */}
                  <div className="absolute inset-0 rounded-[28px] border-2 border-white/15 overflow-hidden shadow-xl shadow-black/60 bg-black">
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 w-20 h-5 bg-black rounded-b-xl z-10 flex items-center justify-center">
                      <div className="w-12 h-1 bg-white/10 rounded-full" />
                    </div>
                    <iframe ref={previewRef} src={svifyUrl} className="w-full h-full border-0 mt-5"
                      title="Svify Mobile Preview" style={{ pointerEvents: "all" }} />
                  </div>
                </div>
              ) : (
                <div className="w-full h-full rounded-lg overflow-hidden border border-white/8 shadow-lg">
                  {/* Desktop browser chrome */}
                  <div className="h-6 bg-[#1e242c] border-b border-white/6 flex items-center px-2 gap-1.5 flex-shrink-0">
                    <div className="w-2 h-2 rounded-full bg-red-500/60" />
                    <div className="w-2 h-2 rounded-full bg-amber-500/60" />
                    <div className="w-2 h-2 rounded-full bg-emerald-500/60" />
                    <div className="flex-1 mx-2 h-3.5 bg-white/5 rounded-full flex items-center px-2">
                      <span className="text-[9px] text-slate-600 truncate">{svifyUrl}</span>
                    </div>
                  </div>
                  <iframe ref={previewRef} src={svifyUrl}
                    className="w-full border-0"
                    style={{ height: "calc(100% - 24px)" }}
                    title="Svify Desktop Preview" />
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── AI Agent Panel ── */}
      {chatOpen && (
        <div className="border-t border-white/6 bg-[#161b22] flex-shrink-0 flex flex-col" style={{ height: 320 }}>
          {/* Chat header */}
          <div className="flex items-center gap-2 px-4 py-2 border-b border-white/6 flex-shrink-0">
            <div className="w-5 h-5 rounded-full bg-gradient-to-br from-pink-500 to-violet-600 flex items-center justify-center">
              <Bot className="w-3 h-3 text-white" />
            </div>
            <span className="text-xs font-semibold text-white">Svify Agent</span>
            {selectedFile && (
              <span className="text-[10px] text-slate-600 flex items-center gap-1">
                <span>·</span>
                <File className="w-3 h-3" style={{ color: getFileColor(selectedFile.name) }} />
                {selectedFile.name}
              </span>
            )}
            {!selectedFile && <span className="text-[10px] text-slate-600">· Select a file for code changes</span>}
            <div className="flex-1" />
            {chatMessages.length > 0 && (
              <button onClick={() => setChatMessages([])} className="text-[10px] text-slate-600 hover:text-slate-400 transition flex items-center gap-1">
                <RotateCcw className="w-3 h-3" /> Clear
              </button>
            )}
            <button onClick={() => setChatOpen(false)} className="p-1 rounded hover:bg-white/8 text-slate-600 hover:text-white transition">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-4 py-3">
            {chatMessages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full gap-3 text-center">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-pink-500/20 to-violet-600/20 border border-pink-500/10 flex items-center justify-center">
                  <Zap className="w-5 h-5 text-pink-400" />
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-400">Svify Agent ready</p>
                  <p className="text-xs text-slate-600 mt-1">Select a file to make code changes, or ask anything about the app</p>
                </div>
                <div className="flex flex-wrap gap-1.5 justify-center">
                  {[
                    "Change the primary color to blue",
                    "Add a dark mode toggle",
                    "Explain this component",
                    "Fix TypeScript errors",
                  ].map(s => (
                    <button key={s} onClick={() => setChatInput(s)}
                      className="px-2.5 py-1 rounded-full bg-white/4 hover:bg-white/8 border border-white/6 text-xs text-slate-400 hover:text-white transition">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                {chatMessages.map((msg, i) => (
                  <div key={i}>
                    {msg.pending ? (
                      <div className="mb-4">
                        <div className="flex items-center gap-2 mb-1.5">
                          <div className="w-5 h-5 rounded-full bg-gradient-to-br from-pink-500 to-violet-600 flex items-center justify-center">
                            <Bot className="w-3 h-3 text-white" />
                          </div>
                          <span className="text-xs text-slate-500 font-medium">Svify Agent</span>
                        </div>
                        <div className="ml-7">
                          {msg.content ? (
                            <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">{msg.content}<span className="animate-pulse">▋</span></p>
                          ) : (
                            <div className="flex items-center gap-1.5 text-slate-600">
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span className="text-xs">Thinking…</span>
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <AIMessage msg={msg} onApply={selectedFile ? handleApplyCode : undefined} />
                    )}
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>
            )}
          </div>

          {/* Input */}
          <div className="flex items-end gap-2 px-3 pb-3 pt-2 border-t border-white/6 flex-shrink-0">
            <textarea
              ref={chatInputRef}
              value={chatInput}
              onChange={e => setChatInput(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
              placeholder={selectedFile ? `Ask about ${selectedFile.name}…` : "Ask Svify Agent anything…"}
              rows={1}
              className="flex-1 bg-white/5 border border-white/10 text-white text-sm rounded-xl px-3 py-2 outline-none focus:border-pink-500/40 resize-none placeholder-slate-600 leading-relaxed"
              style={{ maxHeight: 80 }}
            />
            <button onClick={sendMessage} disabled={!chatInput.trim() || chatLoading}
              className="flex-shrink-0 w-9 h-9 rounded-xl bg-pink-600 hover:bg-pink-500 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition">
              {chatLoading ? <Loader2 className="w-4 h-4 text-white animate-spin" /> : <Send className="w-4 h-4 text-white" />}
            </button>
          </div>
        </div>
      )}

      {/* ── Status Bar ── */}
      <div className="flex items-center gap-3 px-3 py-1 bg-[#0d1117] border-t border-white/4 flex-shrink-0">
        <span className="text-[10px] text-slate-700 font-mono">Svify Admin</span>
        {selectedFile && (
          <>
            <span className="text-[10px] text-slate-700">·</span>
            <span className="text-[10px] text-slate-600 font-mono">{getLang(selectedFile.path)}</span>
            {isDirty && <span className="text-[10px] text-amber-600">● unsaved</span>}
          </>
        )}
        <div className="flex-1" />
        <div className="flex items-center gap-1.5">
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          <span className="text-[10px] text-slate-700">Live</span>
        </div>
      </div>
    </div>
  );
}
