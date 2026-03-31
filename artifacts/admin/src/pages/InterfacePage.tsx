import { useEffect, useState, useRef, useCallback } from "react";
import Editor from "@monaco-editor/react";
import { apiFetch, apiJSON, getToken } from "@/lib/api";
import {
  Monitor, Smartphone, Save, RefreshCw, Bot, Send, X, ChevronLeft, ChevronRight,
  Zap, Check, Loader2, Code2, RotateCcw, Copy, ExternalLink, Eye,
  Folder, FolderOpen, FileText, File, Image, Music, Video, Archive, Code,
  Upload, Trash2, Download, Plus, AlertTriangle, Database,
  Pencil, FileArchive, Maximize2, Minimize2, PackageOpen,
  FolderInput, FilePlus, FilePlus2, Search, Paperclip, XCircle,
  MoreHorizontal, FolderPlus, Settings2, GitBranch, ChevronDown,
} from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────

interface Entry {
  name: string; type: "file" | "dir"; size: number;
  sizeHuman: string; modified: string; ext: string;
}
interface DirListing { path: string; entries: Entry[]; breadcrumb: { name: string; path: string }[] }
interface ContextMenuState { x: number; y: number; entry: Entry; fullPath: string; parentPath: string }
interface ZipProgress {
  percent: number; processedBytes: number; totalBytes: number; bytesPerSec: number;
  currentFile: string; processedEntries: number; totalEntries: number;
  phase: "running" | "done" | "error"; archiveName: string;
  doneInfo?: { archiveName: string; size: number; sizeHuman: string; path: string };
  errorMsg?: string;
}
interface ChatMessage {
  role: "user" | "assistant"; content: string; pending?: boolean; attachments?: Attachment[];
}
interface Attachment {
  name: string; mimeType: string; data: string; isImage: boolean;
}

// ── File Icon System (Replit-style) ───────────────────────────────────────────

