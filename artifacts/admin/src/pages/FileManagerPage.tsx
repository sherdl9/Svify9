import { useEffect, useState, useRef, useCallback } from "react";
import Editor from "@monaco-editor/react";
import {
  Folder, FileText, File, Image, Music, Video, Archive, Code,
  ChevronRight, Upload, Trash2, Download, RefreshCw, Plus,
  ArrowLeft, AlertTriangle, Check, X, Pencil, Eye, FilePlus2,
  FileArchive, Maximize2, Minimize2, Save, PackageOpen,
  FolderInput, FilePlus
} from "lucide-react";
import { apiJSON, getToken } from "@/lib/api";

const API_BASE = "/admin";

interface Entry {
  name: string;
  type: "file" | "dir";
  size: number;
  sizeHuman: string;
  modified: string;
  ext: string;
}

interface BreadcrumbItem { name: string; path: string }

interface DirListing {
  path: string;
  entries: Entry[];
  breadcrumb: BreadcrumbItem[];
}

interface ContextMenu {
  x: number;
  y: number;
  entry: Entry;
}

interface ZipProgress {
  percent: number;
  processedBytes: number;
  totalBytes: number;
  bytesPerSec: number;
  currentFile: string;
  processedEntries: number;
  totalEntries: number;
  phase: "running" | "done" | "error";
  archiveName: string;
  doneInfo?: { archiveName: string; size: number; sizeHuman: string; path: string };
  errorMsg?: string;
}

const LANG_MAP: Record<string, string> = {
  ".js": "javascript", ".jsx": "javascript", ".ts": "typescript", ".tsx": "typescript",
  ".json": "json", ".html": "html", ".css": "css", ".scss": "scss",
  ".py": "python", ".go": "go", ".rs": "rust", ".java": "java", ".c": "c", ".cpp": "cpp",
  ".yaml": "yaml", ".yml": "yaml", ".toml": "toml", ".xml": "xml",
  ".sh": "shell", ".bash": "shell", ".zsh": "shell", ".sql": "sql",
  ".md": "markdown", ".ini": "ini", ".env": "shell", ".conf": "ini", ".cfg": "ini",
  ".csv": "plaintext", ".txt": "plaintext", ".log": "plaintext",
};

function monacoLang(ext: string): string {
  return LANG_MAP[ext.toLowerCase()] || "plaintext";
}

function fileIcon(entry: Entry) {
  if (entry.type === "dir") return <Folder className="w-4 h-4 text-amber-400" />;
  const ext = entry.ext.toLowerCase();
  if (ext === ".zip") return <FileArchive className="w-4 h-4 text-yellow-500" />;
  if ([".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg", ".ico"].includes(ext))
    return <Image className="w-4 h-4 text-blue-400" />;
  if ([".mp3", ".wav", ".flac", ".ogg", ".m4a"].includes(ext))
    return <Music className="w-4 h-4 text-purple-400" />;
  if ([".mp4", ".webm", ".mov", ".avi"].includes(ext))
    return <Video className="w-4 h-4 text-red-400" />;
  if ([".tar", ".gz", ".rar", ".7z", ".bz2"].includes(ext))
    return <Archive className="w-4 h-4 text-orange-400" />;
  if ([".ts", ".tsx", ".js", ".jsx", ".py", ".go", ".rs", ".json", ".yaml", ".toml", ".css", ".html"].includes(ext))
    return <Code className="w-4 h-4 text-emerald-400" />;
  if ([".txt", ".md", ".log", ".csv"].includes(ext))
    return <FileText className="w-4 h-4 text-slate-400" />;
  return <File className="w-4 h-4 text-slate-500" />;
}

function isTextFile(ext: string): boolean {
  return [
    ".txt", ".md", ".log", ".json", ".yaml", ".yml", ".toml", ".env",
    ".ts", ".tsx", ".js", ".jsx", ".py", ".go", ".rs", ".css", ".html",
    ".xml", ".sh", ".bash", ".sql", ".csv", ".ini", ".conf", ".cfg", ".zsh",
    ".scss", ".c", ".cpp", ".java", ".rb", ".php", ".swift", ".kt",
  ].includes(ext.toLowerCase());
}

