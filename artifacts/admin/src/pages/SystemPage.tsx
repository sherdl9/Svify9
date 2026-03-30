import { useEffect, useState, useRef } from "react";
import { getSystemStatus, restartServer } from "@/lib/api";
import { RefreshCw, Cpu, HardDrive, Clock, Terminal, AlertTriangle, Zap, Server } from "lucide-react";

interface SystemStatus {
  uptime: number;
  uptimeSeconds: number;
  memory: { heapUsed: number; heapTotal: number; rss: number; external: number };
  system: {
    platform: string;
    arch: string;
    nodeVersion: string;
    cpuCount: number;
    cpuModel: string;
    loadAvg: number[];
    totalMemory: number;
    freeMemory: number;
    hostname: string;
  };
  adminSessions: number;
  pid: number;
  env: string;
}

function bytes(n: number): string {
  if (n >= 1073741824) return (n / 1073741824).toFixed(1) + " GB";
  if (n >= 1048576) return (n / 1048576).toFixed(1) + " MB";
  if (n >= 1024) return (n / 1024).toFixed(1) + " KB";
  return n + " B";
}

function uptime(s: number): string {
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m ${sec}s`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

function StatCard({ label, value, sub, icon: Icon, color }: any) {
  return (
    <div className="bg-[#111] border border-white/5 rounded-xl p-4">
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs text-slate-500 uppercase tracking-wide">{label}</p>
        <Icon className={`w-4 h-4 ${color}`} />
      </div>
      <p className="text-lg font-bold text-white">{value}</p>
      {sub && <p className="text-xs text-slate-500 mt-0.5">{sub}</p>}
    </div>
  );
}

export default function SystemPage() {
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [restarting, setRestarting] = useState(false);
  const [restartConfirm, setRestartConfirm] = useState(false);
  const [msg, setMsg] = useState("");
  const intervalRef = useRef<any>(null);

  const load = async () => {
    setError("");
    try {
      const data = await getSystemStatus();
      setStatus(data);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    intervalRef.current = setInterval(load, 10000); // auto-refresh every 10s
    return () => clearInterval(intervalRef.current);
  }, []);

  const handleRestart = async () => {
    setRestarting(true);
    try {
      await restartServer();
      setMsg("Restart signal sent. Server should come back in a few seconds.");
      setRestartConfirm(false);
      setTimeout(() => { load(); setMsg(""); }, 5000);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setRestarting(false);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-white">System Console</h1>
          <p className="text-sm text-slate-400 mt-0.5">Live server status and controls</p>
        </div>
        <div className="flex gap-2 items-center">
          <div className="flex items-center gap-1.5 text-xs text-emerald-400">
            <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            Live
          </div>
          <button onClick={load} disabled={loading} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-sm text-slate-300 transition">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && <div className="bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg px-4 py-3 text-sm mb-4">{error}</div>}
      {msg && <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-lg px-4 py-3 text-sm mb-4">{msg}</div>}

      {status ? (
        <>
          {/* Stats grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
            <StatCard label="Uptime" value={uptime(status.uptimeSeconds)} icon={Clock} color="text-blue-400" />
            <StatCard label="Heap Used" value={bytes(status.memory.heapUsed)} sub={`of ${bytes(status.memory.heapTotal)} total`} icon={Cpu} color="text-yellow-400" />
            <StatCard label="RSS Memory" value={bytes(status.memory.rss)} icon={HardDrive} color="text-purple-400" />
            <StatCard label="Admin Sessions" value={status.adminSessions} icon={Terminal} color="text-emerald-400" />
          </div>

          {/* System info */}
          <div className="bg-[#111] border border-white/5 rounded-xl p-5 mb-5">
            <h2 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
              <Server className="w-4 h-4 text-slate-400" /> Server Information
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {[
                ["Platform", `${status.system.platform} (${status.system.arch})`],
                ["Node.js", status.system.nodeVersion],
                ["PID", String(status.pid)],
                ["Environment", status.env],
                ["Hostname", status.system.hostname],
                ["CPU", `${status.system.cpuCount}x ${status.system.cpuModel.split("@")[0].trim()}`],
                ["Load Avg (1m)", status.system.loadAvg[0].toFixed(2)],
                ["Total RAM", bytes(status.system.totalMemory)],
                ["Free RAM", bytes(status.system.freeMemory)],
              ].map(([label, value]) => (
                <div key={label}>
                  <p className="text-xs text-slate-500 mb-0.5">{label}</p>
                  <p className="text-sm text-white font-mono truncate">{value}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Memory bar */}
          <div className="bg-[#111] border border-white/5 rounded-xl p-5 mb-5">
            <h2 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-slate-400" /> Memory Usage
            </h2>
            <div className="space-y-3">
              {[
                { label: "Heap Used", value: status.memory.heapUsed, total: status.memory.heapTotal, color: "bg-yellow-500" },
                { label: "RSS", value: status.memory.rss, total: status.system.totalMemory, color: "bg-purple-500" },
                { label: "Free RAM", value: status.system.totalMemory - status.system.freeMemory, total: status.system.totalMemory, color: "bg-blue-500" },
              ].map(({ label, value, total, color }) => {
                const pct = Math.min(100, (value / total) * 100);
                return (
                  <div key={label}>
                    <div className="flex justify-between text-xs text-slate-400 mb-1">
                      <span>{label}</span>
                      <span>{bytes(value)} / {bytes(total)} ({pct.toFixed(1)}%)</span>
                    </div>
                    <div className="w-full h-2 bg-white/5 rounded-full overflow-hidden">
                      <div className={`h-full ${color} rounded-full transition-all`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Controls */}
          <div className="bg-[#111] border border-white/5 rounded-xl p-5">
            <h2 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
              <Zap className="w-4 h-4 text-slate-400" /> Controls
            </h2>
            {!restartConfirm ? (
              <button
                onClick={() => setRestartConfirm(true)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-orange-500/10 hover:bg-orange-500/20 text-orange-400 border border-orange-500/20 text-sm font-medium transition"
              >
                <RefreshCw className="w-4 h-4" /> Restart Server
              </button>
            ) : (
              <div className="bg-orange-500/10 border border-orange-500/20 rounded-lg p-4">
                <p className="text-sm text-orange-300 mb-3 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" />
                  This will restart the API server. Users will be briefly disconnected.
                </p>
                <div className="flex gap-2">
                  <button onClick={handleRestart} disabled={restarting} className="bg-orange-600 hover:bg-orange-500 text-white text-sm rounded-lg px-4 py-2 transition disabled:opacity-50">
                    {restarting ? "Restarting…" : "Confirm Restart"}
                  </button>
                  <button onClick={() => setRestartConfirm(false)} className="bg-white/5 text-slate-400 text-sm rounded-lg px-4 py-2 transition">Cancel</button>
                </div>
              </div>
            )}
          </div>
        </>
      ) : loading ? (
        <div className="text-slate-400 text-sm">Loading system status…</div>
      ) : null}
    </div>
  );
}
