import { useEffect, useState, useRef, useCallback } from "react";
import Editor from "@monaco-editor/react";
import { apiFetch, apiJSON, getToken } from "@/lib/api";
import {
  Monitor, Smartphone, Save, RefreshCw, Bot, Send, X, ChevronLeft, ChevronRight,
  Zap, Check, Loader2, Code2, RotateCcw, Copy, ExternalLink, Eye,
  Folder, FileText, File, Image, Music, Video, Archive, Code,
  Upload, Trash2, Download, Plus, ArrowLeft, AlertTriangle,
  Pencil, FileArchive, Maximize2, Minimize2, PackageOpen,
  FolderInput, FilePlus, FilePlus2, Search, Paperclip, XCircle,
} from "lucide-react";

// ── Types ────────────────────────────────────────────────────────────────────

interface Entry {
  name: string; type: "file" | "dir"; size: number;
  sizeHuman: string; modified: string; ext: string;
}
interface BreadcrumbItem { name: string; path: string }
interface DirListing { path: string; entries: Entry[]; breadcrumb: BreadcrumbItem[] }
interface ContextMenu { x: number; y: number; entry: Entry }
interface ZipProgress {
  percent: number; processedBytes: number; totalBytes: number; bytesPerSec: number;
  currentFile: string; processedEntries: number; totalEntries: number;
  phase: "running" | "done" | "error"; archiveName: string;
  doneInfo?: { archiveName: string; size: number; sizeHuman: string; path: string };
  errorMsg?: string;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  pending?: boolean;
  attachments?: Attachment[];
}
interface Attachment {
  name: string; mimeType: string;
  data: string; // base64 for images, raw text for code
  isImage: boolean;
}

// ── Constants ────────────────────────────────────────────────────────────────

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

// ── Main Component ────────────────────────────────────────────────────────────

// ── Quick-access project roots ────────────────────────────────────────────────
const PROJECT_ROOTS = [
  { label: "Svify", path: "/artifacts/svify/src", color: "text-pink-400" },
  { label: "Admin", path: "/artifacts/admin/src", color: "text-violet-400" },
  { label: "API",   path: "/artifacts/api-server/src", color: "text-emerald-400" },
  { label: "Root",  path: "/",                   color: "text-slate-400" },
];

const DEFAULT_PATH = "/artifacts/svify/src";