export default function FileManagerPage() {
  const [path, setPath] = useState("/");
  const [listing, setListing] = useState<DirListing | null>(null);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [deleteBulkConfirm, setDeleteBulkConfirm] = useState(false);
  const [deletingBulk, setDeletingBulk] = useState(false);

  const [mkdirMode, setMkdirMode] = useState(false);
  const [mkdirName, setMkdirName] = useState("");

  const [renameTarget, setRenameTarget] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const [previewEntry, setPreviewEntry] = useState<Entry | null>(null);
  const [previewContent, setPreviewContent] = useState<string>("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [editContent, setEditContent] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [editorDirty, setEditorDirty] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [contextMenu, setContextMenu] = useState<ContextMenu | null>(null);
  const [zipping, setZipping] = useState(false);
  const [unzipping, setUnzipping] = useState<string | null>(null);
  const [zipProgress, setZipProgress] = useState<ZipProgress | null>(null);
  const abortZipRef = useRef<AbortController | null>(null);

  const [newFileOpen, setNewFileOpen] = useState(false);
  const [newFileName, setNewFileName] = useState("untitled.txt");
  const [newFileContent, setNewFileContent] = useState("");
  const [newFileSaving, setNewFileSaving] = useState(false);

  const [moveOpen, setMoveOpen] = useState(false);
  const [moveItems, setMoveItems_] = useState<string[]>([]);
  const [moveDestination, setMoveDestination] = useState("");

  const flash = (text: string, type: "success" | "error" = "success") => {
    setMsg({ text, type });
    setTimeout(() => setMsg(null), 4000);
  };

  // Close context menu on click outside
  useEffect(() => {
    const handler = () => setContextMenu(null);
    window.addEventListener("click", handler);
    return () => window.removeEventListener("click", handler);
  }, []);

  const load = useCallback(async (p: string = path) => {
    setLoading(true);
    setSelected(new Set());
    try {
      const data: DirListing = await apiJSON(`${API_BASE}/files?path=${encodeURIComponent(p)}`);
      setListing(data);
      setPath(p);
    } catch (e: any) {
      flash(e.message, "error");
    } finally {
      setLoading(false);
    }
  }, [path]);

  useEffect(() => { load("/"); }, []);

  const navigate = (p: string) => {
    setPreviewEntry(null);
    setFullScreen(false);
    load(p);
  };

  const openFile = async (entry: Entry) => {
    setPreviewEntry(entry);
    setEditorDirty(false);
    setPreviewContent("");
    if (isTextFile(entry.ext)) {
      setPreviewLoading(true);
      try {
        const entryPath = path === "/" ? `/${entry.name}` : `${path}/${entry.name}`;
        const r = await apiJSON(`${API_BASE}/files/read?path=${encodeURIComponent(entryPath)}`);
        setPreviewContent(r.content);
        setEditContent(r.content);
      } catch (e: any) {
        setPreviewContent(`[Error: ${e.message}]`);
        setEditContent("");
      } finally {
        setPreviewLoading(false);
      }
    }
  };

  const clickEntry = (entry: Entry) => {
    if (entry.type === "dir") {
      const newPath = path === "/" ? `/${entry.name}` : `${path}/${entry.name}`;
      navigate(newPath);
    } else {
      openFile(entry);
    }
  };

  const handleContextMenu = (e: React.MouseEvent, entry: Entry) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ x: e.clientX, y: e.clientY, entry });
  };

  const saveFile = async () => {
    if (!previewEntry) return;
    setEditSaving(true);
    try {
      const entryPath = path === "/" ? `/${previewEntry.name}` : `${path}/${previewEntry.name}`;
      await apiJSON(`${API_BASE}/files/write`, {
        method: "POST",
        body: JSON.stringify({ path: entryPath, content: editContent }),
      });
      setPreviewContent(editContent);
      setEditorDirty(false);
      flash("File saved");
    } catch (e: any) {
      flash(e.message, "error");
    } finally {
      setEditSaving(false);
    }
  };

  // Keyboard shortcut for save
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "s" && previewEntry) {
        e.preventDefault();
        saveFile();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [previewEntry, editContent]);

  const downloadFile = (name: string) => {
    const entryPath = path === "/" ? `/${name}` : `${path}/${name}`;
    const token = getToken();
    fetch(`/api/admin/files/download?path=${encodeURIComponent(entryPath)}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(r => r.blob())
      .then(blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = name;
        a.click();
        URL.revokeObjectURL(url);
      })
      .catch(e => flash(e.message, "error"));
  };

  const fmtSpeed = (bps: number): string => {
    if (bps >= 1024 * 1024) return `${(bps / 1024 / 1024).toFixed(1)} MB/s`;
    if (bps >= 1024) return `${(bps / 1024).toFixed(0)} KB/s`;
    return `${bps} B/s`;
  };

  const fmtBytes = (b: number): string => {
    if (b >= 1024 * 1024) return `${(b / 1024 / 1024).toFixed(1)} MB`;
    if (b >= 1024) return `${(b / 1024).toFixed(0)} KB`;
    return `${b} B`;
  };

  const zipCompress = async (fileNames: string[], archiveName = "archive.zip") => {
    const safeName = archiveName.replace(/\.zip$/i, "") + ".zip";
    const ctrl = new AbortController();
    abortZipRef.current = ctrl;
    setZipping(true);
    setZipProgress({
      percent: 0, processedBytes: 0, totalBytes: 0, bytesPerSec: 0,
      currentFile: "", processedEntries: 0, totalEntries: 0,
      phase: "running", archiveName: safeName,
    });
    try {
      const token = getToken();
      const paths = fileNames.map(n => path === "/" ? `/${n}` : `${path}/${n}`);
      const res = await fetch("/api/admin/files/zip", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ paths, archiveName: safeName, destDir: path }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || `HTTP ${res.status}`);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const ev = JSON.parse(line);
            if (ev.type === "start") {
              setZipProgress(p => p ? { ...p, totalEntries: ev.totalEntries, totalBytes: ev.totalBytes } : p);
            } else if (ev.type === "progress") {
              setZipProgress(p => p ? {
                ...p,
                percent: ev.percent,
                processedBytes: ev.processedBytes,
                totalBytes: ev.totalBytes,
                bytesPerSec: ev.bytesPerSec,
                currentFile: ev.currentFile,
                processedEntries: ev.processedEntries,
                totalEntries: ev.totalEntries,
              } : p);
            } else if (ev.type === "done") {
              setZipProgress(p => p ? {
                ...p, percent: 100, phase: "done",
                doneInfo: { archiveName: ev.archiveName, size: ev.size, sizeHuman: ev.sizeHuman, path: ev.path },
              } : p);
              load(path);
            } else if (ev.type === "error") {
              setZipProgress(p => p ? { ...p, phase: "error", errorMsg: ev.message } : p);
            }
          } catch {}
        }
      }
    } catch (e: any) {
      if (e.name === "AbortError") {
        setZipProgress(p => p ? { ...p, phase: "error", errorMsg: "Cancelled by user" } : p);
      } else {
        setZipProgress(p => p ? { ...p, phase: "error", errorMsg: e.message } : p);
      }
    } finally {
      setZipping(false);
      abortZipRef.current = null;
    }
  };

  const cancelZip = () => {
    abortZipRef.current?.abort();
  };

  const createNewFile = async () => {
    if (!newFileName.trim()) return;
    setNewFileSaving(true);
    const filePath = path === "/" ? `/${newFileName.trim()}` : `${path}/${newFileName.trim()}`;
    try {
      await apiJSON(`${API_BASE}/files/write`, {
        method: "POST",
        body: JSON.stringify({ path: filePath, content: newFileContent }),
      });
      flash(`Created "${newFileName.trim()}"`);
      setNewFileOpen(false);
      setNewFileName("untitled.txt");
      setNewFileContent("");
      load(path);
    } catch (e: any) {
      flash(e.message, "error");
    } finally {
      setNewFileSaving(false);
    }
  };

  const openMoveDialog = (names: string[]) => {
    setMoveItems_(names);
    setMoveDestination(path);
    setMoveOpen(true);
  };

  const confirmMove = async () => {
    if (!moveDestination.trim() || moveItems.length === 0) return;
    let successCount = 0;
    for (const name of moveItems) {
      const from = path === "/" ? `/${name}` : `${path}/${name}`;
      try {
        await apiJSON(`${API_BASE}/files/move`, {
          method: "POST",
          body: JSON.stringify({ path: from, destDir: moveDestination.trim() }),
        });
        successCount++;
      } catch (e: any) {
        flash(`Failed to move "${name}": ${e.message}`, "error");
      }
    }
    if (successCount > 0) flash(`Moved ${successCount} item${successCount > 1 ? "s" : ""} to ${moveDestination}`);
    setMoveOpen(false);
    setMoveItems_([]);
    setSelected(new Set());
    load(path);
  };

  const unzip = async (entry: Entry) => {
    const entryPath = path === "/" ? `/${entry.name}` : `${path}/${entry.name}`;
    setUnzipping(entry.name);
    try {
      const r = await apiJSON(`${API_BASE}/files/unzip`, {
        method: "POST",
        body: JSON.stringify({ path: entryPath }),
      });
      flash(`Extracted ${r.entries} file${r.entries !== 1 ? "s" : ""} to ${r.extractedTo}`);
      load(path);
    } catch (e: any) {
      flash(e.message, "error");
    } finally {
      setUnzipping(null);
    }
  };

  const deleteEntry = async (name: string) => {
    const entryPath = path === "/" ? `/${name}` : `${path}/${name}`;
    try {
      await apiJSON(`${API_BASE}/files?path=${encodeURIComponent(entryPath)}`, { method: "DELETE" });
      flash(`Deleted "${name}"`);
      setDeleteTarget(null);
      if (previewEntry?.name === name) { setPreviewEntry(null); setFullScreen(false); }
      load(path);
    } catch (e: any) {
      flash(e.message, "error");
    }
  };

  const deleteSelected = async () => {
    setDeletingBulk(true);
    let failed = 0;
    for (const name of selectedNames) {
      const entryPath = path === "/" ? `/${name}` : `${path}/${name}`;
      try {
        await apiJSON(`${API_BASE}/files?path=${encodeURIComponent(entryPath)}`, { method: "DELETE" });
        if (previewEntry?.name === name) { setPreviewEntry(null); setFullScreen(false); }
      } catch {
        failed++;
      }
    }
    setSelected(new Set());
    setDeleteBulkConfirm(false);
    setDeletingBulk(false);
    flash(failed === 0 ? `Deleted ${selectedNames.length} item${selectedNames.length > 1 ? "s" : ""}` : `Deleted with ${failed} error(s)`, failed > 0 ? "error" : "success");
    load(path);
  };

  const mkdir = async () => {
    if (!mkdirName.trim()) return;
    try {
      await apiJSON(`${API_BASE}/files/mkdir`, {
        method: "POST",
        body: JSON.stringify({ path, name: mkdirName.trim() }),
      });
      flash(`Created folder "${mkdirName}"`);
      setMkdirMode(false);
      setMkdirName("");
      load(path);
    } catch (e: any) {
      flash(e.message, "error");
    }
  };

  const rename = async () => {
    if (!renameTarget || !renameValue.trim()) return;
    const entryPath = path === "/" ? `/${renameTarget}` : `${path}/${renameTarget}`;
    try {
      await apiJSON(`${API_BASE}/files/rename`, {
        method: "POST",
        body: JSON.stringify({ path: entryPath, newName: renameValue.trim() }),
      });
      flash(`Renamed to "${renameValue}"`);
      setRenameTarget(null);
      setRenameValue("");
      load(path);
    } catch (e: any) {
      flash(e.message, "error");
    }
  };

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    let successCount = 0;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setUploadProgress(`Uploading ${file.name} (${i + 1}/${files.length})…`);
      const form = new FormData();
      form.append("file", file);
      form.append("path", path);
      try {
        const token = getToken();
        const res = await fetch("/api/admin/files/upload", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: form,
        });
        if (!res.ok) throw new Error(await res.text());
        successCount++;
      } catch (e: any) {
        flash(`Failed to upload ${file.name}: ${e.message}`, "error");
      }
    }
    setUploading(false);
    setUploadProgress("");
    if (successCount > 0) flash(`Uploaded ${successCount} file${successCount > 1 ? "s" : ""}`);
    load(path);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    handleUpload(e.dataTransfer.files);
  };

  const toggleSelect = (name: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name); else next.add(name);
      return next;
    });
  };

  const goUp = () => {
    if (path === "/") return;
    const parts = path.split("/").filter(Boolean);
    parts.pop();
    navigate(parts.length === 0 ? "/" : "/" + parts.join("/"));
  };

  const selectedNames = Array.from(selected);
  const allNames = listing?.entries?.map(e => e.name) ?? [];

  return (
    <div className="flex flex-col h-full gap-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">File Manager</h1>
          <p className="text-sm text-slate-400 mt-0.5">Browse, edit, upload, and manage workspace files</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              if (selectedNames.length > 0) {
                const name = selectedNames.length === 1
                  ? selectedNames[0].replace(/\.[^.]+$/, "") + ".zip"
                  : "Archive.zip";
                zipCompress(selectedNames, name);
              } else {
                zipCompress(allNames, "Archive.zip");
              }
            }}
            disabled={zipping || allNames.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-sm text-slate-300 transition disabled:opacity-40"
          >
            <FileArchive className="w-3.5 h-3.5" />
            {zipping ? "Compressing…" : "Compress"}
          </button>
          <button
            onClick={() => openMoveDialog(selectedNames)}
            disabled={selectedNames.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-sm text-slate-300 transition disabled:opacity-40"
          >
            <FolderInput className="w-3.5 h-3.5" />
            Move{selectedNames.length > 0 ? ` (${selectedNames.length})` : ""}
          </button>
          <button
            onClick={() => setDeleteBulkConfirm(true)}
            disabled={selectedNames.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-red-500/20 hover:text-red-400 text-sm text-slate-300 transition disabled:opacity-40"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete{selectedNames.length > 0 ? ` (${selectedNames.length})` : ""}
          </button>
          <button
            onClick={() => { setMkdirMode(true); setMkdirName(""); }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-sm text-slate-300 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            New Folder
          </button>
          <button
            onClick={() => { setNewFileOpen(true); setNewFileName("untitled.txt"); setNewFileContent(""); }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-sm text-slate-300 transition"
          >
            <FilePlus className="w-3.5 h-3.5" />
            New File
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-pink-600 hover:bg-pink-500 text-white text-sm transition disabled:opacity-60"
          >
            <Upload className="w-3.5 h-3.5" />
            {uploading ? uploadProgress : "Upload"}
          </button>
          <input ref={fileInputRef} type="file" multiple className="hidden" onChange={e => handleUpload(e.target.files)} />
        </div>
      </div>

      {msg && (
        <div className={`px-4 py-2.5 rounded-lg text-sm flex items-center gap-2 ${
          msg.type === "success"
            ? "bg-emerald-500/10 border border-emerald-500/20 text-emerald-400"
            : "bg-red-500/10 border border-red-500/20 text-red-400"
        }`}>
          {msg.type === "success" ? <Check className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      <div className="flex gap-4 flex-1 min-h-0">
        {/* File List Panel */}
        <div className="flex-1 flex flex-col bg-[#111] border border-white/5 rounded-xl overflow-hidden min-w-0">
          {/* Breadcrumb + toolbar */}
          <div className="flex items-center gap-2 px-4 py-2.5 border-b border-white/5 flex-wrap">
            <button onClick={goUp} disabled={path === "/"} className="p-1 rounded text-slate-500 hover:text-white disabled:opacity-30 transition">
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-1 flex-wrap text-sm">
              {listing?.breadcrumb?.map((bc, i) => (
                <span key={bc.path} className="flex items-center gap-1">
                  {i > 0 && <ChevronRight className="w-3 h-3 text-slate-600" />}
                  <button
                    onClick={() => navigate(bc.path)}
                    className={`hover:text-white transition px-1 rounded ${i === (listing.breadcrumb.length - 1) ? "text-white" : "text-slate-500"}`}
                  >
                    {bc.name}
                  </button>
                </span>
              ))}
            </div>
            <button onClick={() => load(path)} className="ml-auto p-1 rounded text-slate-500 hover:text-white transition">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>

          {/* New folder input */}
          {mkdirMode && (
            <div className="flex items-center gap-2 px-4 py-2.5 border-b border-white/5 bg-white/3">
              <Folder className="w-4 h-4 text-amber-400" />
              <input
                autoFocus
                type="text"
                value={mkdirName}
                onChange={e => setMkdirName(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") mkdir(); if (e.key === "Escape") setMkdirMode(false); }}
                placeholder="Folder name…"
                className="flex-1 bg-transparent text-white text-sm outline-none"
              />
              <button onClick={mkdir} className="p-1 rounded bg-emerald-600 text-white"><Check className="w-3.5 h-3.5" /></button>
              <button onClick={() => setMkdirMode(false)} className="p-1 rounded bg-white/5 text-slate-400"><X className="w-3.5 h-3.5" /></button>
            </div>
          )}

          {/* Drop zone + file list */}
          <div
            className="flex-1 overflow-y-auto"
            onDragOver={e => e.preventDefault()}
            onDrop={handleDrop}
          >
            {loading ? (
              <div className="flex items-center justify-center h-32 text-slate-500 text-sm">
                <RefreshCw className="w-4 h-4 animate-spin mr-2" />Loading…
              </div>
            ) : listing?.entries.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-32 text-slate-500 text-sm gap-2">
                <FilePlus2 className="w-8 h-8 opacity-30" />
                <span>Empty folder — drop files here to upload</span>
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-[#0d0d0d] z-10">
                  <tr className="text-xs text-slate-500 border-b border-white/5">
                    <th className="w-8 pl-3 pr-1 py-2">
                      <button
                        onClick={() => setSelected(selected.size === listing?.entries.length ? new Set() : new Set(allNames))}
                        className="w-4 h-4 rounded-full border border-white/15 hover:border-pink-500/50 flex items-center justify-center transition mx-auto"
                        title={selected.size === listing?.entries.length ? "Deselect all" : "Select all"}
                      >
                        {selected.size === listing?.entries.length && selected.size > 0 && (
                          <span className="w-2 h-2 rounded-full bg-pink-500 block" />
                        )}
                      </button>
                    </th>
                    <th className="px-2 py-2 text-left font-medium">Name</th>
                    <th className="px-2 py-2 text-right font-medium w-24">Size</th>
                    <th className="px-2 py-2 text-right font-medium w-36 hidden md:table-cell">Modified</th>
                    <th className="px-2 py-2 w-24"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/3">
                  {listing?.entries.map(entry => {
                    const isSel = selected.has(entry.name);
                    const isOpen = previewEntry?.name === entry.name;
                    return (
                      <tr
                        key={entry.name}
                        className={`group transition cursor-pointer select-none
                          ${isSel ? "bg-pink-500/8" : isOpen ? "bg-blue-500/5" : "hover:bg-white/3"}
                        `}
                        onContextMenu={e => handleContextMenu(e, entry)}
                      >
                        {/* Selection indicator column */}
                        <td
                          className="pl-3 pr-1 py-2 w-8"
                          onClick={e => { e.stopPropagation(); toggleSelect(entry.name); }}
                        >
                          <div className={`w-4 h-4 rounded-full border flex items-center justify-center transition mx-auto
                            ${isSel
                              ? "bg-pink-500 border-pink-500"
                              : "border-white/10 group-hover:border-white/30"
                            }`}
                          >
                            {isSel && <Check className="w-2.5 h-2.5 text-white" />}
                          </div>
                        </td>
                        <td className="px-2 py-2" onClick={() => clickEntry(entry)}>
                          <div className="flex items-center gap-2">
                            {fileIcon(entry)}
                            {renameTarget === entry.name ? (
                              <input
                                autoFocus
                                type="text"
                                value={renameValue}
                                onClick={e => e.stopPropagation()}
                                onChange={e => setRenameValue(e.target.value)}
                                onKeyDown={e => { if (e.key === "Enter") rename(); if (e.key === "Escape") setRenameTarget(null); }}
                                onBlur={() => { if (renameValue.trim() && renameValue !== renameTarget) rename(); else setRenameTarget(null); }}
                                className="bg-white/10 border border-white/20 text-white rounded px-2 py-0.5 text-sm outline-none focus:border-pink-500/50"
                              />
                            ) : (
                              <span className={`text-sm truncate max-w-xs ${entry.type === "dir" ? "text-amber-100" : "text-slate-200"}`}>
                                {entry.name}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-2 py-2 text-right text-slate-500 text-xs tabular-nums">
                          {entry.type === "file" ? entry.sizeHuman : "—"}
                        </td>
                        <td className="px-2 py-2 text-right text-slate-600 text-xs tabular-nums hidden md:table-cell">
                          {new Date(entry.modified).toLocaleDateString()}
                        </td>
                        <td className="px-2 py-2">
                          <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition">
                            <button
                              onClick={e => { e.stopPropagation(); openMoveDialog([entry.name]); }}
                              className="p-1 rounded text-slate-500 hover:text-blue-400 hover:bg-white/5 transition"
                              title="Move"
                            >
                              <FolderInput className="w-3.5 h-3.5" />
                            </button>
                            {entry.type === "file" && (
                              <button
                                onClick={e => { e.stopPropagation(); downloadFile(entry.name); }}
                                className="p-1 rounded text-slate-500 hover:text-emerald-400 hover:bg-white/5 transition"
                                title="Download"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              onClick={e => { e.stopPropagation(); setRenameTarget(entry.name); setRenameValue(entry.name); }}
                              className="p-1 rounded text-slate-500 hover:text-amber-400 hover:bg-white/5 transition"
                              title="Rename"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={e => { e.stopPropagation(); setDeleteTarget(entry.name); }}
                              className="p-1 rounded text-slate-500 hover:text-red-400 hover:bg-white/5 transition"
                              title="Delete"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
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
          <div className="flex items-center justify-between px-4 py-2 border-t border-white/5 text-xs text-slate-600">
            <span>{listing?.entries.length ?? 0} items</span>
            {selected.size > 0 && <span>{selected.size} selected</span>}
            <span className="font-mono">{path}</span>
          </div>
        </div>

      </div>

      {/* Right-click Context Menu */}
      {contextMenu && (
        <div
          className="fixed z-50 bg-[#1f1f1f] border border-white/10 rounded-lg shadow-2xl py-1 text-sm min-w-44 overflow-hidden"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={e => e.stopPropagation()}
        >
          {contextMenu.entry.type === "file" && (
            <button
              onClick={() => { openFile(contextMenu.entry); setContextMenu(null); }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-200 hover:bg-white/5 transition text-left"
            >
              <Code className="w-3.5 h-3.5 text-blue-400" />
              Edit
            </button>
          )}
          {contextMenu.entry.ext.toLowerCase() === ".zip" && (
            <button
              onClick={() => { unzip(contextMenu.entry); setContextMenu(null); }}
              disabled={!!unzipping}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-200 hover:bg-white/5 transition text-left disabled:opacity-50"
            >
              <PackageOpen className="w-3.5 h-3.5 text-yellow-400" />
              {unzipping === contextMenu.entry.name ? "Extracting…" : "Extract Here"}
            </button>
          )}
          <div className="border-t border-white/5 my-1" />
          <button
            onClick={() => { openMoveDialog([contextMenu.entry.name]); setContextMenu(null); }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-200 hover:bg-white/5 transition text-left"
          >
            <FolderInput className="w-3.5 h-3.5 text-blue-400" />
            Move to…
          </button>
          <button
            onClick={() => {
              const n = contextMenu.entry.name;
              zipCompress([n], n.replace(/\.[^.]+$/, "") + ".zip");
              setContextMenu(null);
            }}
            disabled={zipping}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-200 hover:bg-white/5 transition text-left disabled:opacity-50"
          >
            <FileArchive className="w-3.5 h-3.5 text-amber-400" />
            Compress to ZIP
          </button>
          {contextMenu.entry.type === "file" && (
            <button
              onClick={() => { downloadFile(contextMenu.entry.name); setContextMenu(null); }}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-200 hover:bg-white/5 transition text-left"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              Download
            </button>
          )}
          <div className="border-t border-white/5 my-1" />
          <button
            onClick={() => { setRenameTarget(contextMenu.entry.name); setRenameValue(contextMenu.entry.name); setContextMenu(null); }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-slate-200 hover:bg-white/5 transition text-left"
          >
            <Pencil className="w-3.5 h-3.5 text-amber-400" />
            Rename
          </button>
          <button
            onClick={() => { setDeleteTarget(contextMenu.entry.name); setContextMenu(null); }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-red-400 hover:bg-red-500/10 transition text-left"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>
        </div>
      )}

      {/* ZIP Compression Progress Modal */}
      {zipProgress && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
          <div className="bg-[#151515] border border-white/10 rounded-2xl p-6 w-full max-w-md mx-4 shadow-2xl">
            {/* Header */}
            <div className="flex items-start gap-3 mb-5">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                zipProgress.phase === "done" ? "bg-emerald-500/20" :
                zipProgress.phase === "error" ? "bg-red-500/20" : "bg-amber-500/20"
              }`}>
                {zipProgress.phase === "done"
                  ? <Check className="w-5 h-5 text-emerald-400" />
                  : zipProgress.phase === "error"
                  ? <AlertTriangle className="w-5 h-5 text-red-400" />
                  : <FileArchive className="w-5 h-5 text-amber-400 animate-pulse" />
                }
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-white truncate">
                  {zipProgress.phase === "done" ? "Compression complete" :
                   zipProgress.phase === "error" ? "Compression failed" :
                   `Compressing to ${zipProgress.archiveName}`}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {zipProgress.phase === "done" && zipProgress.doneInfo
                    ? `Saved as ${zipProgress.doneInfo.archiveName} in ${zipProgress.doneInfo.path.split("/").slice(0, -1).join("/") || "/"}`
                    : zipProgress.phase === "error" ? zipProgress.errorMsg
                    : `${zipProgress.archiveName}`}
                </p>
              </div>
              {zipProgress.phase === "running" && (
                <button
                  onClick={cancelZip}
                  className="flex-shrink-0 w-7 h-7 rounded-lg bg-white/5 hover:bg-red-500/20 text-slate-400 hover:text-red-400 flex items-center justify-center transition"
                  title="Cancel compression"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Progress bar */}
            <div className="mb-4">
              <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
                <span>{zipProgress.phase === "done" ? "100%" : `${zipProgress.percent}%`}</span>
                <span className="tabular-nums">
                  {zipProgress.phase === "done" && zipProgress.doneInfo
                    ? zipProgress.doneInfo.sizeHuman
                    : zipProgress.processedEntries > 0 || zipProgress.phase === "done"
                    ? `${zipProgress.processedEntries} / ${zipProgress.totalEntries} files`
                    : "Starting…"}
                </span>
              </div>
              <div className="h-2 bg-white/5 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    zipProgress.phase === "done" ? "bg-emerald-500" :
                    zipProgress.phase === "error" ? "bg-red-500" :
                    "bg-gradient-to-r from-amber-500 to-pink-500"
                  }`}
                  style={{ width: `${zipProgress.phase === "done" ? 100 : zipProgress.percent}%` }}
                />
              </div>
            </div>

            {/* Stats row */}
            {zipProgress.phase === "running" && (
              <div className="grid grid-cols-3 gap-2 mb-4">
                <div className="bg-white/4 rounded-lg px-3 py-2 text-center">
                  <div className="text-[10px] text-slate-500 mb-0.5 uppercase tracking-wide">Speed</div>
                  <div className="text-sm font-semibold text-white tabular-nums">
                    {zipProgress.bytesPerSec > 0 ? fmtSpeed(zipProgress.bytesPerSec) : "—"}
                  </div>
                </div>
                <div className="bg-white/4 rounded-lg px-3 py-2 text-center">
                  <div className="text-[10px] text-slate-500 mb-0.5 uppercase tracking-wide">Output</div>
                  <div className="text-sm font-semibold text-white tabular-nums">
                    {zipProgress.processedBytes > 0 ? fmtBytes(zipProgress.processedBytes) : "—"}
                  </div>
                </div>
                <div className="bg-white/4 rounded-lg px-3 py-2 text-center">
                  <div className="text-[10px] text-slate-500 mb-0.5 uppercase tracking-wide">Input</div>
                  <div className="text-sm font-semibold text-white tabular-nums">
                    {zipProgress.totalBytes > 0 ? fmtBytes(zipProgress.totalBytes) : "—"}
                  </div>
                </div>
              </div>
            )}

            {/* Done stats row */}
            {zipProgress.phase === "done" && zipProgress.doneInfo && (
              <div className="grid grid-cols-2 gap-2 mb-4">
                <div className="bg-emerald-500/8 border border-emerald-500/15 rounded-lg px-3 py-2 text-center">
                  <div className="text-[10px] text-slate-500 mb-0.5 uppercase tracking-wide">Final Size</div>
                  <div className="text-sm font-semibold text-emerald-400 tabular-nums">{zipProgress.doneInfo.sizeHuman}</div>
                </div>
                <div className="bg-white/4 rounded-lg px-3 py-2 text-center">
                  <div className="text-[10px] text-slate-500 mb-0.5 uppercase tracking-wide">Files Packed</div>
                  <div className="text-sm font-semibold text-white tabular-nums">{zipProgress.totalEntries}</div>
                </div>
              </div>
            )}

            {/* Current file */}
            {zipProgress.phase === "running" && zipProgress.currentFile && (
              <div className="flex items-center gap-2 px-3 py-2 bg-white/3 rounded-lg mb-4">
                <File className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
                <span className="text-xs text-slate-400 truncate font-mono">{zipProgress.currentFile}</span>
              </div>
            )}

            {/* Action buttons */}
            {(zipProgress.phase === "done" || zipProgress.phase === "error") && (
              <div className="flex justify-end">
                <button
                  onClick={() => setZipProgress(null)}
                  className="px-4 py-1.5 rounded-lg bg-white/8 hover:bg-white/12 text-slate-300 text-sm transition"
                >
                  Close
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── File Editor Modal ───────────────────────────────────────────── */}
      {previewEntry && (
        <div className={`fixed z-50 ${fullScreen ? "inset-0" : "inset-0 flex items-center justify-center bg-black/70 backdrop-blur-sm"}`}>
          <div
            className={`bg-[#1e1e1e] flex flex-col overflow-hidden shadow-2xl
              ${fullScreen ? "w-full h-full" : "w-full max-w-4xl mx-4 border border-white/10 rounded-2xl"}`}
            style={fullScreen ? {} : { height: "85vh" }}
          >
            {/* VS Code title bar */}
            <div className="flex items-center justify-between px-4 py-2 bg-[#323233] border-b border-[#444] flex-shrink-0">
              <div className="flex items-center gap-2 text-xs text-slate-300 min-w-0">
                {fileIcon(previewEntry)}
                <span className="font-mono truncate">{path === "/" ? `/${previewEntry.name}` : `${path}/${previewEntry.name}`}</span>
                {editorDirty && <span className="w-2 h-2 rounded-full bg-white/50 ml-1 flex-shrink-0" title="Unsaved changes" />}
              </div>
              <div className="flex items-center gap-1.5 flex-shrink-0 ml-3">
                <span className="text-xs text-slate-500 mr-1 hidden sm:inline">{monacoLang(previewEntry.ext)}</span>
                {isTextFile(previewEntry.ext) && (
                  <button
                    onClick={saveFile}
                    disabled={editSaving || !editorDirty}
                    className="flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-600 text-white text-xs transition disabled:opacity-40"
                  >
                    <Save className="w-3 h-3" />
                    {editSaving ? "Saving…" : "Save"}
                    <span className="text-slate-400 text-[10px] hidden sm:inline ml-0.5">Ctrl+S</span>
                  </button>
                )}
                <button
                  onClick={() => downloadFile(previewEntry.name)}
                  className="p-1.5 rounded text-slate-400 hover:text-emerald-400 hover:bg-white/10 transition"
                  title="Download"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setFullScreen(!fullScreen)}
                  className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-white/10 transition"
                  title={fullScreen ? "Exit full screen" : "Full screen"}
                >
                  {fullScreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
                <button
                  onClick={() => { setPreviewEntry(null); setFullScreen(false); }}
                  className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-white/10 transition"
                  title="Close"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Tab bar */}
            <div className="flex items-center bg-[#2d2d2d] border-b border-[#444] px-2 flex-shrink-0">
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1e1e1e] border-t border-t-pink-500 text-xs text-white">
                {fileIcon(previewEntry)}
                <span>{previewEntry.name}</span>
                {editorDirty && <span className="w-1.5 h-1.5 rounded-full bg-white/60 ml-1" />}
              </div>
            </div>

            {/* File info bar */}
            <div className="flex items-center justify-between px-3 py-1.5 bg-[#252526] border-b border-[#444] text-[11px] text-slate-500 flex-shrink-0">
              <span className="font-mono">{monacoLang(previewEntry.ext)}</span>
              <span>{previewEntry.sizeHuman} · {new Date(previewEntry.modified).toLocaleString()}</span>
            </div>

            {/* Content */}
            <div className="flex-1 min-h-0">
              {previewLoading ? (
                <div className="flex items-center justify-center h-full text-slate-500 text-sm">
                  <RefreshCw className="w-4 h-4 animate-spin mr-2" />Loading…
                </div>
              ) : isTextFile(previewEntry.ext) ? (
                <Editor
                  height="100%"
                  theme="vs-dark"
                  language={monacoLang(previewEntry.ext)}
                  value={editContent}
                  onChange={v => { setEditContent(v ?? ""); setEditorDirty(true); }}
                  options={{
                    fontSize: 14,
                    fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace",
                    minimap: { enabled: fullScreen },
                    wordWrap: "on",
                    lineNumbers: "on",
                    renderWhitespace: "selection",
                    scrollBeyondLastLine: false,
                    automaticLayout: true,
                    tabSize: 2,
                    padding: { top: 8 },
                    glyphMargin: fullScreen,
                    folding: true,
                  }}
                />
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-slate-500 text-sm gap-3">
                  {fileIcon(previewEntry)}
                  <span>No text preview available</span>
                  <button
                    onClick={() => downloadFile(previewEntry.name)}
                    className="text-xs text-pink-400 hover:text-pink-300 transition flex items-center gap-1"
                  >
                    <Download className="w-3 h-3" />Download to view
                  </button>
                </div>
              )}
            </div>

            {/* VS Code status bar */}
            <div className="flex items-center justify-between px-4 py-0.5 bg-[#007acc] text-white text-[11px] flex-shrink-0">
              <span>File Manager</span>
              <div className="flex items-center gap-3">
                {editorDirty && <span className="opacity-70">● Unsaved</span>}
                <span>{monacoLang(previewEntry.ext)}</span>
                <span>{previewEntry.sizeHuman}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── New File Modal ──────────────────────────────────────────────── */}
      {newFileOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
          <div className="bg-[#1e1e1e] border border-white/10 rounded-2xl shadow-2xl w-full max-w-3xl mx-4 flex flex-col overflow-hidden" style={{ height: "80vh" }}>
            {/* VS Code-style title bar */}
            <div className="flex items-center justify-between px-4 py-2 bg-[#323233] border-b border-[#444] flex-shrink-0">
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <FilePlus className="w-3.5 h-3.5 text-pink-400" />
                <span>New File in</span>
                <span className="font-mono text-slate-400">{path}</span>
              </div>
              <button
                onClick={() => setNewFileOpen(false)}
                className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-white/10 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Filename input + tab bar */}
            <div className="flex items-center gap-3 px-4 py-2 bg-[#2d2d2d] border-b border-[#444] flex-shrink-0">
              <input
                type="text"
                value={newFileName}
                onChange={e => setNewFileName(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") createNewFile(); }}
                placeholder="filename.txt"
                className="bg-[#1e1e1e] border border-white/15 text-white text-sm rounded px-2.5 py-1 outline-none focus:border-pink-500/50 font-mono w-56"
              />
              <span className="text-xs text-slate-500">{monacoLang(("." + newFileName.split(".").pop()) || ".txt")}</span>
            </div>

            {/* Editor */}
            <div className="flex-1 min-h-0">
              <Editor
                height="100%"
                theme="vs-dark"
                language={monacoLang("." + (newFileName.split(".").pop() || "txt"))}
                value={newFileContent}
                onChange={v => setNewFileContent(v ?? "")}
                options={{
                  fontSize: 14,
                  fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace",
                  minimap: { enabled: false },
                  wordWrap: "on",
                  lineNumbers: "on",
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                  tabSize: 2,
                  padding: { top: 8 },
                }}
              />
            </div>

            {/* Status bar / actions */}
            <div className="flex items-center justify-between px-4 py-2 bg-[#007acc] text-white text-[11px] flex-shrink-0">
              <span>New File</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setNewFileOpen(false)}
                  className="px-2.5 py-1 rounded bg-white/20 hover:bg-white/30 text-xs transition"
                >
                  Cancel
                </button>
                <button
                  onClick={createNewFile}
                  disabled={newFileSaving || !newFileName.trim()}
                  className="px-3 py-1 rounded bg-white text-[#007acc] font-semibold text-xs hover:bg-white/90 transition disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Save className="w-3 h-3" />
                  {newFileSaving ? "Creating…" : "Create & Save"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Move Dialog ──────────────────────────────────────────────────── */}
      {moveOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-[#151515] border border-white/10 rounded-xl p-6 w-full max-w-sm mx-4 shadow-2xl">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-8 h-8 rounded-full bg-blue-500/20 flex items-center justify-center flex-shrink-0">
                <FolderInput className="w-4 h-4 text-blue-400" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Move {moveItems.length} item{moveItems.length !== 1 ? "s" : ""}</h3>
                <p className="text-xs text-slate-500 mt-0.5 truncate max-w-[240px]">
                  {moveItems.join(", ")}
                </p>
              </div>
            </div>
            <label className="text-xs text-slate-400 mb-1.5 block">Destination path</label>
            <input
              autoFocus
              type="text"
              value={moveDestination}
              onChange={e => setMoveDestination(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") confirmMove(); if (e.key === "Escape") setMoveOpen(false); }}
              placeholder="/path/to/destination"
              className="w-full bg-white/5 border border-white/10 text-white text-sm rounded-lg px-3 py-2 outline-none focus:border-blue-500/50 font-mono mb-4"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setMoveOpen(false)}
                className="px-3 py-1.5 rounded-lg bg-white/5 text-slate-300 text-sm hover:bg-white/10 transition"
              >
                Cancel
              </button>
              <button
                onClick={confirmMove}
                disabled={!moveDestination.trim()}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm transition disabled:opacity-50 flex items-center gap-1.5"
              >
                <FolderInput className="w-3.5 h-3.5" />
                Move Here
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk delete confirm dialog */}
      {deleteBulkConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => !deletingBulk && setDeleteBulkConfirm(false)}>
          <div className="bg-[#151515] border border-white/10 rounded-xl p-6 w-full max-w-sm mx-4 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-8 h-8 rounded-full bg-red-500/20 flex items-center justify-center flex-shrink-0">
                <AlertTriangle className="w-4 h-4 text-red-400" />
              </div>
              <h3 className="text-sm font-semibold text-white">Delete {selectedNames.length} item{selectedNames.length > 1 ? "s" : ""}?</h3>
            </div>
            <p className="text-xs text-slate-400 mb-3">The following will be permanently deleted and cannot be recovered:</p>
            <ul className="text-xs text-slate-300 font-mono bg-white/5 rounded-lg px-3 py-2 mb-5 max-h-32 overflow-y-auto space-y-0.5">
              {selectedNames.map(n => <li key={n} className="truncate">{n}</li>)}
            </ul>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDeleteBulkConfirm(false)} disabled={deletingBulk} className="px-3 py-1.5 rounded-lg bg-white/5 text-slate-300 text-sm hover:bg-white/10 transition disabled:opacity-40">
                Cancel
              </button>
              <button onClick={deleteSelected} disabled={deletingBulk} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm transition disabled:opacity-60">
                {deletingBulk && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                {deletingBulk ? "Deleting…" : `Delete ${selectedNames.length} item${selectedNames.length > 1 ? "s" : ""}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirm dialog */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-[#151515] border border-white/10 rounded-xl p-6 w-full max-w-sm mx-4 shadow-2xl">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-8 h-8 rounded-full bg-red-500/20 flex items-center justify-center flex-shrink-0">
                <AlertTriangle className="w-4 h-4 text-red-400" />
              </div>
              <h3 className="text-sm font-semibold text-white">Delete "{deleteTarget}"?</h3>
            </div>
            <p className="text-xs text-slate-400 mb-5">
              This will permanently delete the {listing?.entries.find(e => e.name === deleteTarget)?.type === "dir" ? "folder and all its contents" : "file"}.
              This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDeleteTarget(null)} className="px-3 py-1.5 rounded-lg bg-white/5 text-slate-300 text-sm hover:bg-white/10 transition">
                Cancel
              </button>
              <button onClick={() => deleteEntry(deleteTarget)} className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm transition">
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