function FileIcon({ entry, size = 14 }: { entry: Entry; size?: number }) {
  const s = { width: size, height: size, flexShrink: 0 };
  if (entry.type === "dir") return <Folder style={s} className="text-[#9b9b9b]" />;
  const ext = entry.ext.toLowerCase();
  const name = entry.name.toLowerCase();

  // Exact name matches
  if (name === "package.json" || name === ".npmrc")
    return <span style={{ ...s, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <span className="text-[#cc3534] font-bold" style={{ fontSize: size - 4, lineHeight: 1 }}>npm</span>
    </span>;
  if (name === "pnpm-lock.yaml" || name === "pnpm-workspace.yaml")
    return <span style={{ ...s, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1, flexShrink: 0 }}>
      {["#f4932f","#4da9e4","#64c18f","#e96b7b"].map((c,i) => <span key={i} style={{ background: c, borderRadius: 1 }} />)}
    </span>;
  if (name === ".replit" || name === ".replitignore")
    return <span className="text-[#f5841f] font-bold" style={{ fontSize: size - 3, lineHeight: 1, flexShrink: 0 }}>✳</span>;
  if (name === "replit.md" || name === "readme.md")
    return <span className="bg-[#3b82f6] text-white rounded px-0.5" style={{ fontSize: size - 5, lineHeight: 1, fontWeight: 700, flexShrink: 0 }}>M↓</span>;
  if (name === ".gitignore" || name === ".gitattributes" || name === ".git")
    return <GitBranch style={s} className="text-[#f05033]" />;
  if (name === "tsconfig.json" || name === "tsconfig.base.json" || name.startsWith("tsconfig"))
    return <span className="rounded-full bg-[#f0941f] flex items-center justify-center" style={{ width: size, height: size, flexShrink: 0 }}>
      <span className="text-white font-bold" style={{ fontSize: size - 6 }}>TS</span>
    </span>;

  // Extension matches
  if ([".ts", ".tsx"].includes(ext))
    return <span className="rounded bg-[#3178c6] flex items-center justify-center" style={{ width: size, height: size, flexShrink: 0 }}>
      <span className="text-white font-bold" style={{ fontSize: size - 6 }}>ts</span>
    </span>;
  if ([".js", ".jsx", ".mjs", ".cjs"].includes(ext))
    return <span className="rounded bg-[#f7df1e] flex items-center justify-center" style={{ width: size, height: size, flexShrink: 0 }}>
      <span className="text-[#000] font-bold" style={{ fontSize: size - 6 }}>js</span>
    </span>;
  if (ext === ".json")
    return <span className="text-[#f0941f] font-mono font-bold" style={{ fontSize: size - 3, lineHeight: 1, flexShrink: 0 }}>{"{ }"}</span>;
  if (ext === ".css" || ext === ".scss" || ext === ".sass")
    return <span className="rounded bg-[#264de4] flex items-center justify-center" style={{ width: size, height: size, flexShrink: 0 }}>
      <span className="text-white font-bold" style={{ fontSize: size - 6 }}>CS</span>
    </span>;
  if (ext === ".html" || ext === ".htm")
    return <Code style={s} className="text-[#e34c26]" />;
  if (ext === ".md" || ext === ".mdx")
    return <span className="bg-[#3b82f6] text-white rounded px-0.5" style={{ fontSize: size - 5, lineHeight: 1, fontWeight: 700, flexShrink: 0 }}>M↓</span>;
  if (ext === ".sql")
    return <Database style={s} className="text-[#4a90d9]" />;
  if (ext === ".db" || ext === ".sqlite")
    return <Database style={s} className="text-[#8a8a8a]" />;
  if (ext === ".zip" || ext === ".gz" || ext === ".tar" || ext === ".rar" || ext === ".7z")
    return <FileArchive style={s} className="text-[#e5c07b]" />;
  if ([".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg", ".ico"].includes(ext))
    return <Image style={s} className="text-[#56b6c2]" />;
  if ([".mp3", ".wav", ".flac", ".ogg", ".m4a"].includes(ext))
    return <Music style={s} className="text-[#c678dd]" />;
  if ([".mp4", ".webm", ".mov", ".avi"].includes(ext))
    return <Video style={s} className="text-[#e06c75]" />;
  if ([".yaml", ".yml"].includes(ext))
    return <Settings2 style={s} className="text-[#61afef]" />;
  if ([".toml", ".ini", ".cfg", ".conf"].includes(ext))
    return <Settings2 style={s} className="text-[#abb2bf]" />;
  if ([".sh", ".bash", ".zsh"].includes(ext))
    return <span className="text-[#98c379] font-bold" style={{ fontSize: size - 3, lineHeight: 1, flexShrink: 0 }}>$_</span>;
  if (ext === ".py")
    return <span className="rounded bg-[#3572a5] flex items-center justify-center" style={{ width: size, height: size, flexShrink: 0 }}>
      <span className="text-white font-bold" style={{ fontSize: size - 7 }}>py</span>
    </span>;
  if (ext === ".go")
    return <span className="rounded bg-[#00acd7] flex items-center justify-center" style={{ width: size, height: size, flexShrink: 0 }}>
      <span className="text-white font-bold" style={{ fontSize: size - 7 }}>go</span>
    </span>;
  if (ext === ".rs")
    return <span className="rounded bg-[#dea584] flex items-center justify-center" style={{ width: size, height: size, flexShrink: 0 }}>
      <span className="text-white font-bold" style={{ fontSize: size - 7 }}>rs</span>
    </span>;
  if ([".txt", ".log", ".csv"].includes(ext))
    return <FileText style={s} className="text-[#abb2bf]" />;

  return <File style={s} className="text-[#6b7280]" />;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const LANG_MAP: Record<string, string> = {
  ".js": "javascript", ".jsx": "javascript", ".ts": "typescript", ".tsx": "typescript",
  ".json": "json", ".html": "html", ".css": "css", ".scss": "scss",
  ".py": "python", ".go": "go", ".rs": "rust", ".java": "java", ".c": "c", ".cpp": "cpp",
  ".yaml": "yaml", ".yml": "yaml", ".toml": "toml", ".xml": "xml",
  ".sh": "shell", ".bash": "shell", ".sql": "sql",
  ".md": "markdown", ".ini": "ini", ".csv": "plaintext", ".txt": "plaintext",
};
const monacoLang = (ext: string) => LANG_MAP[ext.toLowerCase()] || "plaintext";

const isTextFile = (ext: string) => [
  ".txt", ".md", ".log", ".json", ".yaml", ".yml", ".toml", ".env",
  ".ts", ".tsx", ".js", ".jsx", ".py", ".go", ".rs", ".css", ".html",
  ".xml", ".sh", ".bash", ".sql", ".csv", ".ini", ".conf", ".cfg",
  ".scss", ".c", ".cpp", ".java", ".rb", ".php", ".swift", ".kt",
].includes(ext.toLowerCase());

const isImageFile = (ext: string) => [".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg", ".ico"].includes(ext.toLowerCase());

// Section grouping for workspace root (Replit-style)
const PACKAGER_NAMES = new Set(["node_modules", "package.json", "package-lock.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", "yarn.lock", ".npmrc"]);
const CONFIG_NAMES = new Set([".replit", ".replitignore", ".gitignore", ".gitattributes", ".git", ".env", ".env.example"]);

// ── AI Message Renderer ───────────────────────────────────────────────────────

function AIMessage({ msg, onApply }: { msg: ChatMessage; onApply?: (code: string) => void }) {
  const [copied, setCopied] = useState(false);
  if (msg.role === "user") {
    return (
      <div className="flex justify-end mb-3">
        <div className="max-w-[85%]">
          {msg.attachments && msg.attachments.length > 0 && (
            <div className="flex flex-wrap gap-1.5 justify-end mb-1.5">
              {msg.attachments.map((a, i) => a.isImage ? (
                <img key={i} src={`data:${a.mimeType};base64,${a.data}`} alt={a.name}
                  className="w-16 h-16 rounded-lg object-cover border border-white/10" />
              ) : (
                <div key={i} className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white/8 border border-white/10 text-xs text-slate-400">
                  <File className="w-3 h-3" />{a.name}
                </div>
              ))}
            </div>
          )}
          <div className="px-3.5 py-2.5 rounded-2xl rounded-br-md bg-pink-600/20 border border-pink-500/20 text-sm text-white leading-relaxed">
            {msg.content}
          </div>
        </div>
      </div>
    );
  }

  const parts: { type: "text" | "code"; content: string; lang?: string }[] = [];
  const re = /```(\w+)?\n?([\s\S]*?)```/g;
  let last = 0, m;
  while ((m = re.exec(msg.content)) !== null) {
    if (m.index > last) parts.push({ type: "text", content: msg.content.slice(last, m.index) });
    parts.push({ type: "code", content: m[2].trim(), lang: m[1] || "text" });
    last = m.index + m[0].length;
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
        {parts.map((p, i) => p.type === "text" ? (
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
            <pre className="p-3 text-xs text-slate-200 font-mono overflow-x-auto bg-[#0d1117] max-h-56" style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
              <code>{p.content}</code>
            </pre>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Constants ─────────────────────────────────────────────────────────────────

const PROJECT_ROOTS = [
  { label: "Svify", path: "/artifacts/svify", color: "text-pink-400", previewApp: "svify" as const },
  { label: "Admin", path: "/artifacts/admin/src", color: "text-violet-400", previewApp: "admin" as const },
  { label: "API",   path: "/artifacts/api-server/src", color: "text-emerald-400", previewApp: null },
  { label: "Root",  path: "/", color: "text-slate-400", previewApp: null },
];
const DEFAULT_PATH = "/artifacts/svify";

// ── Main Component ────────────────────────────────────────────────────────────

export default function InterfacePage() {

  // ── File Tree state ───────────────────────────────────────────────────────
  const [treeRoot, setTreeRoot] = useState(DEFAULT_PATH);
  const [dirCache, setDirCache] = useState<Map<string, Entry[]>>(new Map());
  // Initialize with DEFAULT_PATH so the loading spinner shows immediately on first render
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(new Set([DEFAULT_PATH]));
  const [loadingPaths, setLoadingPaths] = useState<Set<string>>(new Set([DEFAULT_PATH]));
  const [activeDir, setActiveDir] = useState(DEFAULT_PATH);

  // ── File ops state ────────────────────────────────────────────────────────
  const [fmMsg, setFmMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ path: string; name: string } | null>(null);
  const [mkdirMode, setMkdirMode] = useState(false);
  const [mkdirName, setMkdirName] = useState("");
  const [renameTarget, setRenameTarget] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState("");
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [zipping, setZipping] = useState(false);
  const [unzipping, setUnzipping] = useState<string | null>(null);
  const [zipProgress, setZipProgress] = useState<ZipProgress | null>(null);
  const [newFileOpen, setNewFileOpen] = useState(false);
  const [newFileName, setNewFileName] = useState("untitled.tsx");
  const [newFileContent, setNewFileContent] = useState("");
  const [newFileSaving, setNewFileSaving] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveItems, setMoveItemsState] = useState<string[]>([]);
  const [moveDestination, setMoveDestination] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocus, setSearchFocus] = useState(false);
  const [overflowMenuOpen, setOverflowMenuOpen] = useState(false);

  const abortZipRef = useRef<AbortController | null>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const overflowMenuRef = useRef<HTMLDivElement>(null);

  // ── Code Editor state ─────────────────────────────────────────────────────
  const [editorEntry, setEditorEntry] = useState<Entry | null>(null);
  const [editorPath, setEditorPath] = useState("");
  const [editorContent, setEditorContent] = useState("");
  const [editorLive, setEditorLive] = useState("");
  const [editorLoading, setEditorLoading] = useState(false);
  const [editorDirty, setEditorDirty] = useState(false);
  const [editorSaving, setEditorSaving] = useState(false);
  const [editorSaved, setEditorSaved] = useState(false);
  const [editorFullscreen, setEditorFullscreen] = useState(false);

  // ── Layout ────────────────────────────────────────────────────────────────
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "phone">("desktop");
  const [previewApp, setPreviewApp] = useState<"svify" | "admin">("svify");
  const [previewOpen, setPreviewOpen] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [chatOpen, setChatOpen] = useState(false);

  // ── AI Chat state ─────────────────────────────────────────────────────────
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [pendingAttachments, setPendingAttachments] = useState<Attachment[]>([]);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);
  const previewIframeRef = useRef<HTMLIFrameElement>(null);

  // ── Flash ──────────────────────────────────────────────────────────────────
  const flash = (text: string, type: "success" | "error" = "success") => {
    setFmMsg({ text, type });
    setTimeout(() => setFmMsg(null), 4000);
  };

  // ── Dismiss menus on outside click ───────────────────────────────────────
  useEffect(() => {
    const h = (e: MouseEvent) => {
      setContextMenu(null);
      if (overflowMenuRef.current && !overflowMenuRef.current.contains(e.target as Node)) {
        setOverflowMenuOpen(false);
      }
    };
    window.addEventListener("click", h);
    return () => window.removeEventListener("click", h);
  }, []);

  // ── Tree logic ────────────────────────────────────────────────────────────

  const loadTreeDir = useCallback(async (path: string): Promise<Entry[]> => {
    setLoadingPaths(prev => { const s = new Set(prev); s.add(path); return s; });
    try {
      const data: DirListing = await apiJSON(`/admin/files?path=${encodeURIComponent(path)}`);
      setDirCache(prev => new Map(prev).set(path, data.entries));
      return data.entries;
    } catch (e: any) {
      flash(e.message ?? "Failed to load directory", "error");
      // Still mark it as having been attempted (empty array) so we don't loop
      setDirCache(prev => { const m = new Map(prev); if (!m.has(path)) m.set(path, []); return m; });
      return [];
    } finally {
      setLoadingPaths(prev => { const s = new Set(prev); s.delete(path); return s; });
    }
  }, []);

  const toggleFolder = useCallback(async (path: string) => {
    if (expandedPaths.has(path)) {
      setExpandedPaths(prev => { const s = new Set(prev); s.delete(path); return s; });
    } else {
      setExpandedPaths(prev => new Set(prev).add(path));
      if (!dirCache.has(path)) {
        await loadTreeDir(path);
      }
    }
  }, [expandedPaths, dirCache, loadTreeDir]);

  const refreshDir = async (path: string) => {
    setDirCache(prev => { const m = new Map(prev); m.delete(path); return m; });
    await loadTreeDir(path);
  };

  const changeRoot = async (newRoot: string) => {
    setTreeRoot(newRoot);
    setActiveDir(newRoot);
    setExpandedPaths(new Set([newRoot]));
    setDirCache(new Map());
    setSearchQuery("");
    setLoadingPaths(new Set([newRoot]));
    await loadTreeDir(newRoot);
  };

  // Initial load
  useEffect(() => { loadTreeDir(DEFAULT_PATH); }, []);

  // ── File ops ──────────────────────────────────────────────────────────────

  const openFile = async (entry: Entry, fullPath: string) => {
    if (!isTextFile(entry.ext) && !isImageFile(entry.ext)) {
      flash("This file type cannot be previewed.", "error"); return;
    }
    setEditorEntry(entry);
    setEditorPath(fullPath);
    setEditorDirty(false);
    setEditorContent(""); setEditorLive("");
    if (isTextFile(entry.ext)) {
      setEditorLoading(true);
      try {
        const r = await apiJSON(`/admin/files/read?path=${encodeURIComponent(fullPath)}`);
        setEditorContent(r.content); setEditorLive(r.content);
      } catch (e: any) { setEditorContent(`// Error loading file: ${e.message}`); }
      finally { setEditorLoading(false); }
    }
  };

  const saveEditor = async () => {
    if (!editorEntry) return;
    setEditorSaving(true);
    try {
      await apiJSON(`/admin/files/write`, { method: "POST", body: JSON.stringify({ path: editorPath, content: editorLive }) });
      setEditorContent(editorLive);
      setEditorDirty(false);
      setEditorSaved(true);
      setTimeout(() => setEditorSaved(false), 2000);
    } catch (e: any) { flash(e.message, "error"); }
    finally { setEditorSaving(false); }
  };

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === "s" && editorEntry) { e.preventDefault(); saveEditor(); } };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [editorEntry, editorLive]);

  const downloadFile = (name: string, fullPath: string) => {
    const token = getToken();
    fetch(`/api/admin/files/download?path=${encodeURIComponent(fullPath)}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.blob()).then(blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a"); a.href = url; a.download = name; a.click();
        URL.revokeObjectURL(url);
      }).catch(e => flash(e.message, "error"));
  };

  const handleUpload = async (files: FileList | null) => {
    if (!files || !files.length) return;
    setUploading(true);
    let ok = 0;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setUploadProgress(`Uploading ${file.name} (${i + 1}/${files.length})…`);
      const form = new FormData(); form.append("file", file); form.append("path", activeDir);
      try {
        const token = getToken();
        const res = await fetch("/api/admin/files/upload", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
        if (!res.ok) throw new Error(await res.text());
        ok++;
      } catch (e: any) { flash(`Failed: ${e.message}`, "error"); }
    }
    setUploading(false); setUploadProgress("");
    if (ok > 0) { flash(`Uploaded ${ok} file${ok > 1 ? "s" : ""}`); }
    await refreshDir(activeDir);
    setExpandedPaths(prev => new Set(prev).add(activeDir));
  };

  const handleDrop = (e: React.DragEvent) => { e.preventDefault(); handleUpload(e.dataTransfer.files); };

  const deleteEntry = async (fullPath: string, name: string) => {
    try {
      await apiJSON(`/admin/files?path=${encodeURIComponent(fullPath)}`, { method: "DELETE" });
      flash(`Deleted "${name}"`);
      setDeleteTarget(null);
      if (editorPath === fullPath) setEditorEntry(null);
      const parentPath = fullPath.substring(0, fullPath.lastIndexOf("/")) || "/";
      await refreshDir(parentPath);
      setExpandedPaths(prev => { const s = new Set(prev); s.delete(fullPath); return s; });
    } catch (e: any) { flash(e.message, "error"); }
  };

  const mkdir = async () => {
    if (!mkdirName.trim()) return;
    try {
      await apiJSON(`/admin/files/mkdir`, { method: "POST", body: JSON.stringify({ path: activeDir, name: mkdirName.trim() }) });
      flash(`Created "${mkdirName}"`);
      setMkdirMode(false); setMkdirName("");
      await refreshDir(activeDir);
      setExpandedPaths(prev => new Set(prev).add(activeDir));
    } catch (e: any) { flash(e.message, "error"); }
  };

  const rename = async () => {
    if (!renameTarget || !renameValue.trim()) return;
    const parentPath = renameTarget.substring(0, renameTarget.lastIndexOf("/")) || "/";
    try {
      await apiJSON(`/admin/files/rename`, { method: "POST", body: JSON.stringify({ path: renameTarget, newName: renameValue.trim() }) });
      flash(`Renamed`);
      setRenameTarget(null); setRenameValue("");
      await refreshDir(parentPath);
    } catch (e: any) { flash(e.message, "error"); }
  };

  const confirmMove = async () => {
    if (!moveDestination.trim() || !moveItems.length) return;
    let ok = 0;
    for (const fullPath of moveItems) {
      try { await apiJSON(`/admin/files/move`, { method: "POST", body: JSON.stringify({ path: fullPath, destDir: moveDestination.trim() }) }); ok++; }
      catch (e: any) { flash(`Failed: ${e.message}`, "error"); }
    }
    if (ok > 0) flash(`Moved ${ok} item(s)`);
    setMoveOpen(false); setMoveItemsState([]);
    const parentPaths = new Set(moveItems.map(p => p.substring(0, p.lastIndexOf("/")) || "/"));
    parentPaths.add(moveDestination.trim());
    for (const p of parentPaths) {
      if (expandedPaths.has(p) || dirCache.has(p)) await refreshDir(p);
    }
  };

  const createNewFile = async () => {
    if (!newFileName.trim()) return;
    setNewFileSaving(true);
    const fullPath = `${activeDir}/${newFileName.trim()}`.replace("//", "/");
    try {
      await apiJSON(`/admin/files/write`, { method: "POST", body: JSON.stringify({ path: fullPath, content: newFileContent }) });
      flash(`Created "${newFileName}"`);
      setNewFileOpen(false); setNewFileName("untitled.tsx"); setNewFileContent("");
      await refreshDir(activeDir);
      setExpandedPaths(prev => new Set(prev).add(activeDir));
    } catch (e: any) { flash(e.message, "error"); }
    finally { setNewFileSaving(false); }
  };

  const unzip = async (fullPath: string, name: string) => {
    setUnzipping(fullPath);
    try {
      const r = await apiJSON(`/admin/files/unzip`, { method: "POST", body: JSON.stringify({ path: fullPath }) });
      flash(`Extracted ${r.entries} file(s) to ${r.extractedTo}`);
      const parentPath = fullPath.substring(0, fullPath.lastIndexOf("/")) || "/";
      await refreshDir(parentPath);
    } catch (e: any) { flash(e.message, "error"); }
    finally { setUnzipping(null); }
  };

  const zipCompress = async (filePaths: string[], archiveName = "archive.zip", destDir: string) => {
    const safeName = archiveName.replace(/\.zip$/i, "") + ".zip";
    const ctrl = new AbortController(); abortZipRef.current = ctrl;
    setZipping(true);
    setZipProgress({ percent: 0, processedBytes: 0, totalBytes: 0, bytesPerSec: 0, currentFile: "", processedEntries: 0, totalEntries: 0, phase: "running", archiveName: safeName });
    try {
      const token = getToken();
      const res = await fetch("/api/admin/files/zip", {
        method: "POST", signal: ctrl.signal,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ paths: filePaths, archiveName: safeName, destDir }),
      });
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({}))).error || `HTTP ${res.status}`);
      const reader = res.body.getReader(); const decoder = new TextDecoder(); let buf = "";
      while (true) {
        const { done, value } = await reader.read(); if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n"); buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const ev = JSON.parse(line);
            if (ev.type === "start") setZipProgress(p => p ? { ...p, totalEntries: ev.totalEntries, totalBytes: ev.totalBytes } : p);
            else if (ev.type === "progress") setZipProgress(p => p ? { ...p, percent: ev.percent, processedBytes: ev.processedBytes, totalBytes: ev.totalBytes, bytesPerSec: ev.bytesPerSec, currentFile: ev.currentFile, processedEntries: ev.processedEntries, totalEntries: ev.totalEntries } : p);
            else if (ev.type === "done") { setZipProgress(p => p ? { ...p, percent: 100, phase: "done", doneInfo: { archiveName: ev.archiveName, size: ev.size, sizeHuman: ev.sizeHuman, path: ev.path } } : p); refreshDir(destDir); }
            else if (ev.type === "error") setZipProgress(p => p ? { ...p, phase: "error", errorMsg: ev.message } : p);
          } catch {}
        }
      }
    } catch (e: any) {
      setZipProgress(p => p ? { ...p, phase: "error", errorMsg: e.name === "AbortError" ? "Cancelled" : e.message } : p);
    } finally { setZipping(false); abortZipRef.current = null; }
  };

  // ── AI Chat ───────────────────────────────────────────────────────────────

  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [chatMessages]);

  const handleAttachFiles = async (files: FileList | null) => {
    if (!files) return;
    const atts: Attachment[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const ext = "." + file.name.split(".").pop()!.toLowerCase();
      const isImg = isImageFile(ext);
      await new Promise<void>(resolve => {
        const reader = new FileReader();
        if (isImg) {
          reader.onload = () => { const b64 = (reader.result as string).split(",")[1]; atts.push({ name: file.name, mimeType: file.type || "image/png", data: b64, isImage: true }); resolve(); };
          reader.readAsDataURL(file);
        } else {
          reader.onload = () => { atts.push({ name: file.name, mimeType: "text/plain", data: reader.result as string, isImage: false }); resolve(); };
          reader.readAsText(file);
        }
      });
    }
    setPendingAttachments(prev => [...prev, ...atts]);
  };

  const sendMessage = useCallback(async () => {
    const msg = chatInput.trim();
    if ((!msg && pendingAttachments.length === 0) || chatLoading) return;
    const atts = [...pendingAttachments];
    setChatInput(""); setPendingAttachments([]);
    const userMsg: ChatMessage = { role: "user", content: msg, attachments: atts.length ? atts : undefined };
    setChatMessages(prev => [...prev, userMsg, { role: "assistant", content: "", pending: true }]);
    setChatLoading(true);
    try {
      const history = [...chatMessages, userMsg].map(m => ({ role: m.role, content: m.content }));
      const body: any = { messages: history };
      if (editorEntry && editorContent) body.fileContext = { path: editorPath, content: editorContent };
      if (atts.length > 0) body.attachments = atts.map(a => ({ name: a.name, mimeType: a.mimeType, data: a.data, isImage: a.isImage }));
      const res = await apiFetch("/admin/ai/chat", { method: "POST", body: JSON.stringify(body) });
      const reader = res.body!.getReader(); const decoder = new TextDecoder(); let full = "";
      while (true) {
        const { done, value } = await reader.read(); if (done) break;
        for (const line of decoder.decode(value, { stream: true }).split("\n")) {
          if (!line.startsWith("data: ")) continue;
          try {
            const d = JSON.parse(line.slice(6));
            if (d.content) { full += d.content; setChatMessages(prev => { const a = [...prev]; a[a.length - 1] = { role: "assistant", content: full }; return a; }); }
          } catch {}
        }
      }
    } catch (err: any) {
      setChatMessages(prev => { const a = [...prev]; a[a.length - 1] = { role: "assistant", content: `Error: ${err.message}` }; return a; });
    } finally { setChatLoading(false); }
  }, [chatInput, chatMessages, chatLoading, pendingAttachments, editorEntry, editorContent, editorPath]);

  const handleApplyCode = (code: string) => { if (!editorEntry) return; setEditorLive(code); setEditorDirty(true); };

  // ── Tree renderer ─────────────────────────────────────────────────────────

  const renderTree = (parentPath: string, depth: number, inSection = false): React.ReactNode => {
    const allEntries = dirCache.get(parentPath) ?? [];

    // Sort: dirs first, then alpha
    const sorted = [...allEntries].sort((a, b) => {
      if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
    });

    // Filter by search
    const filtered = searchQuery.trim()
      ? sorted.filter(e => e.name.toLowerCase().includes(searchQuery.toLowerCase()))
      : sorted;

    if (filtered.length === 0 && !loadingPaths.has(parentPath) && depth === 0 && !inSection) {
      return (
        <div className="flex flex-col items-center justify-center py-10 gap-2 select-none">
          <FilePlus2 className="w-5 h-5 text-[#3d3d3d]" />
          <span className="text-[12px] text-[#4d4d4d]">{searchQuery ? "No matching files" : "Empty — drop files here"}</span>
        </div>
      );
    }

    // At workspace root, group into sections (Replit-style)
    const isRoot = parentPath === "/" && depth === 0 && !searchQuery.trim();
    if (isRoot) {
      const main = filtered.filter(e => !PACKAGER_NAMES.has(e.name) && !CONFIG_NAMES.has(e.name));
      const packager = filtered.filter(e => PACKAGER_NAMES.has(e.name));
      const config = filtered.filter(e => CONFIG_NAMES.has(e.name));
      return (
        <>
          {renderRows(main, parentPath, depth)}
          {packager.length > 0 && (
            <>
              <div className="px-3 pt-3 pb-1 text-[11px] font-medium text-[#555] select-none">Packager files</div>
              {renderRows(packager, parentPath, depth)}
            </>
          )}
          {config.length > 0 && (
            <>
              <div className="px-3 pt-3 pb-1 text-[11px] font-medium text-[#555] select-none">Config files</div>
              {renderRows(config, parentPath, depth)}
            </>
          )}
        </>
      );
    }

    return renderRows(filtered, parentPath, depth);
  };

  const renderRows = (entries: Entry[], parentPath: string, depth: number): React.ReactNode => {
    return entries.map(entry => {
      const fullPath = parentPath === "/" ? `/${entry.name}` : `${parentPath}/${entry.name}`;
      const isExpanded = expandedPaths.has(fullPath);
      const isLoading = loadingPaths.has(fullPath);
      const isActive = editorPath === fullPath;
      const isRenaming = renameTarget === fullPath;
      const pl = 12 + depth * 16; // base indent + per-level

      if (entry.type === "dir") {
        return (
          <div key={fullPath}>
            <div
              className={`flex items-center h-[30px] cursor-pointer select-none group/row relative transition-all ${isActive ? "bg-white/5" : "hover:bg-white/[0.04]"}`}
              style={{ paddingLeft: pl }}
              onClick={() => { setActiveDir(fullPath); toggleFolder(fullPath); }}
              onContextMenu={e => { e.preventDefault(); e.stopPropagation(); setActiveDir(fullPath); setContextMenu({ x: e.clientX, y: e.clientY, entry, fullPath, parentPath }); }}
            >
              {/* Chevron */}
              <div className="w-3.5 h-3.5 flex items-center justify-center flex-shrink-0 mr-1">
                {isLoading
                  ? <Loader2 className="w-3 h-3 text-[#555] animate-spin" />
                  : <ChevronRight className={`w-3 h-3 text-[#666] transition-transform duration-100 ${isExpanded ? "rotate-90" : ""}`} />
                }
              </div>
              {/* Icon */}
              <span className="mr-1.5 flex-shrink-0">
                {isExpanded
                  ? <FolderOpen style={{ width: 14, height: 14, flexShrink: 0 }} className="text-[#9b9b9b]" />
                  : <Folder style={{ width: 14, height: 14, flexShrink: 0 }} className="text-[#9b9b9b]" />
                }
              </span>
              {/* Name or rename input */}
              {isRenaming ? (
                <input autoFocus type="text" value={renameValue}
                  onClick={e => e.stopPropagation()}
                  onChange={e => setRenameValue(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter") rename(); if (e.key === "Escape") setRenameTarget(null); }}
                  onBlur={() => { if (renameValue.trim()) rename(); else setRenameTarget(null); }}
                  className="flex-1 bg-[#2d2d2d] border border-blue-500/60 text-white rounded px-1.5 py-0 text-[13px] outline-none min-w-0 mr-2"
                />
              ) : (
                <>
                  <span className="text-[13px] text-[#ccc] truncate flex-1 leading-none">{entry.name}</span>
                  {/* Hover actions */}
                  <div className="hidden group-hover/row:flex items-center gap-0 ml-auto pr-1.5 flex-shrink-0">
                    <button onClick={e => { e.stopPropagation(); setActiveDir(fullPath); setNewFileName(""); setNewFileOpen(true); }}
                      className="w-6 h-6 rounded flex items-center justify-center text-[#666] hover:text-[#ccc] hover:bg-white/8 transition-colors" title="New file">
                      <FilePlus className="w-3 h-3" />
                    </button>
                    <button onClick={e => { e.stopPropagation(); setActiveDir(fullPath); setMkdirName(""); setMkdirMode(true); }}
                      className="w-6 h-6 rounded flex items-center justify-center text-[#666] hover:text-[#ccc] hover:bg-white/8 transition-colors" title="New folder">
                      <Plus className="w-3 h-3" />
                    </button>
                    <button onClick={e => { e.stopPropagation(); setRenameTarget(fullPath); setRenameValue(entry.name); }}
                      className="w-6 h-6 rounded flex items-center justify-center text-[#666] hover:text-[#ccc] hover:bg-white/8 transition-colors" title="Rename">
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button onClick={e => { e.stopPropagation(); setDeleteTarget({ path: fullPath, name: entry.name }); }}
                      className="w-6 h-6 rounded flex items-center justify-center text-[#666] hover:text-[#f87171] hover:bg-red-500/10 transition-colors" title="Delete">
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </>
              )}
            </div>
            {/* Children */}
            {isExpanded && (
              <div>
                {loadingPaths.has(fullPath) && !dirCache.has(fullPath) && (
                  <div className="flex items-center gap-1.5 text-[#555] text-[11px] h-7" style={{ paddingLeft: pl + 30 }}>
                    <Loader2 className="w-3 h-3 animate-spin" /> Loading…
                  </div>
                )}
                {renderTree(fullPath, depth + 1)}
              </div>
            )}
          </div>
        );
      }

      // File row
      return (
        <div
          key={fullPath}
          className={`flex items-center h-[30px] cursor-pointer select-none group/row relative transition-all ${isActive ? "bg-[#1f2937] border-l-2 border-blue-400" : "hover:bg-white/[0.04] border-l-2 border-transparent"}`}
          style={{ paddingLeft: pl + 18 }}  // extra 18 to align with folder names (past the chevron area)
          onClick={() => openFile(entry, fullPath)}
          onContextMenu={e => { e.preventDefault(); e.stopPropagation(); setContextMenu({ x: e.clientX, y: e.clientY, entry, fullPath, parentPath }); }}
        >
          <span className="mr-1.5 flex-shrink-0 flex items-center">
            <FileIcon entry={entry} size={14} />
          </span>
          {isRenaming ? (
            <input autoFocus type="text" value={renameValue}
              onClick={e => e.stopPropagation()}
              onChange={e => setRenameValue(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") rename(); if (e.key === "Escape") setRenameTarget(null); }}
              onBlur={() => { if (renameValue.trim()) rename(); else setRenameTarget(null); }}
              className="flex-1 bg-[#2d2d2d] border border-blue-500/60 text-white rounded px-1.5 py-0 text-[13px] outline-none min-w-0 mr-2"
            />
          ) : (
            <>
              <span className={`text-[13px] truncate flex-1 leading-none ${isActive ? "text-white font-medium" : "text-[#ccc]"}`}>{entry.name}</span>
              {/* Hover actions */}
              <div className="hidden group-hover/row:flex items-center gap-0 ml-auto pr-1.5 flex-shrink-0">
                <button onClick={e => { e.stopPropagation(); downloadFile(entry.name, fullPath); }}
                  className="w-6 h-6 rounded flex items-center justify-center text-[#666] hover:text-[#ccc] hover:bg-white/8 transition-colors" title="Download">
                  <Download className="w-3 h-3" />
                </button>
                <button onClick={e => { e.stopPropagation(); setRenameTarget(fullPath); setRenameValue(entry.name); }}
                  className="w-6 h-6 rounded flex items-center justify-center text-[#666] hover:text-[#ccc] hover:bg-white/8 transition-colors" title="Rename">
                  <Pencil className="w-3 h-3" />
                </button>
                <button onClick={e => { e.stopPropagation(); setDeleteTarget({ path: fullPath, name: entry.name }); }}
                  className="w-6 h-6 rounded flex items-center justify-center text-[#666] hover:text-[#f87171] hover:bg-red-500/10 transition-colors" title="Delete">
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </>
          )}
        </div>
      );
    });
  };

  // ── Derived ───────────────────────────────────────────────────────────────
  const svifyUrl = `${window.location.origin}/svify/`;
  const adminUrl = `${window.location.origin}/admin/`;
  const previewUrl = previewApp === "svify" ? svifyUrl : adminUrl;
  const rootProject = PROJECT_ROOTS.find(r => r.path === treeRoot);

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="h-full flex flex-col bg-[#0d1117] overflow-hidden">

      {/* ── Top Bar ── */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-white/6 bg-[#161b22] flex-shrink-0">
        <div className="w-5 h-5 rounded-md bg-gradient-to-br from-pink-500 to-violet-600 flex items-center justify-center flex-shrink-0">
          <Code2 className="w-3 h-3 text-white" />
        </div>
        <span className="text-sm font-semibold text-white mr-2">Svify IDE</span>

        <div className="flex items-center gap-1 text-xs text-[#555] min-w-0 flex-1">
          {rootProject && (
            <span className={`${rootProject.color} font-medium flex-shrink-0`}>{rootProject.label}</span>
          )}
          {editorEntry && (
            <>
              <ChevronRight className="w-3 h-3 text-[#444] flex-shrink-0" />
              <span className="text-[#888] font-mono truncate">{editorPath.replace(treeRoot + "/", "")}</span>
              {editorDirty && <span className="w-1.5 h-1.5 rounded-full bg-amber-400 ml-1 flex-shrink-0" />}
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button onClick={() => setPreviewOpen(o => !o)}
            className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs transition-all ${previewOpen ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/20" : "bg-white/5 text-[#666] hover:text-white border border-white/8"}`}>
            <Eye className="w-3.5 h-3.5" /> Preview
          </button>
          <button onClick={() => setChatOpen(o => !o)}
            className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs transition-all ${chatOpen ? "bg-pink-500/15 text-pink-400 border border-pink-500/20" : "bg-white/5 text-[#666] hover:text-white border border-white/8"}`}>
            <Bot className="w-3.5 h-3.5" /> Agent
          </button>
          {editorEntry && editorDirty && (
            <button onClick={saveEditor} disabled={editorSaving}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white transition disabled:opacity-50">
              {editorSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : editorSaved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              {editorSaved ? "Saved!" : "Save"}
            </button>
          )}
        </div>
      </div>

      {/* ── Body ── */}
      <div className="flex flex-1 overflow-hidden min-h-0">

        {/* ── Left: Library (Replit Core style) ── */}
        <div className={`flex flex-col border-r border-[#21262d] flex-shrink-0 transition-all duration-200 ${sidebarOpen ? "w-[240px]" : "w-9"}`}
          style={{ background: "#161b22" }}>

          {sidebarOpen ? (
            <>
              {/* ── Library header ── */}
              <div className="flex items-center justify-between px-3 pt-3 pb-1.5 flex-shrink-0">
                <span className="text-[15px] font-bold text-[#e6edf3]">Library</span>
                <div className="relative" ref={overflowMenuRef} onClick={e => e.stopPropagation()}>
                  <button
                    onClick={() => setOverflowMenuOpen(o => !o)}
                    className="w-7 h-7 rounded-md flex items-center justify-center text-[#555] hover:text-[#ccc] hover:bg-white/8 transition-colors"
                    title="File actions">
                    <MoreHorizontal className="w-4 h-4" />
                  </button>
                  {overflowMenuOpen && (
                    <div className="absolute right-0 top-8 z-50 bg-[#1c2128] border border-[#30363d] rounded-xl shadow-2xl py-1.5 min-w-[172px] text-[13px]">
                      <button onClick={() => { setActiveDir(treeRoot); setNewFileName(""); setNewFileOpen(true); setOverflowMenuOpen(false); }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[#ccc] hover:bg-white/6 transition text-left">
                        <FilePlus className="w-3.5 h-3.5 text-[#666]" /> New file
                      </button>
                      <button onClick={() => { setActiveDir(treeRoot); setMkdirName(""); setMkdirMode(true); setOverflowMenuOpen(false); }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[#ccc] hover:bg-white/6 transition text-left">
                        <FolderPlus className="w-3.5 h-3.5 text-[#666]" /> New folder
                      </button>
                      <button onClick={() => { setActiveDir(treeRoot); uploadInputRef.current?.click(); setOverflowMenuOpen(false); }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[#ccc] hover:bg-white/6 transition text-left">
                        <Upload className="w-3.5 h-3.5 text-[#666]" /> Upload files
                      </button>
                      <div className="border-t border-[#30363d] my-1" />
                      <button onClick={() => { refreshDir(treeRoot); setOverflowMenuOpen(false); }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[#ccc] hover:bg-white/6 transition text-left">
                        <RefreshCw className="w-3.5 h-3.5 text-[#666]" /> Refresh
                      </button>
                    </div>
                  )}
                </div>
              </div>
              <input ref={uploadInputRef} type="file" multiple className="hidden" onChange={e => handleUpload(e.target.files)} />

              {/* ── Search ── */}
              <div className="px-2 pb-1.5 flex-shrink-0">
                <div className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 transition-all border ${searchFocus ? "bg-[#0d1117] border-[#388bfd]/60" : "bg-[#21262d] border-transparent hover:border-[#30363d]"}`}>
                  <Search className="w-3.5 h-3.5 text-[#555] flex-shrink-0" />
                  <input value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                    onFocus={() => setSearchFocus(true)} onBlur={() => setSearchFocus(false)}
                    placeholder="Search files" className="bg-transparent text-[#ccc] placeholder-[#555] outline-none w-full text-[13px]" />
                  {searchQuery && (
                    <button onClick={() => setSearchQuery("")}>
                      <X className="w-3.5 h-3.5 text-[#555] hover:text-[#ccc]" />
                    </button>
                  )}
                </div>
              </div>

              {/* ── Project quick-jump ── */}
              <div className="flex items-center px-2 pb-2 gap-0.5 flex-shrink-0">
                {PROJECT_ROOTS.map(r => {
                  const isActive = treeRoot === r.path;
                  return (
                    <button key={r.path} onClick={async () => {
                      await changeRoot(r.path);
                      if (r.previewApp) {
                        setPreviewApp(r.previewApp);
                        if (previewIframeRef.current) {
                          previewIframeRef.current.src = r.previewApp === "svify" ? svifyUrl : adminUrl;
                        }
                      }
                    }}
                      className={`flex-1 text-center text-[11px] font-medium py-0.5 rounded-md transition-all ${isActive ? `${r.color} bg-white/8` : "text-[#555] hover:text-[#888] hover:bg-white/4"}`}>
                      {r.label}
                    </button>
                  );
                })}
              </div>

              {/* ── Inline notifications ── */}
              {fmMsg && (
                <div className={`mx-2 mb-1.5 px-2.5 py-1.5 rounded-lg text-[12px] flex items-center gap-1.5 flex-shrink-0 ${fmMsg.type === "success" ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" : "bg-red-500/10 text-red-400 border border-red-500/20"}`}>
                  {fmMsg.type === "success" ? <Check className="w-3 h-3 flex-shrink-0" /> : <AlertTriangle className="w-3 h-3 flex-shrink-0" />}
                  <span className="truncate">{fmMsg.text}</span>
                </div>
              )}

              {/* ── New folder inline input ── */}
              {mkdirMode && (
                <div className="flex items-center gap-1.5 mx-2 mb-1.5 px-2.5 py-1.5 rounded-lg bg-[#21262d] border border-[#30363d] flex-shrink-0">
                  <Folder className="w-3.5 h-3.5 text-[#9b9b9b] flex-shrink-0" />
                  <input autoFocus type="text" value={mkdirName} onChange={e => setMkdirName(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter") mkdir(); if (e.key === "Escape") setMkdirMode(false); }}
                    placeholder="folder-name" className="flex-1 bg-transparent text-[#e6edf3] text-[13px] outline-none min-w-0" />
                  <button onClick={mkdir} className="w-5 h-5 rounded bg-emerald-600/80 text-white flex items-center justify-center"><Check className="w-3 h-3" /></button>
                  <button onClick={() => setMkdirMode(false)} className="w-5 h-5 rounded text-[#666] hover:text-[#ccc] flex items-center justify-center"><X className="w-3 h-3" /></button>
                </div>
              )}

              {/* ── Upload status ── */}
              {uploading && (
                <div className="mx-2 mb-1.5 px-2.5 py-1.5 rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20 text-[12px] flex items-center gap-1.5 flex-shrink-0">
                  <Loader2 className="w-3 h-3 animate-spin flex-shrink-0" />
                  <span className="truncate">{uploadProgress || "Uploading…"}</span>
                </div>
              )}

              {/* ── File Tree ── */}
              <div
                className="flex-1 overflow-y-auto overflow-x-hidden"
                style={{ scrollbarWidth: "thin", scrollbarColor: "#30363d transparent" }}
                onDragOver={e => e.preventDefault()}
                onDrop={handleDrop}
              >
                {loadingPaths.has(treeRoot) && !dirCache.has(treeRoot) ? (
                  <div className="flex items-center justify-center py-14 text-[#444] text-[12px] gap-2 select-none">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading files…
                  </div>
                ) : (
                  <div className="pt-0.5 pb-6">
                    {renderTree(treeRoot, 0)}
                  </div>
                )}
              </div>

              {/* ── Footer / Collapse ── */}
              <div className="flex items-center justify-between px-3 py-1.5 border-t border-[#21262d] flex-shrink-0">
                <span className="text-[10px] text-[#444]">
                  {(dirCache.get(treeRoot) ?? []).length} items
                </span>
                <button onClick={() => setSidebarOpen(false)}
                  className="w-5 h-5 rounded flex items-center justify-center text-[#444] hover:text-[#888] hover:bg-white/6 transition-colors" title="Collapse sidebar">
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          ) : (
            /* ── Collapsed sidebar ── */
            <div className="flex flex-col items-center py-2 gap-1.5">
              <button onClick={() => setSidebarOpen(true)}
                className="w-7 h-7 rounded-md flex items-center justify-center text-[#555] hover:text-[#ccc] hover:bg-white/8 transition-colors" title="Open Library">
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => { setActiveDir(treeRoot); setNewFileName(""); setNewFileOpen(true); }}
                className="w-7 h-7 rounded-md flex items-center justify-center text-[#555] hover:text-[#ccc] hover:bg-white/8 transition-colors" title="New file">
                <FilePlus className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* ── Center: Code Editor ── */}
        <div className="flex flex-col flex-1 overflow-hidden min-w-0">
          {/* Editor tab bar */}
          <div className="flex items-center bg-[#161b22] border-b border-[#21262d] flex-shrink-0 px-1 h-8">
            {editorEntry ? (
              <div className="flex items-center gap-1.5 px-3 py-1 bg-[#0d1117] border-t-2 border-t-pink-500/80 text-xs text-white h-full">
                <span className="flex items-center"><FileIcon entry={editorEntry} size={12} /></span>
                <span className="font-mono ml-0.5">{editorEntry.name}</span>
                {editorDirty && <span className="w-1.5 h-1.5 rounded-full bg-white/40 flex-shrink-0 ml-0.5" title="Unsaved" />}
                <button onClick={() => setEditorEntry(null)} className="p-0.5 rounded hover:bg-white/10 text-[#555] hover:text-white transition ml-0.5">
                  <X className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <span className="text-xs text-[#555] px-3 italic">No file open</span>
            )}
            <div className="flex-1" />
            {editorEntry && (
              <button onClick={() => setEditorFullscreen(o => !o)} className="p-1.5 rounded text-[#555] hover:text-white hover:bg-white/8 transition mr-1">
                {editorFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>

          {/* Monaco editor */}
          <div className="flex-1 overflow-hidden relative">
            {editorLoading ? (
              <div className="flex items-center justify-center h-full gap-2 text-[#555]">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading…
              </div>
            ) : editorEntry && isTextFile(editorEntry.ext) ? (
              <Editor height="100%" theme="vs-dark"
                language={monacoLang(editorEntry.ext)}
                value={editorLive}
                onChange={v => { setEditorLive(v ?? ""); setEditorDirty((v ?? "") !== editorContent); }}
                options={{ fontSize: 13, fontFamily: "JetBrains Mono, Fira Code, monospace", minimap: { enabled: false }, lineNumbers: "on", scrollBeyondLastLine: false, wordWrap: "on", padding: { top: 10 }, smoothScrolling: true, cursorBlinking: "smooth", renderWhitespace: "none" }}
              />
            ) : editorEntry && isImageFile(editorEntry.ext) ? (
              <div className="flex items-center justify-center h-full">
                <img src={`/api/admin/files/download?path=${encodeURIComponent(editorPath)}&token=${getToken()}`}
                  alt={editorEntry.name} className="max-w-full max-h-full object-contain rounded-lg shadow-xl" />
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-full gap-4">
                <div className="w-14 h-14 rounded-2xl bg-white/4 flex items-center justify-center">
                  <Code2 className="w-7 h-7 text-[#333]" />
                </div>
                <div className="text-center">
                  <p className="text-sm font-medium text-[#555]">No file open</p>
                  <p className="text-xs text-[#444] mt-1">Click any file in the Library to start editing</p>
                </div>
              </div>
            )}
          </div>

          {/* Editor status bar */}
          <div className="flex items-center gap-3 px-3 py-0.5 bg-[#0d1117] border-t border-white/4 flex-shrink-0">
            <span className="text-[10px] text-[#444] font-mono">Svify IDE</span>
            {editorEntry && (
              <><span className="text-[10px] text-[#333]">·</span>
                <span className="text-[10px] text-[#555] font-mono">{monacoLang(editorEntry.ext)}</span>
                <span className="text-[10px] text-[#333]">·</span>
                <span className="text-[10px] text-[#555]">{editorEntry.sizeHuman}</span>
                {editorDirty && <span className="text-[10px] text-amber-600">● unsaved</span>}
              </>
            )}
            <div className="flex-1" />
            <div className="flex items-center gap-1">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span className="text-[10px] text-[#444]">Live</span>
            </div>
          </div>
        </div>

        {/* ── Right: Live Preview ── */}
        {previewOpen && (
          <div className={`flex flex-col border-l border-[#21262d] bg-[#161b22] flex-shrink-0 ${previewDevice === "phone" ? "w-[300px]" : "w-[420px]"}`} style={{ minWidth: 280 }}>
            <div className="flex items-center gap-1 px-2 py-1.5 border-b border-[#21262d] flex-shrink-0">
              <div className="flex items-center bg-white/4 rounded-lg p-0.5 gap-0.5 mr-1">
                <button onClick={() => { setPreviewApp("svify"); if (previewIframeRef.current) previewIframeRef.current.src = svifyUrl; }}
                  className={`px-2.5 py-0.5 rounded-md text-[11px] font-medium transition-all ${previewApp === "svify" ? "bg-pink-500 text-white shadow" : "text-[#666] hover:text-[#ccc]"}`}>
                  Svify
                </button>
                <button onClick={() => { setPreviewApp("admin"); if (previewIframeRef.current) previewIframeRef.current.src = adminUrl; }}
                  className={`px-2.5 py-0.5 rounded-md text-[11px] font-medium transition-all ${previewApp === "admin" ? "bg-violet-500 text-white shadow" : "text-[#666] hover:text-[#ccc]"}`}>
                  Admin
                </button>
              </div>
              <div className="flex-1" />
              <button onClick={() => setPreviewDevice("phone")} className={`p-1.5 rounded transition ${previewDevice === "phone" ? "bg-white/10 text-white" : "text-[#555] hover:text-[#888]"}`}><Smartphone className="w-3.5 h-3.5" /></button>
              <button onClick={() => setPreviewDevice("desktop")} className={`p-1.5 rounded transition ${previewDevice === "desktop" ? "bg-white/10 text-white" : "text-[#555] hover:text-[#888]"}`}><Monitor className="w-3.5 h-3.5" /></button>
              <button onClick={() => { if (previewIframeRef.current) previewIframeRef.current.src = previewUrl; }} className="p-1.5 rounded text-[#555] hover:text-[#888] transition"><RefreshCw className="w-3.5 h-3.5" /></button>
              <a href={previewUrl} target="_blank" rel="noopener noreferrer" className="p-1.5 rounded text-[#555] hover:text-[#888] transition"><ExternalLink className="w-3.5 h-3.5" /></a>
            </div>
            <div className="flex-1 overflow-hidden flex items-center justify-center bg-[#0d1117] p-2">
              {previewDevice === "phone" ? (
                <div className="relative flex-shrink-0" style={{ width: 256, height: "calc(100% - 8px)" }}>
                  <div className="absolute inset-0 rounded-[26px] border-2 border-white/15 overflow-hidden shadow-xl shadow-black/60 bg-black">
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 w-16 h-4 bg-black rounded-b-xl z-10 flex items-center justify-center">
                      <div className="w-10 h-0.5 bg-white/10 rounded-full" />
                    </div>
                    <iframe ref={previewIframeRef} src={previewUrl} className="w-full h-full border-0 mt-4" title="Mobile Preview" />
                  </div>
                </div>
              ) : (
                <div className="w-full h-full rounded-lg overflow-hidden border border-white/8 shadow-lg">
                  <div className="h-6 bg-[#1e242c] border-b border-[#21262d] flex items-center px-2 gap-1.5 flex-shrink-0">
                    <div className="w-2 h-2 rounded-full bg-red-500/60" /><div className="w-2 h-2 rounded-full bg-amber-500/60" /><div className="w-2 h-2 rounded-full bg-emerald-500/60" />
                    <div className="flex-1 mx-2 h-3.5 bg-white/5 rounded-full flex items-center px-2"><span className="text-[9px] text-[#555] truncate">{previewUrl}</span></div>
                  </div>
                  <iframe ref={previewIframeRef} src={previewUrl} className="w-full border-0" style={{ height: "calc(100% - 24px)" }} title="Desktop Preview" />
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── AI Agent Panel ── */}
      {chatOpen && (
        <div className="border-t border-[#21262d] bg-[#161b22] flex-shrink-0 flex flex-col" style={{ height: 320 }}>
          <div className="flex items-center gap-2 px-4 py-1.5 border-b border-[#21262d] flex-shrink-0">
            <div className="w-5 h-5 rounded-full bg-gradient-to-br from-pink-500 to-violet-600 flex items-center justify-center">
              <Bot className="w-3 h-3 text-white" />
            </div>
            <span className="text-xs font-semibold text-white">Svify Agent</span>
            {editorEntry && <span className="text-[10px] text-[#555]">· {editorEntry.name}</span>}
            <div className="flex-1" />
            {chatMessages.length > 0 && <button onClick={() => setChatMessages([])} className="text-[10px] text-[#555] hover:text-[#888] transition flex items-center gap-1"><RotateCcw className="w-3 h-3" /> Clear</button>}
            <button onClick={() => setChatOpen(false)} className="p-1 rounded hover:bg-white/8 text-[#555] hover:text-white transition"><X className="w-3.5 h-3.5" /></button>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-3">
            {chatMessages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full gap-3 text-center">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-pink-500/20 to-violet-600/20 border border-pink-500/10 flex items-center justify-center">
                  <Zap className="w-5 h-5 text-pink-400" />
                </div>
                <div>
                  <p className="text-sm font-medium text-[#888]">Svify Agent ready</p>
                  <p className="text-xs text-[#555] mt-1">Open a file or attach an image · Agent can edit code and answer questions</p>
                </div>
                <div className="flex flex-wrap gap-1.5 justify-center">
                  {["Explain this file", "Fix TypeScript errors", "Add dark mode toggle", "Refactor this component"].map(s => (
                    <button key={s} onClick={() => setChatInput(s)}
                      className="px-2.5 py-1 rounded-full bg-white/4 hover:bg-white/8 border border-white/6 text-xs text-[#888] hover:text-white transition">{s}</button>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                {chatMessages.map((msg, i) => (
                  msg.pending ? (
                    <div key={i} className="mb-4">
                      <div className="flex items-center gap-2 mb-1.5">
                        <div className="w-5 h-5 rounded-full bg-gradient-to-br from-pink-500 to-violet-600 flex items-center justify-center">
                          <Bot className="w-3 h-3 text-white" />
                        </div>
                        <span className="text-xs text-[#555] font-medium">Svify Agent</span>
                      </div>
                      <div className="ml-7">
                        {msg.content ? (
                          <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">{msg.content}<span className="animate-pulse">▋</span></p>
                        ) : (
                          <div className="flex items-center gap-1.5 text-[#555]"><Loader2 className="w-3.5 h-3.5 animate-spin" /><span className="text-xs">Thinking…</span></div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <AIMessage key={i} msg={msg} onApply={editorEntry && isTextFile(editorEntry.ext) ? handleApplyCode : undefined} />
                  )
                ))}
                <div ref={chatEndRef} />
              </div>
            )}
          </div>

          {pendingAttachments.length > 0 && (
            <div className="flex items-center gap-2 px-3 py-1.5 border-t border-[#21262d] flex-shrink-0 flex-wrap">
              {pendingAttachments.map((a, i) => (
                <div key={i} className="flex items-center gap-1 bg-white/8 border border-white/10 rounded-lg px-2 py-1 text-xs text-[#888]">
                  {a.isImage ? <Image className="w-3 h-3 text-blue-400" /> : <File className="w-3 h-3 text-[#666]" />}
                  <span className="max-w-[80px] truncate">{a.name}</span>
                  <button onClick={() => setPendingAttachments(prev => prev.filter((_, j) => j !== i))} className="text-[#555] hover:text-red-400 transition ml-0.5">
                    <XCircle className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-end gap-2 px-3 pb-3 pt-2 border-t border-[#21262d] flex-shrink-0">
            <input ref={attachInputRef} type="file" multiple accept="image/*,.ts,.tsx,.js,.jsx,.css,.json,.md,.txt,.py,.go,.rs" className="hidden"
              onChange={e => { handleAttachFiles(e.target.files); e.target.value = ""; }} />
            <button onClick={() => attachInputRef.current?.click()}
              className="flex-shrink-0 w-8 h-8 rounded-xl bg-white/6 hover:bg-white/10 border border-white/10 flex items-center justify-center text-[#555] hover:text-white transition">
              <Paperclip className="w-4 h-4" />
            </button>
            <textarea value={chatInput} onChange={e => setChatInput(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
              placeholder={editorEntry ? `Ask about ${editorEntry.name}…` : "Ask Svify Agent anything…"}
              rows={1} className="flex-1 bg-white/5 border border-white/10 text-white text-sm rounded-xl px-3 py-2 outline-none focus:border-pink-500/40 resize-none placeholder-[#555] leading-relaxed" style={{ maxHeight: 80 }} />
            <button onClick={sendMessage} disabled={(!chatInput.trim() && pendingAttachments.length === 0) || chatLoading}
              className="flex-shrink-0 w-8 h-8 rounded-xl bg-pink-600 hover:bg-pink-500 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition">
              {chatLoading ? <Loader2 className="w-4 h-4 text-white animate-spin" /> : <Send className="w-4 h-4 text-white" />}
            </button>
          </div>
        </div>
      )}

      {/* ── Context Menu ── */}
      {contextMenu && (
        <div className="fixed z-50 bg-[#1c2128] border border-[#30363d] rounded-xl shadow-2xl py-1.5 text-[13px] min-w-[180px] overflow-hidden"
          style={{ left: contextMenu.x, top: contextMenu.y }} onClick={e => e.stopPropagation()}>
          {contextMenu.entry.type === "file" && (
            <button onClick={() => { openFile(contextMenu.entry, contextMenu.fullPath); setContextMenu(null); }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[#ccc] hover:bg-white/6 transition text-left">
              <Code className="w-3.5 h-3.5 text-[#56b6c2]" /> Open in Editor
            </button>
          )}
          {contextMenu.entry.ext.toLowerCase() === ".zip" && (
            <button onClick={() => { unzip(contextMenu.fullPath, contextMenu.entry.name); setContextMenu(null); }} disabled={!!unzipping}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[#ccc] hover:bg-white/6 transition text-left disabled:opacity-50">
              <PackageOpen className="w-3.5 h-3.5 text-[#e5c07b]" /> {unzipping === contextMenu.fullPath ? "Extracting…" : "Extract Here"}
            </button>
          )}
          <div className="border-t border-[#30363d] my-1" />
          <button onClick={() => { setMoveItemsState([contextMenu.fullPath]); setMoveDestination(contextMenu.parentPath); setMoveOpen(true); setContextMenu(null); }}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[#ccc] hover:bg-white/6 transition text-left">
            <FolderInput className="w-3.5 h-3.5 text-[#61afef]" /> Move to…
          </button>
          <button onClick={() => { zipCompress([contextMenu.fullPath], contextMenu.entry.name.replace(/\.[^.]+$/, "") + ".zip", contextMenu.parentPath); setContextMenu(null); }} disabled={zipping}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[#ccc] hover:bg-white/6 transition text-left disabled:opacity-50">
            <FileArchive className="w-3.5 h-3.5 text-[#e5c07b]" /> Compress to ZIP
          </button>
          {contextMenu.entry.type === "file" && (
            <button onClick={() => { downloadFile(contextMenu.entry.name, contextMenu.fullPath); setContextMenu(null); }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[#ccc] hover:bg-white/6 transition text-left">
              <Download className="w-3.5 h-3.5 text-[#98c379]" /> Download
            </button>
          )}
          <div className="border-t border-[#30363d] my-1" />
          <button onClick={() => { setRenameTarget(contextMenu.fullPath); setRenameValue(contextMenu.entry.name); setContextMenu(null); }}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[#ccc] hover:bg-white/6 transition text-left">
            <Pencil className="w-3.5 h-3.5 text-[#e5c07b]" /> Rename
          </button>
          <button onClick={() => { setDeleteTarget({ path: contextMenu.fullPath, name: contextMenu.entry.name }); setContextMenu(null); }}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[#f87171] hover:bg-red-500/10 transition text-left">
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </button>
        </div>
      )}

      {/* ── ZIP Progress Modal ── */}
      {zipProgress && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
          <div className="bg-[#1c2128] border border-[#30363d] rounded-2xl p-6 w-full max-w-md mx-4 shadow-2xl">
            <div className="flex items-start gap-3 mb-5">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${zipProgress.phase === "done" ? "bg-emerald-500/20" : zipProgress.phase === "error" ? "bg-red-500/20" : "bg-amber-500/20"}`}>
                {zipProgress.phase === "done" ? <Check className="w-5 h-5 text-emerald-400" /> : zipProgress.phase === "error" ? <AlertTriangle className="w-5 h-5 text-red-400" /> : <FileArchive className="w-5 h-5 text-amber-400 animate-pulse" />}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-white truncate">{zipProgress.phase === "done" ? "Compression complete" : zipProgress.phase === "error" ? "Compression failed" : `Compressing ${zipProgress.archiveName}`}</h3>
                <p className="text-xs text-[#666] mt-0.5 truncate">{zipProgress.phase === "done" && zipProgress.doneInfo ? `Saved as ${zipProgress.doneInfo.archiveName}` : zipProgress.phase === "error" ? zipProgress.errorMsg : zipProgress.archiveName}</p>
              </div>
              {zipProgress.phase === "running" && <button onClick={() => abortZipRef.current?.abort()} className="w-7 h-7 rounded-lg bg-white/5 hover:bg-red-500/20 text-[#666] hover:text-red-400 flex items-center justify-center transition"><X className="w-4 h-4" /></button>}
            </div>
            <div className="mb-4">
              <div className="flex justify-between text-xs text-[#666] mb-1.5"><span>{zipProgress.phase === "done" ? "100%" : `${zipProgress.percent}%`}</span><span>{zipProgress.processedEntries}/{zipProgress.totalEntries} files</span></div>
              <div className="h-1.5 bg-white/5 rounded-full overflow-hidden"><div className={`h-full rounded-full transition-all duration-300 ${zipProgress.phase === "done" ? "bg-emerald-500" : zipProgress.phase === "error" ? "bg-red-500" : "bg-gradient-to-r from-amber-500 to-pink-500"}`} style={{ width: `${zipProgress.phase === "done" ? 100 : zipProgress.percent}%` }} /></div>
            </div>
            {(zipProgress.phase === "done" || zipProgress.phase === "error") && (
              <div className="flex justify-end"><button onClick={() => setZipProgress(null)} className="px-4 py-1.5 rounded-lg bg-white/8 hover:bg-white/12 text-[#ccc] text-sm transition">Close</button></div>
            )}
          </div>
        </div>
      )}

      {/* ── Delete Confirm ── */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-[#1c2128] border border-[#30363d] rounded-2xl p-6 w-full max-w-sm mx-4 shadow-2xl">
            <h3 className="text-sm font-semibold text-white mb-2">Delete "{deleteTarget.name}"?</h3>
            <p className="text-xs text-[#666] mb-5">This action cannot be undone.</p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDeleteTarget(null)} className="px-4 py-1.5 rounded-lg bg-white/8 hover:bg-white/12 text-[#ccc] text-sm transition">Cancel</button>
              <button onClick={() => deleteEntry(deleteTarget.path, deleteTarget.name)} className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm transition">Delete</button>
            </div>
          </div>
        </div>
      )}

      {/* ── New File Modal ── */}
      {newFileOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-[#1c2128] border border-[#30363d] rounded-2xl p-6 w-full max-w-sm mx-4 shadow-2xl">
            <h3 className="text-sm font-semibold text-white mb-1">New file</h3>
            <p className="text-[11px] text-[#555] mb-4 font-mono">in {activeDir.replace(treeRoot, "") || "/"}</p>
            <input autoFocus type="text" value={newFileName} onChange={e => setNewFileName(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") createNewFile(); if (e.key === "Escape") setNewFileOpen(false); }}
              className="w-full bg-[#0d1117] border border-[#30363d] focus:border-[#388bfd] text-white rounded-lg px-3 py-2 text-sm outline-none mb-4 font-mono" placeholder="filename.tsx" />
            <div className="flex justify-end gap-2">
              <button onClick={() => setNewFileOpen(false)} className="px-4 py-1.5 rounded-lg bg-white/8 hover:bg-white/12 text-[#ccc] text-sm transition">Cancel</button>
              <button onClick={createNewFile} disabled={newFileSaving || !newFileName.trim()} className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm transition disabled:opacity-50">
                {newFileSaving ? "Creating…" : "Create"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Move Modal ── */}
      {moveOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-[#1c2128] border border-[#30363d] rounded-2xl p-6 w-full max-w-sm mx-4 shadow-2xl">
            <h3 className="text-sm font-semibold text-white mb-2">Move {moveItems.length} item(s)</h3>
            <p className="text-xs text-[#666] mb-3">Destination path:</p>
            <input autoFocus type="text" value={moveDestination} onChange={e => setMoveDestination(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") confirmMove(); if (e.key === "Escape") setMoveOpen(false); }}
              className="w-full bg-[#0d1117] border border-[#30363d] focus:border-[#388bfd] text-white rounded-lg px-3 py-2 text-sm outline-none mb-4 font-mono" placeholder="/artifacts/svify/src/components" />
            <div className="flex justify-end gap-2">
              <button onClick={() => setMoveOpen(false)} className="px-4 py-1.5 rounded-lg bg-white/8 hover:bg-white/12 text-[#ccc] text-sm transition">Cancel</button>
              <button onClick={confirmMove} disabled={!moveDestination.trim()} className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm transition disabled:opacity-50">Move</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
