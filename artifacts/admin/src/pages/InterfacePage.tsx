import { useEffect, useState, useRef, useCallback } from "react";
import Editor from "@monaco-editor/react";
import { apiFetch, apiJSON, getToken } from "@/lib/api";
import {
  Monitor, Smartphone, Save, RefreshCw, Bot, Send, X, ChevronLeft, ChevronRight,
  Zap, Check, Loader2, Code2, RotateCcw, Copy, ExternalLink, Eye,
  Folder, FolderOpen, FileText, File, Image, Music, Video, Archive, Code,
  Upload, Trash2, Download, Plus, AlertTriangle,
  Pencil, FileArchive, Maximize2, Minimize2, PackageOpen,
  FolderInput, FilePlus, FilePlus2, Search, Paperclip, XCircle,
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

function fileIcon(entry: Entry, small = false) {
  const cls = small ? "w-3.5 h-3.5" : "w-4 h-4";
  if (entry.type === "dir") return <Folder className={`${cls} text-amber-400`} />;
  const ext = entry.ext.toLowerCase();
  if (ext === ".zip") return <FileArchive className={`${cls} text-yellow-500`} />;
  if ([".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg", ".ico"].includes(ext)) return <Image className={`${cls} text-blue-400`} />;
  if ([".mp3", ".wav", ".flac", ".ogg", ".m4a"].includes(ext)) return <Music className={`${cls} text-purple-400`} />;
  if ([".mp4", ".webm", ".mov", ".avi"].includes(ext)) return <Video className={`${cls} text-red-400`} />;
  if ([".tar", ".gz", ".rar", ".7z", ".bz2"].includes(ext)) return <Archive className={`${cls} text-orange-400`} />;
  if ([".ts", ".tsx", ".js", ".jsx", ".py", ".go", ".rs", ".json", ".yaml", ".css", ".html"].includes(ext)) return <Code className={`${cls} text-emerald-400`} />;
  if ([".txt", ".md", ".log", ".csv"].includes(ext)) return <FileText className={`${cls} text-slate-400`} />;
  return <File className={`${cls} text-slate-500`} />;
}

const fmtSpeed = (bps: number) => bps >= 1048576 ? `${(bps / 1048576).toFixed(1)} MB/s` : bps >= 1024 ? `${(bps / 1024).toFixed(0)} KB/s` : `${bps} B/s`;
const fmtBytes = (b: number) => b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : b >= 1024 ? `${(b / 1024).toFixed(0)} KB` : `${b} B`;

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
  { label: "Svify", path: "/artifacts/svify/src", color: "text-pink-400", previewApp: "svify" as const },
  { label: "Admin", path: "/artifacts/admin/src", color: "text-violet-400", previewApp: "admin" as const },
  { label: "API",   path: "/artifacts/api-server/src", color: "text-emerald-400", previewApp: null },
  { label: "Root",  path: "/",                   color: "text-slate-400", previewApp: null },
];
const DEFAULT_PATH = "/artifacts/svify/src";

// ── Main Component ────────────────────────────────────────────────────────────

