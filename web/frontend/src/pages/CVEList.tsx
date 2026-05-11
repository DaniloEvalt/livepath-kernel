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
    const params: Record<string, string> = {};
    if (search) params.search = search;
    if (severity) params.severity = severity;
    if (status) params.status = status;
    const data = await api.listCVEs(params);
    setCves(data);
    setLoading(false);
  }, [search, severity, status]);

  useEffect(() => {
    fetchCVEs();
  }, [fetchCVEs]);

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
        <span className="font-mono text-sm font-medium text-brand-700 dark:text-brand-400">{row.cve_id}</span>
      ),
    },
    {
      header: "Título",
      accessor: (row: CVEListItem) => (
        <span className="text-sm text-gray-700 dark:text-gray-300 line-clamp-1">{row.title || "—"}</span>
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
        row.published_at ? new Date(row.published_at).toLocaleDateString("pt-BR") : "—",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white">CVEs de Kernel</h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Vulnerabilidades monitoradas</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            className="btn-secondary flex items-center gap-2"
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
            <ArrowPathIcon className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Sincronizando..." : "Sincronizar CVEs"}
          </button>
          <button
            className="btn-secondary flex items-center gap-2 text-xs"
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
            <ArrowPathIcon className={`h-4 w-4 ${syncingSev ? "animate-spin" : ""}`} />
            {syncingSev ? sevProgress : "Atualizar Severidades"}
          </button>
          <button className="btn-primary" onClick={() => navigate("/patches/new")}>
            Criar Patch Cumulativo
          </button>
        </div>
      </div>

      {syncMsg && (
        <div className="rounded-lg border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-900/30 px-4 py-3 text-sm text-brand-700 dark:text-brand-300">
          {syncMsg}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <MagnifyingGlassIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Buscar CVE ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 py-2 pl-9 pr-3 text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>
        <div className="flex items-center gap-2">
          <FunnelIcon className="h-4 w-4 text-gray-400" />
          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
            className="rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 py-2 px-3 text-sm text-gray-700 dark:text-gray-200 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          >
            <option value="">Todas severidades</option>
            {SEVERITY_OPTIONS.filter(Boolean).map((s) => (
              <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
            ))}
          </select>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 py-2 px-3 text-sm text-gray-700 dark:text-gray-200 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          >
            <option value="">Todos status</option>
            {STATUS_OPTIONS.filter(Boolean).map((s) => (
              <option key={s} value={s}>{s.replace(/_/g, " ")}</option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
        </div>
      ) : (
        <DataTable columns={columns} data={cves} emptyMessage="Nenhuma CVE encontrada" />
      )}
    </div>
  );
}
