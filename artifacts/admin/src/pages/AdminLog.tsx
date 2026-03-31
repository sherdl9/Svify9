import { useEffect, useState, useCallback } from "react";
import { getAdminLog } from "@/lib/api";
import { ChevronLeft, ChevronRight, RefreshCw, ScrollText, ShieldCheck } from "lucide-react";

interface LogEntry {
  id: number;
  action: string;
  adminId: string | null;
  adminUsername: string | null;
  targetUserId: string | null;
  details: string;
  ipAddress: string | null;
  createdAt: string | null;
}

const ACTION_COLORS: Record<string, string> = {
  update_user: "text-blue-400",
  delete_user: "text-red-400",
  revoke_sessions: "text-orange-400",
  warn_user: "text-yellow-400",
  update_setting: "text-purple-400",
  db_import: "text-emerald-400",
};

export default function AdminLog() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getAdminLog({ page, limit: 50 });
      setLogs(data.logs);
      setTotal(data.total);
      setPages(Math.ceil(data.total / 50));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => { load(); }, [load]);

  const formatDetails = (details: string) => {
    try {
      const obj = JSON.parse(details);
      return JSON.stringify(obj, null, 2);
    } catch {
      return details;
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-white">Admin Log</h1>
          <p className="text-sm text-slate-400 mt-0.5">{total.toLocaleString()} entries</p>
        </div>
        <button onClick={load} disabled={loading} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-sm text-slate-300 transition">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && <div className="bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg px-4 py-3 text-sm mb-4">{error}</div>}

      {loading && !logs.length ? (
        <div className="text-slate-400 text-sm">Loading…</div>
      ) : logs.length === 0 ? (
        <div className="flex flex-col items-center justify-center text-center py-20">
          <ScrollText className="w-8 h-8 text-slate-600 mb-3" />
          <p className="text-slate-500 text-sm">No log entries yet</p>
        </div>
      ) : (
        <>
          <div className="bg-[#111] border border-white/5 rounded-xl overflow-hidden mb-4">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/5 text-xs text-slate-500 uppercase tracking-wide">
                  <th className="text-left px-4 py-3">Admin</th>
                  <th className="text-left px-4 py-3">Time</th>
                  <th className="text-left px-4 py-3">Action</th>
                  <th className="text-left px-4 py-3 hidden md:table-cell">Target</th>
                  <th className="text-left px-4 py-3 hidden lg:table-cell">IP</th>
                  <th className="text-left px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody>
                {logs.map(log => (
                  <tr key={log.id} className="border-b border-white/5 hover:bg-white/[0.02] transition-colors">
                    <td className="px-4 py-3">
                      {log.adminUsername ? (
                        <div className="flex items-center gap-1.5">
                          <ShieldCheck className="w-3 h-3 text-indigo-400 flex-shrink-0" />
                          <span className="text-xs font-medium text-indigo-300">{log.adminUsername}</span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-600">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {log.createdAt ? new Date(log.createdAt).toLocaleString() : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`font-mono text-xs font-medium ${ACTION_COLORS[log.action] || "text-slate-400"}`}>
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell text-slate-500 font-mono text-xs truncate max-w-[120px]">
                      {log.targetUserId || "—"}
                    </td>
                    <td className="px-4 py-3 hidden lg:table-cell text-slate-500 font-mono text-xs">
                      {log.ipAddress || "—"}
                    </td>
                    <td className="px-4 py-3 max-w-[200px]">
                      <details className="cursor-pointer">
                        <summary className="text-xs text-slate-500 hover:text-slate-300 transition">Show</summary>
                        <pre className="text-xs text-slate-400 mt-1 bg-white/5 rounded p-2 overflow-auto max-h-32">{formatDetails(log.details)}</pre>
                      </details>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pages > 1 && (
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">Page {page} of {pages}</span>
              <div className="flex gap-2">
                <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1} className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 disabled:opacity-30 transition">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button onClick={() => setPage(p => Math.min(pages, p + 1))} disabled={page >= pages} className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 disabled:opacity-30 transition">
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
