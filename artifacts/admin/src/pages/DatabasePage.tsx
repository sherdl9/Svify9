import { useState } from "react";
import { getSecret } from "@/lib/api";
import { Download, Upload, AlertTriangle, Check, Database } from "lucide-react";

export default function DatabasePage() {
  const [importing, setImporting] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [importConfirm, setImportConfirm] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 5000); };

  const handleExport = async () => {
    try {
      const res = await fetch("/api/admin/db/export", {
        headers: { "x-admin-secret": await getSecret() },
      });
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `svify-backup-${new Date().toISOString().split("T")[0]}.sql`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      flash("Database exported successfully");
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      setImportConfirm(false);
      setError("");
    }
  };

  const handleImport = async () => {
    if (!selectedFile) return;
    setImporting(true);
    setError("");
    try {
      const text = await selectedFile.text();
      const res = await fetch("/api/admin/db/import", {
        method: "POST",
        headers: {
          "Content-Type": "text/plain",
          "x-admin-secret": await getSecret(),
        },
        body: text,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Import failed");
      flash(`Database imported successfully (${(data.bytes / 1024).toFixed(1)} KB)`);
      setSelectedFile(null);
      setImportConfirm(false);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-bold text-white">Database Management</h1>
        <p className="text-sm text-slate-400 mt-0.5">Export and restore the Svify database</p>
      </div>

      {error && <div className="bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg px-4 py-3 text-sm mb-4">{error}</div>}
      {msg && <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-lg px-4 py-2.5 text-sm mb-4 flex items-center gap-2"><Check className="w-4 h-4" />{msg}</div>}

      <div className="grid md:grid-cols-2 gap-4">
        {/* Export */}
        <div className="bg-[#111] border border-white/5 rounded-xl p-5">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-9 h-9 bg-blue-500/15 rounded-lg flex items-center justify-center">
              <Download className="w-4 h-4 text-blue-400" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">Export Database</h2>
              <p className="text-xs text-slate-500">Download a full SQL dump</p>
            </div>
          </div>
          <p className="text-xs text-slate-400 mb-4">
            Exports the entire database as a <code className="font-mono bg-white/5 px-1 py-0.5 rounded">.sql</code> file. Use this for backups before making major changes.
          </p>
          <button
            onClick={handleExport}
            className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold rounded-lg px-4 py-2.5 transition"
          >
            <Download className="w-4 h-4" /> Export SQL Dump
          </button>
        </div>

        {/* Import */}
        <div className="bg-[#111] border border-white/5 rounded-xl p-5">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-9 h-9 bg-orange-500/15 rounded-lg flex items-center justify-center">
              <Upload className="w-4 h-4 text-orange-400" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">Import Database</h2>
              <p className="text-xs text-slate-500">Restore from a SQL dump</p>
            </div>
          </div>

          <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg px-3 py-2.5 mb-4 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-yellow-400 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-yellow-300">
              Importing will overwrite the current database. All data that is not in the import file will be lost.
            </p>
          </div>

          <label className="flex flex-col items-center gap-2 border-2 border-dashed border-white/10 hover:border-white/20 rounded-lg py-6 px-4 cursor-pointer transition mb-4">
            <Database className="w-6 h-6 text-slate-500" />
            <span className="text-sm text-slate-400">{selectedFile ? selectedFile.name : "Click to select a .sql file"}</span>
            <input type="file" accept=".sql,.txt" onChange={handleFileSelect} className="hidden" />
          </label>

          {selectedFile && !importConfirm && (
            <button
              onClick={() => setImportConfirm(true)}
              className="w-full bg-orange-600/80 hover:bg-orange-600 text-white text-sm font-semibold rounded-lg px-4 py-2.5 transition"
            >
              Review & Import
            </button>
          )}

          {selectedFile && importConfirm && (
            <div className="space-y-2">
              <p className="text-xs text-slate-400 text-center">Ready to import <strong className="text-white">{selectedFile.name}</strong> ({(selectedFile.size / 1024).toFixed(1)} KB). This will replace the current database.</p>
              <button
                onClick={handleImport}
                disabled={importing}
                className="w-full bg-red-600 hover:bg-red-500 text-white text-sm font-semibold rounded-lg px-4 py-2.5 transition disabled:opacity-50"
              >
                {importing ? "Importing…" : "Confirm Import"}
              </button>
              <button
                onClick={() => { setImportConfirm(false); setSelectedFile(null); }}
                className="w-full bg-white/5 text-slate-400 text-sm rounded-lg px-4 py-2 transition"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