export default function InterfacePage() {

  // ── File Tree state ───────────────────────────────────────────────────────
  const [treeRoot, setTreeRoot] = useState(DEFAULT_PATH);
  const [dirCache, setDirCache] = useState<Map<string, Entry[]>>(new Map());
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(new Set([DEFAULT_PATH]));
  const [loadingPaths, setLoadingPaths] = useState<Set<string>>(new Set());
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

  const abortZipRef = useRef<AbortController | null>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);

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

  // ── Tree logic ────────────────────────────────────────────────────────────

  const loadTreeDir = useCallback(async (path: string): Promise<Entry[]> => {
    setLoadingPaths(prev => { const s = new Set(prev); s.add(path); return s; });
    try {
      const data: DirListing = await apiJSON(`/admin/files?path=${encodeURIComponent(path)}`);
      setDirCache(prev => new Map(prev).set(path, data.entries));
      return data.entries;
    } catch (e: any) {
      flash(e.message, "error");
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
    await loadTreeDir(newRoot);
  };

  // Initial load
  useEffect(() => { loadTreeDir(DEFAULT_PATH); }, []);

  // Context menu dismiss
  useEffect(() => {
    const h = () => setContextMenu(null);
    window.addEventListener("click", h);
    return () => window.removeEventListener("click", h);
  }, []);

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
      } catch (e: any) { setEditorContent(`// Error: ${e.message}`); }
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

  // Ctrl+S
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

  const renderTree = (parentPath: string, depth: number): React.ReactNode => {
    const entries = dirCache.get(parentPath) ?? [];
    const sorted = [...entries].sort((a, b) => {
      if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
    });

    const filtered = searchQuery.trim()
      ? sorted.filter(e => e.name.toLowerCase().includes(searchQuery.toLowerCase()))
      : sorted;

    if (filtered.length === 0 && !loadingPaths.has(parentPath)) {
      if (depth === 0) return (
        <div className="flex flex-col items-center justify-center py-10 text-slate-600 text-xs gap-2">
          <FilePlus2 className="w-6 h-6 opacity-30" />
          <span>{searchQuery ? "No matches" : "Empty — drop files here"}</span>
        </div>
      );
      return null;
    }

    return filtered.map(entry => {
      const fullPath = parentPath === "/" ? `/${entry.name}` : `${parentPath}/${entry.name}`;
      const isExpanded = expandedPaths.has(fullPath);
      const isLoading = loadingPaths.has(fullPath);
      const isActive = editorPath === fullPath;
      const isRenaming = renameTarget === fullPath;

      if (entry.type === "dir") {
        return (
          <div key={fullPath}>
            <div
              className={`flex items-center h-[26px] cursor-pointer select-none group/row relative transition-colors ${isActive ? "bg-white/8" : "hover:bg-white/4"}`}
              style={{ paddingLeft: 6 + depth * 12 }}
              onClick={() => { setActiveDir(fullPath); toggleFolder(fullPath); }}
              onContextMenu={e => { e.preventDefault(); e.stopPropagation(); setActiveDir(fullPath); setContextMenu({ x: e.clientX, y: e.clientY, entry, fullPath, parentPath }); }}
            >
              {/* Expand chevron */}
              <div className="w-4 h-4 flex items-center justify-center flex-shrink-0">
                {isLoading
                  ? <Loader2 className="w-3 h-3 text-slate-600 animate-spin" />
                  : <ChevronRight className={`w-3 h-3 text-slate-600 transition-transform duration-100 ${isExpanded ? "rotate-90" : ""}`} />
                }
              </div>
              {/* Folder icon */}
              {isExpanded
                ? <FolderOpen className="w-3.5 h-3.5 text-amber-300 flex-shrink-0 mr-1.5" />
                : <Folder className="w-3.5 h-3.5 text-amber-400/80 flex-shrink-0 mr-1.5" />
              }
              {/* Name or rename input */}
              {isRenaming ? (
                <input autoFocus type="text" value={renameValue}
                  onClick={e => e.stopPropagation()}
                  onChange={e => setRenameValue(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter") rename(); if (e.key === "Escape") setRenameTarget(null); }}
                  onBlur={() => { if (renameValue.trim()) rename(); else setRenameTarget(null); }}
                  className="flex-1 bg-[#2a3142] border border-blue-500/50 text-white rounded px-1.5 py-0 text-[13px] outline-none min-w-0 mr-2"
                />
              ) : (
                <>
                  <span className="text-[13px] text-slate-200 truncate flex-1 leading-none">{entry.name}</span>
                  {/* Hover actions */}
                  <div className="hidden group-hover/row:flex items-center gap-0.5 ml-auto pr-1.5 flex-shrink-0">
                    <button onClick={e => { e.stopPropagation(); setActiveDir(fullPath); setNewFileName(""); setNewFileOpen(true); }}
                      className="p-0.5 rounded hover:bg-white/12 text-slate-500 hover:text-slate-200 transition-colors" title="New file in this folder">
                      <FilePlus className="w-3 h-3" />
                    </button>
                    <button onClick={e => { e.stopPropagation(); setActiveDir(fullPath); setMkdirName(""); setMkdirMode(true); }}
                      className="p-0.5 rounded hover:bg-white/12 text-slate-500 hover:text-slate-200 transition-colors" title="New folder inside">
                      <Plus className="w-3 h-3" />
                    </button>
                    <button onClick={e => { e.stopPropagation(); setRenameTarget(fullPath); setRenameValue(entry.name); }}
                      className="p-0.5 rounded hover:bg-white/12 text-slate-500 hover:text-amber-400 transition-colors" title="Rename">
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button onClick={e => { e.stopPropagation(); setDeleteTarget({ path: fullPath, name: entry.name }); }}
                      className="p-0.5 rounded hover:bg-white/12 text-slate-500 hover:text-red-400 transition-colors" title="Delete">
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </>
              )}
            </div>
            {isExpanded && (
              <div>
                {loadingPaths.has(fullPath) && !dirCache.has(fullPath) && (
                  <div className="flex items-center gap-1.5 text-slate-600 text-[11px] h-6" style={{ paddingLeft: 6 + (depth + 1) * 12 + 16 }}>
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
          className={`flex items-center h-[26px] cursor-pointer select-none group/row relative transition-colors ${isActive ? "bg-blue-500/10 border-l-2 border-blue-400/70" : "hover:bg-white/4 border-l-2 border-transparent"}`}
          style={{ paddingLeft: 6 + depth * 12 + 16 }}
          onClick={() => openFile(entry, fullPath)}
          onContextMenu={e => { e.preventDefault(); e.stopPropagation(); setContextMenu({ x: e.clientX, y: e.clientY, entry, fullPath, parentPath }); }}
        >
          <div className="mr-1.5 flex-shrink-0">{fileIcon(entry, true)}</div>
          {isRenaming ? (
            <input autoFocus type="text" value={renameValue}
              onClick={e => e.stopPropagation()}
              onChange={e => setRenameValue(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") rename(); if (e.key === "Escape") setRenameTarget(null); }}
              onBlur={() => { if (renameValue.trim()) rename(); else setRenameTarget(null); }}
              className="flex-1 bg-[#2a3142] border border-blue-500/50 text-white rounded px-1.5 py-0 text-[13px] outline-none min-w-0 mr-2"
            />
          ) : (
            <>
              <span className={`text-[13px] truncate flex-1 leading-none ${isActive ? "text-white" : "text-slate-300"}`}>{entry.name}</span>
              {/* Hover actions */}
              <div className="hidden group-hover/row:flex items-center gap-0.5 ml-auto pr-1.5 flex-shrink-0">
                <button onClick={e => { e.stopPropagation(); downloadFile(entry.name, fullPath); }}
                  className="p-0.5 rounded hover:bg-white/12 text-slate-500 hover:text-emerald-400 transition-colors" title="Download">
                  <Download className="w-3 h-3" />
                </button>
                <button onClick={e => { e.stopPropagation(); setRenameTarget(fullPath); setRenameValue(entry.name); }}
                  className="p-0.5 rounded hover:bg-white/12 text-slate-500 hover:text-amber-400 transition-colors" title="Rename">
                  <Pencil className="w-3 h-3" />
                </button>
                <button onClick={e => { e.stopPropagation(); setDeleteTarget({ path: fullPath, name: entry.name }); }}
                  className="p-0.5 rounded hover:bg-white/12 text-slate-500 hover:text-red-400 transition-colors" title="Delete">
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

        {/* Current file path */}
        <div className="flex items-center gap-1 text-xs text-slate-500 min-w-0 flex-1">
          {rootProject && (
            <span className={`${rootProject.color} font-medium flex-shrink-0`}>{rootProject.label}</span>
          )}
          {editorEntry && (
            <>
              <ChevronRight className="w-3 h-3 text-slate-700 flex-shrink-0" />
              <span className="text-slate-400 font-mono truncate">{editorPath.replace(treeRoot + "/", "")}</span>
              {editorDirty && <span className="w-1.5 h-1.5 rounded-full bg-amber-400 ml-1 flex-shrink-0" />}
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button onClick={() => setPreviewOpen(o => !o)}
            className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs transition-all ${previewOpen ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/20" : "bg-white/5 text-slate-500 hover:text-white border border-white/8"}`}>
            <Eye className="w-3.5 h-3.5" /> Preview
          </button>
          <button onClick={() => setChatOpen(o => !o)}
            className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs transition-all ${chatOpen ? "bg-pink-500/15 text-pink-400 border border-pink-500/20" : "bg-white/5 text-slate-500 hover:text-white border border-white/8"}`}>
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

        {/* ── Left: File Tree (Replit-style) ── */}
        <div className={`flex flex-col border-r border-white/6 bg-[#0d1117] flex-shrink-0 transition-all duration-200 ${sidebarOpen ? "w-60" : "w-9"}`}>

          {sidebarOpen ? (
            <>
              {/* Sidebar header */}
              <div className="flex items-center justify-between px-2 pt-2 pb-0.5 flex-shrink-0">
                <span className="text-[10px] font-semibold text-slate-600 uppercase tracking-widest">Files</span>
                <div className="flex items-center gap-0.5">
                  <button onClick={() => { setActiveDir(treeRoot); setNewFileName(""); setNewFileOpen(true); }}
                    className="p-1 rounded hover:bg-white/8 text-slate-600 hover:text-slate-300 transition-colors" title="New file">
                    <FilePlus className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => { setActiveDir(treeRoot); setMkdirName(""); setMkdirMode(true); }}
                    className="p-1 rounded hover:bg-white/8 text-slate-600 hover:text-slate-300 transition-colors" title="New folder">
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => { setActiveDir(treeRoot); uploadInputRef.current?.click(); }} disabled={uploading}
                    className="p-1 rounded hover:bg-white/8 text-slate-600 hover:text-slate-300 transition-colors disabled:opacity-40" title="Upload files">
                    <Upload className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => loadTreeDir(treeRoot)}
                    className="p-1 rounded hover:bg-white/8 text-slate-600 hover:text-slate-300 transition-colors" title="Refresh">
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingPaths.has(treeRoot) ? "animate-spin" : ""}`} />
                  </button>
                  <button onClick={() => setSidebarOpen(false)}
                    className="p-1 rounded hover:bg-white/8 text-slate-600 hover:text-slate-300 transition-colors" title="Collapse">
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <input ref={uploadInputRef} type="file" multiple className="hidden" onChange={e => handleUpload(e.target.files)} />

              {/* Project quick-jump tabs */}
              <div className="flex items-center px-2 pt-1.5 pb-1 gap-0.5 flex-shrink-0">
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
                      className={`flex-1 text-center text-[10px] font-medium py-0.5 rounded transition-colors ${isActive ? `${r.color} bg-white/8` : "text-slate-600 hover:text-slate-400 hover:bg-white/4"}`}>
                      {r.label}
                    </button>
                  );
                })}
              </div>

              {/* Search */}
              <div className="px-2 pb-1 flex-shrink-0">
                <div className={`flex items-center gap-1.5 rounded border text-xs px-2 py-0.5 transition-all ${searchFocus ? "bg-white/6 border-white/12" : "bg-white/3 border-transparent"}`}>
                  <Search className="w-3 h-3 text-slate-600 flex-shrink-0" />
                  <input value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                    onFocus={() => setSearchFocus(true)} onBlur={() => setSearchFocus(false)}
                    placeholder="Search…" className="bg-transparent text-slate-300 placeholder-slate-600 outline-none w-full text-[12px] py-0.5" />
                  {searchQuery && <button onClick={() => setSearchQuery("")}><X className="w-3 h-3 text-slate-600 hover:text-white" /></button>}
                </div>
              </div>

              {/* Flash message */}
              {fmMsg && (
                <div className={`mx-2 mb-1 px-2 py-1 rounded text-[11px] flex items-center gap-1.5 flex-shrink-0 ${fmMsg.type === "success" ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-400"}`}>
                  {fmMsg.type === "success" ? <Check className="w-3 h-3 flex-shrink-0" /> : <AlertTriangle className="w-3 h-3 flex-shrink-0" />}
                  <span className="truncate">{fmMsg.text}</span>
                </div>
              )}

              {/* New folder inline */}
              {mkdirMode && (
                <div className="flex items-center gap-1.5 mx-2 mb-1 px-2 py-1 rounded bg-white/4 border border-white/8 flex-shrink-0">
                  <Folder className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                  <input autoFocus type="text" value={mkdirName} onChange={e => setMkdirName(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter") mkdir(); if (e.key === "Escape") setMkdirMode(false); }}
                    placeholder="folder-name" className="flex-1 bg-transparent text-white text-[12px] outline-none min-w-0" />
                  <button onClick={mkdir} className="p-0.5 rounded bg-emerald-600/80 text-white"><Check className="w-3 h-3" /></button>
                  <button onClick={() => setMkdirMode(false)} className="p-0.5 rounded text-slate-500 hover:text-white"><X className="w-3 h-3" /></button>
                </div>
              )}

              {/* Upload status */}
              {uploading && (
                <div className="mx-2 mb-1 px-2 py-1 rounded bg-blue-500/10 text-blue-400 text-[11px] flex items-center gap-1.5 flex-shrink-0">
                  <Loader2 className="w-3 h-3 animate-spin flex-shrink-0" />
                  <span className="truncate">{uploadProgress || "Uploading…"}</span>
                </div>
              )}

              {/* Tree */}
              <div
                className="flex-1 overflow-y-auto overflow-x-hidden"
                onDragOver={e => e.preventDefault()}
                onDrop={handleDrop}
              >
                {loadingPaths.has(treeRoot) && !dirCache.has(treeRoot) ? (
                  <div className="flex items-center justify-center py-12 text-slate-600 text-xs gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading…
                  </div>
                ) : (
                  <div className="py-0.5">
                    {renderTree(treeRoot, 0)}
                  </div>
                )}
              </div>

              {/* Status bar */}
              <div className="flex items-center justify-between px-2 py-1 border-t border-white/4 text-[10px] text-slate-700 flex-shrink-0">
                <span>{(dirCache.get(treeRoot) ?? []).length} items in root</span>
                {editorEntry && <span className="text-slate-700 font-mono truncate max-w-[100px]">{editorEntry.ext}</span>}
              </div>
            </>
          ) : (
            /* Collapsed sidebar — icon-only column */
            <div className="flex flex-col items-center py-2 gap-1.5">
              <button onClick={() => setSidebarOpen(true)}
                className="p-1.5 rounded hover:bg-white/8 text-slate-600 hover:text-white transition-colors" title="Expand sidebar">
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => { setActiveDir(treeRoot); setNewFileName(""); setNewFileOpen(true); }}
                className="p-1.5 rounded hover:bg-white/8 text-slate-600 hover:text-white transition-colors" title="New file">
                <FilePlus className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => setSidebarOpen(true)}
                className="p-1.5 rounded hover:bg-white/8 text-slate-600 hover:text-white transition-colors" title="Browse files">
                <Folder className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* ── Center: Code Editor ── */}
        <div className="flex flex-col flex-1 overflow-hidden min-w-0">
          {/* Editor tab bar */}
          <div className="flex items-center bg-[#161b22] border-b border-white/6 flex-shrink-0 px-1 h-8">
            {editorEntry ? (
              <div className="flex items-center gap-1.5 px-3 py-1 bg-[#0d1117] border-t border-t-pink-500/80 text-xs text-white h-full">
                {fileIcon(editorEntry, true)}
                <span className="font-mono">{editorEntry.name}</span>
                {editorDirty && <span className="w-1.5 h-1.5 rounded-full bg-white/50 flex-shrink-0" title="Unsaved" />}
                <button onClick={() => setEditorEntry(null)} className="p-0.5 rounded hover:bg-white/10 text-slate-500 hover:text-white transition ml-0.5">
                  <X className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <span className="text-xs text-slate-600 px-3 italic">No file open</span>
            )}
            <div className="flex-1" />
            {editorEntry && (
              <button onClick={() => setEditorFullscreen(o => !o)} className="p-1.5 rounded text-slate-600 hover:text-white hover:bg-white/8 transition mr-1" title={editorFullscreen ? "Exit fullscreen" : "Fullscreen"}>
                {editorFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>

          {/* Monaco editor */}
          <div className="flex-1 overflow-hidden relative">
            {editorLoading ? (
              <div className="flex items-center justify-center h-full gap-2 text-slate-600">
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
                  <Code2 className="w-7 h-7 text-slate-700" />
                </div>
                <div className="text-center">
                  <p className="text-sm font-medium text-slate-500">No file open</p>
                  <p className="text-xs text-slate-700 mt-1">Click a file in the tree to start editing</p>
                </div>
              </div>
            )}
          </div>

          {/* Editor status bar */}
          <div className="flex items-center gap-3 px-3 py-0.5 bg-[#0d1117] border-t border-white/4 flex-shrink-0">
            <span className="text-[10px] text-slate-700 font-mono">Svify IDE</span>
            {editorEntry && <><span className="text-[10px] text-slate-700">·</span><span className="text-[10px] text-slate-600 font-mono">{monacoLang(editorEntry.ext)}</span><span className="text-[10px] text-slate-700">·</span><span className="text-[10px] text-slate-600">{editorEntry.sizeHuman}</span>{editorDirty && <span className="text-[10px] text-amber-600">● unsaved</span>}</>}
            <div className="flex-1" />
            <div className="flex items-center gap-1"><div className="w-1.5 h-1.5 rounded-full bg-emerald-500" /><span className="text-[10px] text-slate-700">Live</span></div>
          </div>
        </div>

        {/* ── Right: Live Preview ── */}
        {previewOpen && (
          <div className={`flex flex-col border-l border-white/6 bg-[#161b22] flex-shrink-0 ${previewDevice === "phone" ? "w-[300px]" : "w-[420px]"}`} style={{ minWidth: 280 }}>
            {/* App switcher + device controls */}
            <div className="flex items-center gap-1 px-2 py-1.5 border-b border-white/6 flex-shrink-0">
              <div className="flex items-center bg-white/4 rounded-lg p-0.5 gap-0.5 mr-1">
                <button onClick={() => { setPreviewApp("svify"); if (previewIframeRef.current) previewIframeRef.current.src = svifyUrl; }}
                  className={`px-2.5 py-0.5 rounded-md text-[11px] font-medium transition-all ${previewApp === "svify" ? "bg-pink-500 text-white shadow" : "text-slate-500 hover:text-slate-300"}`}>
                  Svify
                </button>
                <button onClick={() => { setPreviewApp("admin"); if (previewIframeRef.current) previewIframeRef.current.src = adminUrl; }}
                  className={`px-2.5 py-0.5 rounded-md text-[11px] font-medium transition-all ${previewApp === "admin" ? "bg-violet-500 text-white shadow" : "text-slate-500 hover:text-slate-300"}`}>
                  Admin
                </button>
              </div>
              <div className="flex-1" />
              <button onClick={() => setPreviewDevice("phone")} className={`p-1.5 rounded transition ${previewDevice === "phone" ? "bg-white/10 text-white" : "text-slate-600 hover:text-slate-400"}`} title="Phone"><Smartphone className="w-3.5 h-3.5" /></button>
              <button onClick={() => setPreviewDevice("desktop")} className={`p-1.5 rounded transition ${previewDevice === "desktop" ? "bg-white/10 text-white" : "text-slate-600 hover:text-slate-400"}`} title="Desktop"><Monitor className="w-3.5 h-3.5" /></button>
              <button onClick={() => { if (previewIframeRef.current) previewIframeRef.current.src = previewUrl; }} className="p-1.5 rounded text-slate-600 hover:text-slate-400 transition" title="Refresh"><RefreshCw className="w-3.5 h-3.5" /></button>
              <a href={previewUrl} target="_blank" rel="noopener noreferrer" className="p-1.5 rounded text-slate-600 hover:text-slate-400 transition" title="Open in new tab"><ExternalLink className="w-3.5 h-3.5" /></a>
            </div>
            <div className="flex-1 overflow-hidden flex items-center justify-center bg-[#0d1117] p-2">
              {previewDevice === "phone" ? (
                <div className="relative flex-shrink-0" style={{ width: 256, height: "calc(100% - 8px)" }}>
                  <div className="absolute inset-0 rounded-[26px] border-2 border-white/15 overflow-hidden shadow-xl shadow-black/60 bg-black">
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 w-16 h-4 bg-black rounded-b-xl z-10 flex items-center justify-center">
                      <div className="w-10 h-0.5 bg-white/10 rounded-full" />
                    </div>
                    <iframe ref={previewIframeRef} src={previewUrl} className="w-full h-full border-0 mt-4" title={`${previewApp === "svify" ? "Svify" : "Admin"} Mobile Preview`} />
                  </div>
                </div>
              ) : (
                <div className="w-full h-full rounded-lg overflow-hidden border border-white/8 shadow-lg">
                  <div className="h-6 bg-[#1e242c] border-b border-white/6 flex items-center px-2 gap-1.5 flex-shrink-0">
                    <div className="w-2 h-2 rounded-full bg-red-500/60" /><div className="w-2 h-2 rounded-full bg-amber-500/60" /><div className="w-2 h-2 rounded-full bg-emerald-500/60" />
                    <div className="flex-1 mx-2 h-3.5 bg-white/5 rounded-full flex items-center px-2"><span className="text-[9px] text-slate-600 truncate">{previewUrl}</span></div>
                  </div>
                  <iframe ref={previewIframeRef} src={previewUrl} className="w-full border-0" style={{ height: "calc(100% - 24px)" }} title={`${previewApp === "svify" ? "Svify" : "Admin"} Desktop Preview`} />
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── AI Agent Panel ── */}
      {chatOpen && (
        <div className="border-t border-white/6 bg-[#161b22] flex-shrink-0 flex flex-col" style={{ height: 320 }}>
          <div className="flex items-center gap-2 px-4 py-1.5 border-b border-white/6 flex-shrink-0">
            <div className="w-5 h-5 rounded-full bg-gradient-to-br from-pink-500 to-violet-600 flex items-center justify-center">
              <Bot className="w-3 h-3 text-white" />
            </div>
            <span className="text-xs font-semibold text-white">Svify Agent</span>
            {editorEntry && <span className="text-[10px] text-slate-600">· {editorEntry.name}</span>}
            <div className="flex-1" />
            {chatMessages.length > 0 && <button onClick={() => setChatMessages([])} className="text-[10px] text-slate-600 hover:text-slate-400 transition flex items-center gap-1"><RotateCcw className="w-3 h-3" /> Clear</button>}
            <button onClick={() => setChatOpen(false)} className="p-1 rounded hover:bg-white/8 text-slate-600 hover:text-white transition"><X className="w-3.5 h-3.5" /></button>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-3">
            {chatMessages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full gap-3 text-center">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-pink-500/20 to-violet-600/20 border border-pink-500/10 flex items-center justify-center">
                  <Zap className="w-5 h-5 text-pink-400" />
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-400">Svify Agent ready</p>
                  <p className="text-xs text-slate-600 mt-1">Open a file or attach an image · Agent can edit code and answer questions</p>
                </div>
                <div className="flex flex-wrap gap-1.5 justify-center">
                  {["Explain this file", "Fix TypeScript errors", "Add dark mode toggle", "Refactor this component"].map(s => (
                    <button key={s} onClick={() => setChatInput(s)}
                      className="px-2.5 py-1 rounded-full bg-white/4 hover:bg-white/8 border border-white/6 text-xs text-slate-400 hover:text-white transition">{s}</button>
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
                        <span className="text-xs text-slate-500 font-medium">Svify Agent</span>
                      </div>
                      <div className="ml-7">
                        {msg.content ? (
                          <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">{msg.content}<span className="animate-pulse">▋</span></p>
                        ) : (
                          <div className="flex items-center gap-1.5 text-slate-600"><Loader2 className="w-3.5 h-3.5 animate-spin" /><span className="text-xs">Thinking…</span></div>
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

          {/* Pending attachments */}
          {pendingAttachments.length > 0 && (
            <div className="flex items-center gap-2 px-3 py-1.5 border-t border-white/5 flex-shrink-0 flex-wrap">
              {pendingAttachments.map((a, i) => (
                <div key={i} className="flex items-center gap-1 bg-white/8 border border-white/10 rounded-lg px-2 py-1 text-xs text-slate-300">
                  {a.isImage ? <Image className="w-3 h-3 text-blue-400" /> : <File className="w-3 h-3 text-slate-400" />}
                  <span className="max-w-[80px] truncate">{a.name}</span>
                  <button onClick={() => setPendingAttachments(prev => prev.filter((_, j) => j !== i))} className="text-slate-500 hover:text-red-400 transition ml-0.5">
                    <XCircle className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-end gap-2 px-3 pb-3 pt-2 border-t border-white/6 flex-shrink-0">
            <input ref={attachInputRef} type="file" multiple accept="image/*,.ts,.tsx,.js,.jsx,.css,.json,.md,.txt,.py,.go,.rs" className="hidden"
              onChange={e => { handleAttachFiles(e.target.files); e.target.value = ""; }} />
            <button onClick={() => attachInputRef.current?.click()}
              className="flex-shrink-0 w-8 h-8 rounded-xl bg-white/6 hover:bg-white/10 border border-white/10 flex items-center justify-center text-slate-500 hover:text-white transition" title="Attach file or image">
              <Paperclip className="w-4 h-4" />
            </button>
            <textarea value={chatInput} onChange={e => setChatInput(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
              placeholder={editorEntry ? `Ask about ${editorEntry.name}…` : "Ask Svify Agent anything…"}
              rows={1} className="flex-1 bg-white/5 border border-white/10 text-white text-sm rounded-xl px-3 py-2 outline-none focus:border-pink-500/40 resize-none placeholder-slate-600 leading-relaxed" style={{ maxHeight: 80 }} />
            <button onClick={sendMessage} disabled={(!chatInput.trim() && pendingAttachments.length === 0) || chatLoading}
              className="flex-shrink-0 w-8 h-8 rounded-xl bg-pink-600 hover:bg-pink-500 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition">
              {chatLoading ? <Loader2 className="w-4 h-4 text-white animate-spin" /> : <Send className="w-4 h-4 text-white" />}
            </button>
          </div>
        </div>
      )}

      {/* ── Context Menu ── */}
      {contextMenu && (
        <div className="fixed z-50 bg-[#1a1a1a] border border-white/10 rounded-xl shadow-2xl py-1 text-sm min-w-48 overflow-hidden"
          style={{ left: contextMenu.x, top: contextMenu.y }} onClick={e => e.stopPropagation()}>
          {contextMenu.entry.type === "file" && (
            <button onClick={() => { openFile(contextMenu.entry, contextMenu.fullPath); setContextMenu(null); }}
              className="w-full flex items-center gap-2.5 px-3 py-1.5 text-slate-200 hover:bg-white/6 transition text-left text-[13px]">
              <Code className="w-3.5 h-3.5 text-blue-400" /> Open in Editor
            </button>
          )}
          {contextMenu.entry.ext.toLowerCase() === ".zip" && (
            <button onClick={() => { unzip(contextMenu.fullPath, contextMenu.entry.name); setContextMenu(null); }} disabled={!!unzipping}
              className="w-full flex items-center gap-2.5 px-3 py-1.5 text-slate-200 hover:bg-white/6 transition text-left text-[13px] disabled:opacity-50">
              <PackageOpen className="w-3.5 h-3.5 text-yellow-400" /> {unzipping === contextMenu.fullPath ? "Extracting…" : "Extract Here"}
            </button>
          )}
          <div className="border-t border-white/6 my-1" />
          <button onClick={() => { setMoveItemsState([contextMenu.fullPath]); setMoveDestination(contextMenu.parentPath); setMoveOpen(true); setContextMenu(null); }}
            className="w-full flex items-center gap-2.5 px-3 py-1.5 text-slate-200 hover:bg-white/6 transition text-left text-[13px]">
            <FolderInput className="w-3.5 h-3.5 text-blue-400" /> Move to…
          </button>
          <button onClick={() => { zipCompress([contextMenu.fullPath], contextMenu.entry.name.replace(/\.[^.]+$/, "") + ".zip", contextMenu.parentPath); setContextMenu(null); }} disabled={zipping}
            className="w-full flex items-center gap-2.5 px-3 py-1.5 text-slate-200 hover:bg-white/6 transition text-left text-[13px] disabled:opacity-50">
            <FileArchive className="w-3.5 h-3.5 text-amber-400" /> Compress to ZIP
          </button>
          {contextMenu.entry.type === "file" && (
            <button onClick={() => { downloadFile(contextMenu.entry.name, contextMenu.fullPath); setContextMenu(null); }}
              className="w-full flex items-center gap-2.5 px-3 py-1.5 text-slate-200 hover:bg-white/6 transition text-left text-[13px]">
              <Download className="w-3.5 h-3.5 text-emerald-400" /> Download
            </button>
          )}
          <div className="border-t border-white/6 my-1" />
          <button onClick={() => { setRenameTarget(contextMenu.fullPath); setRenameValue(contextMenu.entry.name); setContextMenu(null); }}
            className="w-full flex items-center gap-2.5 px-3 py-1.5 text-slate-200 hover:bg-white/6 transition text-left text-[13px]">
            <Pencil className="w-3.5 h-3.5 text-amber-400" /> Rename
          </button>
          <button onClick={() => { setDeleteTarget({ path: contextMenu.fullPath, name: contextMenu.entry.name }); setContextMenu(null); }}
            className="w-full flex items-center gap-2.5 px-3 py-1.5 text-red-400 hover:bg-red-500/10 transition text-left text-[13px]">
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </button>
        </div>
      )}

      {/* ── ZIP Progress Modal ── */}
      {zipProgress && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
          <div className="bg-[#151515] border border-white/10 rounded-2xl p-6 w-full max-w-md mx-4 shadow-2xl">
            <div className="flex items-start gap-3 mb-5">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${zipProgress.phase === "done" ? "bg-emerald-500/20" : zipProgress.phase === "error" ? "bg-red-500/20" : "bg-amber-500/20"}`}>
                {zipProgress.phase === "done" ? <Check className="w-5 h-5 text-emerald-400" /> : zipProgress.phase === "error" ? <AlertTriangle className="w-5 h-5 text-red-400" /> : <FileArchive className="w-5 h-5 text-amber-400 animate-pulse" />}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-white truncate">{zipProgress.phase === "done" ? "Compression complete" : zipProgress.phase === "error" ? "Compression failed" : `Compressing to ${zipProgress.archiveName}`}</h3>
                <p className="text-xs text-slate-500 mt-0.5 truncate">{zipProgress.phase === "done" && zipProgress.doneInfo ? `Saved as ${zipProgress.doneInfo.archiveName}` : zipProgress.phase === "error" ? zipProgress.errorMsg : zipProgress.archiveName}</p>
              </div>
              {zipProgress.phase === "running" && <button onClick={() => abortZipRef.current?.abort()} className="w-7 h-7 rounded-lg bg-white/5 hover:bg-red-500/20 text-slate-400 hover:text-red-400 flex items-center justify-center transition"><X className="w-4 h-4" /></button>}
            </div>
            <div className="mb-4">
              <div className="flex justify-between text-xs text-slate-500 mb-1.5"><span>{zipProgress.phase === "done" ? "100%" : `${zipProgress.percent}%`}</span><span>{zipProgress.processedEntries}/{zipProgress.totalEntries} files</span></div>
              <div className="h-2 bg-white/5 rounded-full overflow-hidden"><div className={`h-full rounded-full transition-all duration-300 ${zipProgress.phase === "done" ? "bg-emerald-500" : zipProgress.phase === "error" ? "bg-red-500" : "bg-gradient-to-r from-amber-500 to-pink-500"}`} style={{ width: `${zipProgress.phase === "done" ? 100 : zipProgress.percent}%` }} /></div>
            </div>
            {zipProgress.phase === "running" && zipProgress.currentFile && (
              <div className="flex items-center gap-2 px-3 py-2 bg-white/3 rounded-lg mb-4"><File className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" /><span className="text-xs text-slate-400 truncate font-mono">{zipProgress.currentFile}</span></div>
            )}
            {(zipProgress.phase === "done" || zipProgress.phase === "error") && (
              <div className="flex justify-end"><button onClick={() => setZipProgress(null)} className="px-4 py-1.5 rounded-lg bg-white/8 hover:bg-white/12 text-slate-300 text-sm transition">Close</button></div>
            )}
          </div>
        </div>
      )}

      {/* ── Delete Confirm ── */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-[#151515] border border-white/10 rounded-2xl p-6 w-full max-w-sm mx-4 shadow-2xl">
            <h3 className="text-sm font-semibold text-white mb-2">Delete "{deleteTarget.name}"?</h3>
            <p className="text-xs text-slate-500 mb-5">This action cannot be undone.</p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDeleteTarget(null)} className="px-4 py-1.5 rounded-lg bg-white/8 hover:bg-white/12 text-slate-300 text-sm transition">Cancel</button>
              <button onClick={() => deleteEntry(deleteTarget.path, deleteTarget.name)} className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm transition">Delete</button>
            </div>
          </div>
        </div>
      )}

      {/* ── New File Modal ── */}
      {newFileOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-[#151515] border border-white/10 rounded-2xl p-6 w-full max-w-sm mx-4 shadow-2xl">
            <h3 className="text-sm font-semibold text-white mb-1">New File</h3>
            <p className="text-xs text-slate-500 mb-4">in <span className="font-mono text-slate-400">{activeDir.replace(treeRoot, "") || "/"}</span></p>
            <input autoFocus type="text" value={newFileName} onChange={e => setNewFileName(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") createNewFile(); if (e.key === "Escape") setNewFileOpen(false); }}
              className="w-full bg-white/5 border border-white/10 text-white rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50 mb-4 font-mono" placeholder="filename.tsx" />
            <div className="flex justify-end gap-2">
              <button onClick={() => setNewFileOpen(false)} className="px-4 py-1.5 rounded-lg bg-white/8 hover:bg-white/12 text-slate-300 text-sm transition">Cancel</button>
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
          <div className="bg-[#151515] border border-white/10 rounded-2xl p-6 w-full max-w-sm mx-4 shadow-2xl">
            <h3 className="text-sm font-semibold text-white mb-2">Move {moveItems.length} item(s)</h3>
            <p className="text-xs text-slate-500 mb-3">Destination path:</p>
            <input autoFocus type="text" value={moveDestination} onChange={e => setMoveDestination(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") confirmMove(); if (e.key === "Escape") setMoveOpen(false); }}
              className="w-full bg-white/5 border border-white/10 text-white rounded-lg px-3 py-2 text-sm outline-none focus:border-blue-500/50 mb-4 font-mono" placeholder="/artifacts/svify/src/components" />
            <div className="flex justify-end gap-2">
              <button onClick={() => setMoveOpen(false)} className="px-4 py-1.5 rounded-lg bg-white/8 hover:bg-white/12 text-slate-300 text-sm transition">Cancel</button>
              <button onClick={confirmMove} disabled={!moveDestination.trim()} className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm transition disabled:opacity-50">Move</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