export default function InterfacePage() {

  // ── File Manager state ────────────────────────────────────────────────────
  const [fmPath, setFmPath] = useState(DEFAULT_PATH);
  const [listing, setListing] = useState<DirListing | null>(null);
  const [fmLoading, setFmLoading] = useState(false);
  const [fmMsg, setFmMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [deleteBulkConfirm, setDeleteBulkConfirm] = useState(false);
  const [deletingBulk, setDeletingBulk] = useState(false);
  const [mkdirMode, setMkdirMode] = useState(false);
  const [mkdirName, setMkdirName] = useState("");
  const [renameTarget, setRenameTarget] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState("");
  const [contextMenu, setContextMenu] = useState<ContextMenu | null>(null);
  const [zipping, setZipping] = useState(false);
  const [unzipping, setUnzipping] = useState<string | null>(null);
  const [zipProgress, setZipProgress] = useState<ZipProgress | null>(null);
  const [newFileOpen, setNewFileOpen] = useState(false);
  const [newFileName, setNewFileName] = useState("untitled.txt");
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

  // ── Flash message ──────────────────────────────────────────────────────────
  const flash = (text: string, type: "success" | "error" = "success") => {
    setFmMsg({ text, type });
    setTimeout(() => setFmMsg(null), 4000);
  };

  // ── File Manager logic ────────────────────────────────────────────────────

  const loadDir = useCallback(async (p: string = fmPath) => {
    setFmLoading(true);
    setSelected(new Set());
    setSearchQuery("");
    try {
      const data: DirListing = await apiJSON(`/admin/files?path=${encodeURIComponent(p)}`);
      setListing(data);
      setFmPath(p);
    } catch (e: any) { flash(e.message, "error"); }
    finally { setFmLoading(false); }
  }, [fmPath]);

  useEffect(() => { loadDir(DEFAULT_PATH); }, []);

  useEffect(() => { const h = () => setContextMenu(null); window.addEventListener("click", h); return () => window.removeEventListener("click", h); }, []);

  const navigate = (p: string) => loadDir(p);

  const goUp = () => {
    if (fmPath === "/") return;
    const parts = fmPath.split("/").filter(Boolean);
    parts.pop();
    navigate(parts.length === 0 ? "/" : "/" + parts.join("/"));
  };

  const entryFullPath = (name: string) => fmPath === "/" ? `/${name}` : `${fmPath}/${name}`;

  const openFile = async (entry: Entry) => {
    if (!isTextFile(entry.ext) && !isImageFile(entry.ext)) { flash("This file type cannot be previewed.", "error"); return; }
    setEditorEntry(entry);
    setEditorPath(entryFullPath(entry.name));
    setEditorDirty(false);
    setEditorContent("");
    setEditorLive("");
    if (isTextFile(entry.ext)) {
      setEditorLoading(true);
      try {
        const r = await apiJSON(`/admin/files/read?path=${encodeURIComponent(entryFullPath(entry.name))}`);
        setEditorContent(r.content);
        setEditorLive(r.content);
      } catch (e: any) { setEditorContent(`// Error: ${e.message}`); }
      finally { setEditorLoading(false); }
    }
  };

  const clickEntry = (entry: Entry) => {
    if (entry.type === "dir") navigate(entryFullPath(entry.name));
    else openFile(entry);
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

  const downloadFile = (name: string) => {
    const token = getToken();
    fetch(`/api/admin/files/download?path=${encodeURIComponent(entryFullPath(name))}`, { headers: { Authorization: `Bearer ${token}` } })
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
      const form = new FormData(); form.append("file", file); form.append("path", fmPath);
      try {
        const token = getToken();
        const res = await fetch("/api/admin/files/upload", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
        if (!res.ok) throw new Error(await res.text());
        ok++;
      } catch (e: any) { flash(`Failed: ${e.message}`, "error"); }
    }
    setUploading(false); setUploadProgress("");
    if (ok > 0) flash(`Uploaded ${ok} file${ok > 1 ? "s" : ""}`);
    loadDir(fmPath);
  };

  const handleDrop = (e: React.DragEvent) => { e.preventDefault(); handleUpload(e.dataTransfer.files); };

  const toggleSelect = (name: string) => setSelected(prev => { const s = new Set(prev); s.has(name) ? s.delete(name) : s.add(name); return s; });

  const deleteEntry = async (name: string) => {
    try {
      await apiJSON(`/admin/files?path=${encodeURIComponent(entryFullPath(name))}`, { method: "DELETE" });
      flash(`Deleted "${name}"`);
      setDeleteTarget(null);
      if (editorEntry?.name === name) setEditorEntry(null);
      loadDir(fmPath);
    } catch (e: any) { flash(e.message, "error"); }
  };

  const deleteSelected = async () => {
    setDeletingBulk(true);
    let failed = 0;
    for (const name of selectedNames) {
      try {
        await apiJSON(`/admin/files?path=${encodeURIComponent(entryFullPath(name))}`, { method: "DELETE" });
        if (editorEntry?.name === name) setEditorEntry(null);
      } catch { failed++; }
    }
    setSelected(new Set()); setDeleteBulkConfirm(false); setDeletingBulk(false);
    flash(failed === 0 ? `Deleted ${selectedNames.length} item(s)` : `Deleted with ${failed} error(s)`, failed > 0 ? "error" : "success");
    loadDir(fmPath);
  };

  const mkdir = async () => {
    if (!mkdirName.trim()) return;
    try {
      await apiJSON(`/admin/files/mkdir`, { method: "POST", body: JSON.stringify({ path: fmPath, name: mkdirName.trim() }) });
      flash(`Created "${mkdirName}"`);
      setMkdirMode(false); setMkdirName(""); loadDir(fmPath);
    } catch (e: any) { flash(e.message, "error"); }
  };

  const rename = async () => {
    if (!renameTarget || !renameValue.trim()) return;
    try {
      await apiJSON(`/admin/files/rename`, { method: "POST", body: JSON.stringify({ path: entryFullPath(renameTarget), newName: renameValue.trim() }) });
      flash(`Renamed`);
      setRenameTarget(null); setRenameValue(""); loadDir(fmPath);
    } catch (e: any) { flash(e.message, "error"); }
  };

  const confirmMove = async () => {
    if (!moveDestination.trim() || !moveItems.length) return;
    let ok = 0;
    for (const name of moveItems) {
      try { await apiJSON(`/admin/files/move`, { method: "POST", body: JSON.stringify({ path: entryFullPath(name), destDir: moveDestination.trim() }) }); ok++; }
      catch (e: any) { flash(`Failed: ${e.message}`, "error"); }
    }
    if (ok > 0) flash(`Moved ${ok} item(s) to ${moveDestination}`);
    setMoveOpen(false); setMoveItemsState([]); setSelected(new Set()); loadDir(fmPath);
  };

  const createNewFile = async () => {
    if (!newFileName.trim()) return;
    setNewFileSaving(true);
    try {
      await apiJSON(`/admin/files/write`, { method: "POST", body: JSON.stringify({ path: entryFullPath(newFileName.trim()), content: newFileContent }) });
      flash(`Created "${newFileName}"`);
      setNewFileOpen(false); setNewFileName("untitled.txt"); setNewFileContent(""); loadDir(fmPath);
    } catch (e: any) { flash(e.message, "error"); }
    finally { setNewFileSaving(false); }
  };

  const unzip = async (entry: Entry) => {
    setUnzipping(entry.name);
    try {
      const r = await apiJSON(`/admin/files/unzip`, { method: "POST", body: JSON.stringify({ path: entryFullPath(entry.name) }) });
      flash(`Extracted ${r.entries} file(s) to ${r.extractedTo}`);
      loadDir(fmPath);
    } catch (e: any) { flash(e.message, "error"); }
    finally { setUnzipping(null); }
  };

  const zipCompress = async (fileNames: string[], archiveName = "archive.zip") => {
    const safeName = archiveName.replace(/\.zip$/i, "") + ".zip";
    const ctrl = new AbortController(); abortZipRef.current = ctrl;
    setZipping(true);
    setZipProgress({ percent: 0, processedBytes: 0, totalBytes: 0, bytesPerSec: 0, currentFile: "", processedEntries: 0, totalEntries: 0, phase: "running", archiveName: safeName });
    try {
      const token = getToken();
      const paths = fileNames.map(n => entryFullPath(n));
      const res = await fetch("/api/admin/files/zip", {
        method: "POST", signal: ctrl.signal,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ paths, archiveName: safeName, destDir: fmPath }),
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
            else if (ev.type === "done") { setZipProgress(p => p ? { ...p, percent: 100, phase: "done", doneInfo: { archiveName: ev.archiveName, size: ev.size, sizeHuman: ev.sizeHuman, path: ev.path } } : p); loadDir(fmPath); }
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
          reader.onload = () => {
            const b64 = (reader.result as string).split(",")[1];
            atts.push({ name: file.name, mimeType: file.type || "image/png", data: b64, isImage: true });
            resolve();
          };
          reader.readAsDataURL(file);
        } else {
          reader.onload = () => {
            atts.push({ name: file.name, mimeType: "text/plain", data: reader.result as string, isImage: false });
            resolve();
          };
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

  // ── Filtered entries ──────────────────────────────────────────────────────
  const selectedNames = Array.from(selected);
  const allNames = listing?.entries?.map(e => e.name) ?? [];
  const filteredEntries = searchQuery.trim()
    ? listing?.entries?.filter(e => e.name.toLowerCase().includes(searchQuery.toLowerCase())) ?? []
    : listing?.entries ?? [];

  const svifyUrl = `${window.location.origin}/svify/`;
  const adminUrl = `${window.location.origin}/admin/`;
  const previewUrl = previewApp === "svify" ? svifyUrl : adminUrl;

  return (
    <div className="h-full flex flex-col bg-[#0d1117] overflow-hidden">

      {/* ── Top Bar ── */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-white/6 bg-[#161b22] flex-shrink-0">
        <div className="w-5 h-5 rounded-md bg-gradient-to-br from-pink-500 to-violet-600 flex items-center justify-center flex-shrink-0">
          <Code2 className="w-3 h-3 text-white" />
        </div>
        <span className="text-sm font-semibold text-white mr-2">Svify IDE</span>

        {/* Breadcrumb in header */}
        <div className="flex items-center gap-0.5 text-xs text-slate-500 min-w-0 flex-1">
          {listing?.breadcrumb?.map((bc, i) => (
            <span key={bc.path} className="flex items-center gap-0.5">
              {i > 0 && <ChevronRight className="w-3 h-3 text-slate-700 flex-shrink-0" />}
              <button onClick={() => navigate(bc.path)}
                className={`hover:text-white transition truncate ${i === (listing.breadcrumb.length - 1) ? "text-slate-300" : "text-slate-500"}`}>
                {bc.name}
              </button>
            </span>
          ))}
          {editorEntry && <><span className="text-slate-700 mx-1">·</span><span className="text-slate-400 font-mono truncate">{editorEntry.name}</span>{editorDirty && <span className="w-1.5 h-1.5 rounded-full bg-amber-400 ml-1 flex-shrink-0" />}</>}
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

        {/* ── Left: File Library ── */}
        <div className={`flex flex-col border-r border-white/6 bg-[#161b22] flex-shrink-0 transition-all ${sidebarOpen ? "w-72" : "w-10"}`}>

          {/* Sidebar header + toolbar */}
          {sidebarOpen ? (
            <>
              <div className="flex items-center gap-1 px-2 py-1.5 border-b border-white/6 flex-shrink-0">
                {/* Search */}
                <div className={`flex items-center gap-1.5 flex-1 rounded-md border text-xs px-2 py-1 transition-all ${searchFocus ? "bg-white/8 border-white/15" : "bg-white/4 border-white/6"}`}>
                  <Search className="w-3 h-3 text-slate-500 flex-shrink-0" />
                  <input value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                    onFocus={() => setSearchFocus(true)} onBlur={() => setSearchFocus(false)}
                    placeholder="Search files…" className="bg-transparent text-slate-300 placeholder-slate-600 outline-none w-full" />
                  {searchQuery && <button onClick={() => setSearchQuery("")}><X className="w-3 h-3 text-slate-500 hover:text-white" /></button>}
                </div>
                <button onClick={() => setSidebarOpen(false)} className="p-1 rounded hover:bg-white/8 text-slate-600 hover:text-white transition flex-shrink-0" title="Collapse">
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Project quick-jump */}
              <div className="flex items-center gap-0.5 px-2 py-1 border-b border-white/4 flex-shrink-0">
                {PROJECT_ROOTS.map(r => {
                  const isActive = r.path === "/" 
                    ? !PROJECT_ROOTS.slice(0,-1).some(rr => fmPath.startsWith(rr.path))
                    : fmPath.startsWith(r.path);
                  return (
                    <button key={r.path} onClick={() => {
                      navigate(r.path);
                      if (r.label === "Svify") { setPreviewApp("svify"); if (previewIframeRef.current) previewIframeRef.current.src = `${window.location.origin}/svify/`; }
                      else if (r.label === "Admin") { setPreviewApp("admin"); if (previewIframeRef.current) previewIframeRef.current.src = `${window.location.origin}/admin/`; }
                    }}
                      className={`flex-1 text-center py-0.5 text-[10px] font-medium rounded transition hover:bg-white/8 ${isActive ? `${r.color} bg-white/6` : "text-slate-600 hover:text-slate-400"}`}>
                      {r.label}
                    </button>
                  );
                })}
              </div>

              {/* Action toolbar */}
              <div className="flex items-center gap-0.5 px-2 py-1.5 border-b border-white/6 flex-shrink-0 flex-wrap">
                <button onClick={() => { setNewFileOpen(true); setNewFileName("untitled.txt"); setNewFileContent(""); }}
                  className="flex items-center gap-1 px-1.5 py-1 rounded text-[11px] text-slate-400 hover:text-white hover:bg-white/6 transition" title="New file">
                  <FilePlus className="w-3.5 h-3.5" /> File
                </button>
                <button onClick={() => { setMkdirMode(true); setMkdirName(""); }}
                  className="flex items-center gap-1 px-1.5 py-1 rounded text-[11px] text-slate-400 hover:text-white hover:bg-white/6 transition" title="New folder">
                  <Plus className="w-3.5 h-3.5" /> Folder
                </button>
                <button onClick={() => uploadInputRef.current?.click()} disabled={uploading}
                  className="flex items-center gap-1 px-1.5 py-1 rounded text-[11px] text-pink-400 hover:text-pink-300 hover:bg-pink-500/10 transition disabled:opacity-50">
                  <Upload className="w-3.5 h-3.5" /> {uploading ? "…" : "Upload"}
                </button>
                <input ref={uploadInputRef} type="file" multiple className="hidden" onChange={e => handleUpload(e.target.files)} />
                <div className="flex-1" />
                {selectedNames.length > 0 && (
                  <>
                    <button onClick={() => { const n = selectedNames.length === 1 ? selectedNames[0].replace(/\.[^.]+$/, "") + ".zip" : "Archive.zip"; zipCompress(selectedNames, n); }}
                      disabled={zipping} className="p-1 rounded text-slate-500 hover:text-amber-400 hover:bg-white/6 transition disabled:opacity-40" title="Compress to ZIP">
                      <FileArchive className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => { setMoveItemsState(selectedNames); setMoveDestination(fmPath); setMoveOpen(true); }}
                      className="p-1 rounded text-slate-500 hover:text-blue-400 hover:bg-white/6 transition" title="Move">
                      <FolderInput className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => setDeleteBulkConfirm(true)}
                      className="p-1 rounded text-slate-500 hover:text-red-400 hover:bg-white/6 transition" title={`Delete ${selectedNames.length} selected`}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
                <button onClick={() => loadDir(fmPath)} className="p-1 rounded text-slate-600 hover:text-white hover:bg-white/6 transition" title="Refresh">
                  <RefreshCw className={`w-3.5 h-3.5 ${fmLoading ? "animate-spin" : ""}`} />
                </button>
              </div>

              {/* Breadcrumb navigation */}
              <div className="flex items-center gap-1 px-2 py-1 border-b border-white/4 flex-shrink-0">
                <button onClick={goUp} disabled={fmPath === "/"} className="p-0.5 rounded text-slate-600 hover:text-white disabled:opacity-30 transition">
                  <ArrowLeft className="w-3 h-3" />
                </button>
                <div className="flex items-center gap-0.5 flex-1 min-w-0 text-[10px]">
                  {listing?.breadcrumb?.map((bc, i) => (
                    <span key={bc.path} className="flex items-center gap-0.5">
                      {i > 0 && <ChevronRight className="w-2.5 h-2.5 text-slate-700 flex-shrink-0" />}
                      <button onClick={() => navigate(bc.path)}
                        className={`hover:text-white transition truncate max-w-[60px] ${i === (listing.breadcrumb.length - 1) ? "text-white font-medium" : "text-slate-500"}`}>
                        {bc.name}
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Flash message */}
              {fmMsg && (
                <div className={`mx-2 mt-1 px-2 py-1.5 rounded-lg text-xs flex items-center gap-1.5 flex-shrink-0 ${fmMsg.type === "success" ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-400"}`}>
                  {fmMsg.type === "success" ? <Check className="w-3 h-3 flex-shrink-0" /> : <AlertTriangle className="w-3 h-3 flex-shrink-0" />}
                  <span className="truncate">{fmMsg.text}</span>
                </div>
              )}

              {/* New folder inline input */}
              {mkdirMode && (
                <div className="flex items-center gap-1.5 px-2 py-1.5 border-b border-white/5 bg-white/3 flex-shrink-0">
                  <Folder className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                  <input autoFocus type="text" value={mkdirName} onChange={e => setMkdirName(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter") mkdir(); if (e.key === "Escape") setMkdirMode(false); }}
                    placeholder="Folder name…" className="flex-1 bg-transparent text-white text-xs outline-none min-w-0" />
                  <button onClick={mkdir} className="p-1 rounded bg-emerald-600 text-white"><Check className="w-3 h-3" /></button>
                  <button onClick={() => setMkdirMode(false)} className="p-1 rounded bg-white/5 text-slate-400"><X className="w-3 h-3" /></button>
                </div>
              )}

              {/* File list — drop zone */}
              <div className="flex-1 overflow-y-auto" onDragOver={e => e.preventDefault()} onDrop={handleDrop}>
                {fmLoading ? (
                  <div className="flex items-center justify-center h-20 text-slate-600 text-xs gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading…
                  </div>
                ) : filteredEntries.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-24 text-slate-600 text-xs gap-1.5">
                    <FilePlus2 className="w-6 h-6 opacity-30" />
                    <span>{searchQuery ? "No matches" : "Empty — drop files here"}</span>
                  </div>
                ) : (
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-[#161b22] z-10">
                      <tr className="text-[10px] text-slate-600 border-b border-white/5">
                        <th className="w-6 pl-2 pr-0.5 py-1.5">
                          <button onClick={() => setSelected(selected.size === listing?.entries.length ? new Set() : new Set(allNames))}
                            className="w-3.5 h-3.5 rounded border border-white/15 hover:border-pink-500/50 flex items-center justify-center transition mx-auto">
                            {selected.size === listing?.entries.length && selected.size > 0 && <span className="w-2 h-2 rounded-full bg-pink-500 block" />}
                          </button>
                        </th>
                        <th className="px-1.5 py-1.5 text-left font-medium">Name</th>
                        <th className="px-1.5 py-1.5 text-right font-medium w-16">Size</th>
                        <th className="px-1.5 py-1.5 w-16"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/3">
                      {filteredEntries.map(entry => {
                        const isSel = selected.has(entry.name);
                        const isOpen = editorEntry?.name === entry.name && editorPath === entryFullPath(entry.name);
                        return (
                          <tr key={entry.name}
                            className={`group cursor-pointer select-none transition ${isSel ? "bg-pink-500/8" : isOpen ? "bg-blue-500/5" : "hover:bg-white/3"}`}
                            onContextMenu={e => { e.preventDefault(); e.stopPropagation(); setContextMenu({ x: e.clientX, y: e.clientY, entry }); }}>
                            <td className="pl-2 pr-0.5 py-1.5 w-6" onClick={e => { e.stopPropagation(); toggleSelect(entry.name); }}>
                              <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center transition mx-auto ${isSel ? "bg-pink-500 border-pink-500" : "border-white/10 group-hover:border-white/30"}`}>
                                {isSel && <Check className="w-2.5 h-2.5 text-white" />}
                              </div>
                            </td>
                            <td className="px-1.5 py-1.5" onClick={() => clickEntry(entry)}>
                              <div className="flex items-center gap-1.5">
                                {fileIcon(entry, true)}
                                {renameTarget === entry.name ? (
                                  <input autoFocus type="text" value={renameValue}
                                    onClick={e => e.stopPropagation()}
                                    onChange={e => setRenameValue(e.target.value)}
                                    onKeyDown={e => { if (e.key === "Enter") rename(); if (e.key === "Escape") setRenameTarget(null); }}
                                    onBlur={() => { if (renameValue.trim() && renameValue !== renameTarget) rename(); else setRenameTarget(null); }}
                                    className="bg-white/10 border border-white/20 text-white rounded px-1.5 py-0.5 text-xs outline-none focus:border-pink-500/50 w-full" />
                                ) : (
                                  <span className={`truncate max-w-[110px] ${entry.type === "dir" ? "text-amber-100" : isOpen ? "text-blue-300" : "text-slate-200"}`}>
                                    {entry.name}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-1.5 py-1.5 text-right text-slate-600 tabular-nums">
                              {entry.type === "file" ? entry.sizeHuman : "—"}
                            </td>
                            <td className="px-1 py-1.5">
                              <div className="flex items-center justify-end gap-0.5 opacity-0 group-hover:opacity-100 transition">
                                <button onClick={e => { e.stopPropagation(); setMoveItemsState([entry.name]); setMoveDestination(fmPath); setMoveOpen(true); }}
                                  className="p-1 rounded text-slate-600 hover:text-blue-400 hover:bg-white/5 transition" title="Move"><FolderInput className="w-3 h-3" /></button>
                                {entry.type === "file" && <button onClick={e => { e.stopPropagation(); downloadFile(entry.name); }}
                                  className="p-1 rounded text-slate-600 hover:text-emerald-400 hover:bg-white/5 transition" title="Download"><Download className="w-3 h-3" /></button>}
                                <button onClick={e => { e.stopPropagation(); setRenameTarget(entry.name); setRenameValue(entry.name); }}
                                  className="p-1 rounded text-slate-600 hover:text-amber-400 hover:bg-white/5 transition" title="Rename"><Pencil className="w-3 h-3" /></button>
                                <button onClick={e => { e.stopPropagation(); setDeleteTarget(entry.name); }}
                                  className="p-1 rounded text-slate-600 hover:text-red-400 hover:bg-white/5 transition" title="Delete"><Trash2 className="w-3 h-3" /></button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Status bar */}
              <div className="flex items-center justify-between px-2 py-1 border-t border-white/5 text-[10px] text-slate-600 flex-shrink-0">
                <span>{filteredEntries.length} item{filteredEntries.length !== 1 ? "s" : ""}{searchQuery ? " found" : ""}</span>
                {selectedNames.length > 0 && <span className="text-pink-400">{selectedNames.length} selected</span>}
                <span className="font-mono truncate max-w-[80px]">{fmPath}</span>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center py-2 gap-2">
              <button onClick={() => setSidebarOpen(true)} className="p-1.5 rounded hover:bg-white/8 text-slate-600 hover:text-white transition">
                <Folder className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* ── Center: Code Editor ── */}
        <div className="flex flex-col flex-1 overflow-hidden min-w-0">
          {/* Editor tab bar */}
          <div className="flex items-center bg-[#1e242c] border-b border-white/6 flex-shrink-0 px-1 h-8">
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
                  <p className="text-xs text-slate-700 mt-1">Select a file from the File Library to start editing</p>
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
              {/* App toggle pills */}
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

          {/* Pending attachments preview */}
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
        <div className="fixed z-50 bg-[#1f1f1f] border border-white/10 rounded-lg shadow-2xl py-1 text-sm min-w-44"
          style={{ left: contextMenu.x, top: contextMenu.y }} onClick={e => e.stopPropagation()}>
          {contextMenu.entry.type === "file" && <button onClick={() => { openFile(contextMenu.entry); setContextMenu(null); }} className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-200 hover:bg-white/5 transition text-left"><Code className="w-3.5 h-3.5 text-blue-400" />Open in Editor</button>}
          {contextMenu.entry.ext.toLowerCase() === ".zip" && <button onClick={() => { unzip(contextMenu.entry); setContextMenu(null); }} disabled={!!unzipping} className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-200 hover:bg-white/5 transition text-left disabled:opacity-50"><PackageOpen className="w-3.5 h-3.5 text-yellow-400" />{unzipping === contextMenu.entry.name ? "Extracting…" : "Extract Here"}</button>}
          <div className="border-t border-white/5 my-1" />
          <button onClick={() => { setMoveItemsState([contextMenu.entry.name]); setMoveDestination(fmPath); setMoveOpen(true); setContextMenu(null); }} className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-200 hover:bg-white/5 transition text-left"><FolderInput className="w-3.5 h-3.5 text-blue-400" />Move to…</button>
          <button onClick={() => { zipCompress([contextMenu.entry.name], contextMenu.entry.name.replace(/\.[^.]+$/, "") + ".zip"); setContextMenu(null); }} disabled={zipping} className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-200 hover:bg-white/5 transition text-left disabled:opacity-50"><FileArchive className="w-3.5 h-3.5 text-amber-400" />Compress to ZIP</button>
          {contextMenu.entry.type === "file" && <button onClick={() => { downloadFile(contextMenu.entry.name); setContextMenu(null); }} className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-200 hover:bg-white/5 transition text-left"><Download className="w-3.5 h-3.5 text-emerald-400" />Download</button>}
          <div className="border-t border-white/5 my-1" />
          <button onClick={() => { setRenameTarget(contextMenu.entry.name); setRenameValue(contextMenu.entry.name); setContextMenu(null); }} className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-200 hover:bg-white/5 transition text-left"><Pencil className="w-3.5 h-3.5 text-amber-400" />Rename</button>
          <button onClick={() => { setDeleteTarget(contextMenu.entry.name); setContextMenu(null); }} className="w-full flex items-center gap-2.5 px-3 py-2 text-red-400 hover:bg-red-500/10 transition text-left"><Trash2 className="w-3.5 h-3.5" />Delete</button>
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
            <h3 className="text-sm font-semibold text-white mb-2">Delete "{deleteTarget}"?</h3>
            <p className="text-xs text-slate-500 mb-5">This action cannot be undone.</p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDeleteTarget(null)} className="px-4 py-1.5 rounded-lg bg-white/8 hover:bg-white/12 text-slate-300 text-sm transition">Cancel</button>
              <button onClick={() => deleteEntry(deleteTarget)} className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm transition">Delete</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Bulk Delete Confirm ── */}
      {deleteBulkConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-[#151515] border border-white/10 rounded-2xl p-6 w-full max-w-sm mx-4 shadow-2xl">
            <h3 className="text-sm font-semibold text-white mb-2">Delete {selectedNames.length} item(s)?</h3>
            <p className="text-xs text-slate-500 mb-5">This action cannot be undone.</p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDeleteBulkConfirm(false)} className="px-4 py-1.5 rounded-lg bg-white/8 hover:bg-white/12 text-slate-300 text-sm transition">Cancel</button>
              <button onClick={deleteSelected} disabled={deletingBulk} className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm transition disabled:opacity-50">
                {deletingBulk ? "Deleting…" : "Delete All"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── New File Modal ── */}
      {newFileOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-[#151515] border border-white/10 rounded-2xl p-6 w-full max-w-sm mx-4 shadow-2xl">
            <h3 className="text-sm font-semibold text-white mb-4">New File</h3>
            <input autoFocus type="text" value={newFileName} onChange={e => setNewFileName(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") createNewFile(); if (e.key === "Escape") setNewFileOpen(false); }}
              className="w-full bg-white/5 border border-white/10 text-white rounded-lg px-3 py-2 text-sm outline-none focus:border-pink-500/50 mb-4" placeholder="filename.tsx" />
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
              className="w-full bg-white/5 border border-white/10 text-white rounded-lg px-3 py-2 text-sm font-mono outline-none focus:border-pink-500/50 mb-4" placeholder="/path/to/folder" />
            <div className="flex justify-end gap-2">
              <button onClick={() => setMoveOpen(false)} className="px-4 py-1.5 rounded-lg bg-white/8 hover:bg-white/12 text-slate-300 text-sm transition">Cancel</button>
              <button onClick={confirmMove} className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm transition">Move</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Editor Fullscreen ── */}
      {editorFullscreen && editorEntry && (
        <div className="fixed inset-0 z-50 bg-[#1e1e1e] flex flex-col">
          <div className="flex items-center justify-between px-4 py-2 bg-[#323233] border-b border-[#444] flex-shrink-0">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              {fileIcon(editorEntry, true)}
              <span className="font-mono">{editorPath}</span>
              {editorDirty && <span className="w-2 h-2 rounded-full bg-white/50" />}
            </div>
            <div className="flex items-center gap-2">
              {isTextFile(editorEntry.ext) && <button onClick={saveEditor} disabled={editorSaving || !editorDirty} className="flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-600 text-white text-xs transition disabled:opacity-40"><Save className="w-3 h-3" />{editorSaving ? "Saving…" : "Save"}</button>}
              <button onClick={() => setEditorFullscreen(false)} className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-white/10 transition"><Minimize2 className="w-3.5 h-3.5" /></button>
            </div>
          </div>
          <div className="flex-1 min-h-0">
            {isTextFile(editorEntry.ext) ? (
              <Editor height="100%" theme="vs-dark" language={monacoLang(editorEntry.ext)} value={editorLive}
                onChange={v => { setEditorLive(v ?? ""); setEditorDirty((v ?? "") !== editorContent); }}
                options={{ fontSize: 14, fontFamily: "JetBrains Mono, Fira Code, monospace", minimap: { enabled: true }, lineNumbers: "on", wordWrap: "on", padding: { top: 12 }, smoothScrolling: true, cursorBlinking: "smooth" }} />
            ) : isImageFile(editorEntry.ext) ? (
              <div className="flex items-center justify-center h-full bg-[#0d1117]">
                <img src={`/api/admin/files/download?path=${encodeURIComponent(editorPath)}&token=${getToken()}`} alt={editorEntry.name} className="max-w-full max-h-full object-contain rounded-lg" />
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
