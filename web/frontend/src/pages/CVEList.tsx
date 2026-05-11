import { useEffect, useState, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { api, CVEListItem, SeveritySyncStatus } from "../api/client";
import DataTable from "../components/DataTable";
import SeverityBadge from "../components/SeverityBadge";
import StatusBadge from "../components/StatusBadge";
import { MagnifyingGlassIcon, FunnelIcon, ArrowPathIcon } from "@heroicons/react/24/outline";

const SEVERITY_OPTIONS = ["", "critical", "high", "medium", "low", "unknown"];
const STATUS_OPTIONS = ["", "new", "analyzing", "patch_available", "patch_applied", "ignored"];

export default function CVEList() {
  const navigate = useNavigate();
  const [cves, setCves] = useState<CVEListItem[]>([]);
  const [page, setPage] = useState(1);
  const limit = 50;
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [severity, setSeverity] = useState("");
  const [status, setStatus] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [syncingSev, setSyncingSev] = useState(false);
  const [syncMsg, setSyncMsg] = useState("");
  const [sevProgress, setSevProgress] = useState("Atualizando...");
  const sevPollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchCVEs = useCallback(async () => {
    setLoading(true);
    const params: Record<string, string> = {
      skip: ((page - 1) * limit).toString(),
      limit: limit.toString(),
    };
    if (search) params.search = search;
    if (severity) params.severity = severity;
    if (status) params.status = status;
    const data = await api.listCVEs(params);
    setCves(data);
    setLoading(false);
  }, [search, severity, status, page]);

  useEffect(() => {
    fetchCVEs();
  }, [fetchCVEs]);

  // Reset page when filters change
  useEffect(() => {
    setPage(1);
  }, [search, severity, status]);

  const stopSevPolling = useCallback(() => {
    if (sevPollRef.current) {
      clearInterval(sevPollRef.current);
      sevPollRef.current = null;
    }
  }, []);

  const startSevPolling = useCallback(() => {
    stopSevPolling();
    sevPollRef.current = setInterval(async () => {
      try {
        const st: SeveritySyncStatus = await api.getSeveritySyncStatus();
        if (st.total > 0) {
          setSevProgress(`${st.progress}/${st.total} (${st.updated} atualizadas)`);
        }
        setSyncMsg(st.message);
        if (st.status === "completed") {
          stopSevPolling();
          setSyncingSev(false);
          await fetchCVEs();
        }
      } catch {
        stopSevPolling();
        setSyncingSev(false);
      }
    }, 3000);
  }, [stopSevPolling, fetchCVEs]);

  useEffect(() => stopSevPolling, [stopSevPolling]);

  const columns = [
    {
      header: "CVE ID",
      accessor: (row: CVEListItem) => (
        <span className="font-mono text-sm font-bold text-brand-600 dark:text-brand-400">{row.cve_id}</span>
      ),
    },
    {
      header: "Título",
      accessor: (row: CVEListItem) => (
        <span className="text-sm font-medium text-gray-700 dark:text-gray-300 line-clamp-1">{row.title || "—"}</span>
      ),
    },
    {
      header: "Severidade",
      accessor: (row: CVEListItem) => <SeverityBadge severity={row.severity} />,
    },
    {
      header: "Status",
      accessor: (row: CVEListItem) => <StatusBadge status={row.status} />,
    },
    {
      header: "Publicado",
      accessor: (row: CVEListItem) =>
        row.published_at ? <span className="text-gray-500 dark:text-slate-400">{new Date(row.published_at).toLocaleDateString("pt-BR")}</span> : "—",
    },
  ];

  return (
    <div className="space-y-8 animate-slide-up">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-display font-bold text-gray-900 dark:text-white tracking-tight">CVEs de Kernel</h2>
          <p className="mt-1 text-sm font-medium text-gray-500 dark:text-slate-400">Gerenciamento e monitoramento de vulnerabilidades</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            className="btn-secondary"
            onClick={async () => {
              setSyncing(true);
              setSyncMsg("");
              try {
                const result = await api.syncCVEs();
                setSyncMsg(result.message);
                if (result.status === "completed") {
                  await fetchCVEs();
                } else {
                  setTimeout(() => { fetchCVEs(); setSyncMsg(""); }, 5000);
                }
              } catch (err) {
                setSyncMsg(err instanceof Error ? err.message : "Erro ao sincronizar");
              } finally {
                setSyncing(false);
              }
            }}
            disabled={syncing}
          >
            <ArrowPathIcon className={`h-4 w-4 mr-2 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Sincronizando..." : "Sincronizar CVEs"}
          </button>
          <button
            className="btn-secondary"
            onClick={async () => {
              setSyncingSev(true);
              setSyncMsg("");
              try {
                const result = await api.syncSeverities();
                setSyncMsg(result.message);
                if (result.status === "started" || result.status === "running") {
                  startSevPolling();
                }
              } catch (err) {
                setSyncMsg(err instanceof Error ? err.message : "Erro ao atualizar severidades");
                setSyncingSev(false);
              }
            }}
            disabled={syncingSev}
          >
            <ArrowPathIcon className={`h-4 w-4 mr-2 ${syncingSev ? "animate-spin" : ""}`} />
            {syncingSev ? sevProgress : "Atualizar Severidades"}
          </button>
          <button className="btn-primary" onClick={() => navigate("/patches/new")}>
            Criar Patch Cumulativo
          </button>
        </div>
      </div>

      {syncMsg && (
        <div className="rounded-xl border border-brand-200/50 dark:border-brand-500/20 bg-brand-50/50 dark:bg-brand-500/10 px-4 py-3 text-sm font-medium text-brand-700 dark:text-brand-300 animate-fade-in backdrop-blur-sm">
          {syncMsg}
        </div>
      )}

      <div className="glass-card p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <MagnifyingGlassIcon className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Buscar CVE ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-gray-200/80 dark:border-white/10 bg-white/50 dark:bg-slate-800/50 py-2.5 pl-10 pr-4 text-sm font-medium text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-slate-500 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-all"
            />
          </div>
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <div className="relative w-full sm:w-48">
              <FunnelIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 pointer-events-none" />
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="w-full appearance-none rounded-xl border border-gray-200/80 dark:border-white/10 bg-white/50 dark:bg-slate-800/50 py-2.5 pl-9 pr-8 text-sm font-medium text-gray-700 dark:text-gray-200 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-all"
              >
                <option value="">Todas severidades</option>
                {SEVERITY_OPTIONS.filter(Boolean).map((s) => (
                  <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
                ))}
              </select>
            </div>
            <div className="relative w-full sm:w-48">
              <FunnelIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 pointer-events-none" />
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full appearance-none rounded-xl border border-gray-200/80 dark:border-white/10 bg-white/50 dark:bg-slate-800/50 py-2.5 pl-9 pr-8 text-sm font-medium text-gray-700 dark:text-gray-200 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-all"
              >
                <option value="">Todos status</option>
                {STATUS_OPTIONS.filter(Boolean).map((s) => (
                  <option key={s} value={s}>{s.replace(/_/g, " ")}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
          </div>
        ) : (
          <>
            <DataTable 
              columns={columns} 
              data={cves} 
              emptyMessage="Nenhuma CVE encontrada para os filtros aplicados."
              onRowClick={(row) => window.open(`https://nvd.nist.gov/vuln/detail/${row.cve_id}`, '_blank')}
            />
            
            <div className="flex items-center justify-between border-t border-gray-200/50 dark:border-white/10 pt-4 mt-4">
              <span className="text-sm text-gray-600 dark:text-gray-400">
                Página {page}
              </span>
              <div className="flex gap-2">
                <button
                  className="btn-secondary py-1 px-3"
                  disabled={page === 1}
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                >
                  Anterior
                </button>
                <button
                  className="btn-secondary py-1 px-3"
                  disabled={cves.length < limit}
                  onClick={() => setPage(p => p + 1)}
                >
                  Próxima
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
