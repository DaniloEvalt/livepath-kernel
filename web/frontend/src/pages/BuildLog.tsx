import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, BuildItem, QueueStatus } from "../api/client";
import DataTable from "../components/DataTable";
import StatusBadge from "../components/StatusBadge";
import { ArrowPathIcon, QueueListIcon, FunnelIcon } from "@heroicons/react/24/outline";

export default function BuildLog() {
  const navigate = useNavigate();
  const [builds, setBuilds] = useState<BuildItem[]>([]);
  const [queue, setQueue] = useState<QueueStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");

  const fetchData = async () => {
    const params: Record<string, string> = {};
    if (statusFilter) params.status = statusFilter;
    const [buildsData, queueData] = await Promise.all([
      api.listBuilds(params),
      api.getQueueStatus(),
    ]);
    setBuilds(buildsData);
    setQueue(queueData);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 5000);
    return () => clearInterval(interval);
  }, [statusFilter]);

  const columns = [
    {
      header: "Build ID",
      accessor: (row: BuildItem) => (
        <span className="font-mono text-sm font-bold text-brand-600 dark:text-brand-400">{row.id.slice(0, 12)}</span>
      ),
    },
    {
      header: "Status",
      accessor: (row: BuildItem) => <StatusBadge status={row.status} />,
    },
    {
      header: "Trigger",
      accessor: (row: BuildItem) => (
        <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">{row.trigger === "auto" ? "Automático" : "Manual"}</span>
      ),
    },
    {
      header: "Posição na Fila",
      accessor: (row: BuildItem) =>
        row.queue_position != null ? (
          <span className="inline-flex items-center justify-center h-6 w-6 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold ring-1 ring-amber-500/20 text-xs">
            #{row.queue_position}
          </span>
        ) : "—",
    },
    {
      header: "Início",
      accessor: (row: BuildItem) =>
        row.started_at ? <span className="text-sm text-gray-600 dark:text-slate-400">{new Date(row.started_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span> : "—",
    },
    {
      header: "Fim",
      accessor: (row: BuildItem) =>
        row.finished_at ? <span className="text-sm text-gray-600 dark:text-slate-400">{new Date(row.finished_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span> : "—",
    },
    {
      header: "Criado em",
      accessor: (row: BuildItem) => (
        <span className="text-sm text-gray-500 dark:text-slate-500">{new Date(row.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span>
      ),
    },
  ];

  return (
    <div className="space-y-8 animate-slide-up">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-display font-bold text-gray-900 dark:text-white tracking-tight">Histórico de Builds</h2>
          <p className="mt-1 text-sm font-medium text-gray-500 dark:text-slate-400">Monitoramento de compilação e status da fila</p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {queue && (
          <div className="glass-card p-6 md:col-span-2 flex items-center justify-between gap-6 relative overflow-hidden">
            <div className="absolute -right-6 -top-6 text-brand-500/5 dark:text-brand-500/10 pointer-events-none">
              <QueueListIcon className="h-32 w-32" />
            </div>
            
            <div className="flex items-center gap-5 relative z-10">
              <div className="h-12 w-12 rounded-xl bg-brand-500/10 flex items-center justify-center text-brand-600 dark:text-brand-400 border border-brand-500/20">
                <QueueListIcon className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-display font-semibold text-gray-900 dark:text-white">Status da Fila</h3>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
                  <div className="flex items-center gap-2">
                    <span className="text-gray-500 dark:text-slate-400 font-medium">Build Ativo:</span>
                    {queue.active ? (
                      <StatusBadge status={queue.active.status} />
                    ) : (
                      <span className="text-gray-400 dark:text-slate-500 font-medium bg-gray-100 dark:bg-slate-800 px-2 py-0.5 rounded-md">Nenhum</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-gray-500 dark:text-slate-400 font-medium">Na Fila:</span>
                    <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-brand-500/10 text-brand-700 dark:text-brand-400 font-bold border border-brand-500/20">
                      {queue.queue_length}
                    </span>
                  </div>
                </div>
              </div>
            </div>
            <button className="btn-secondary h-10 w-10 p-0 flex items-center justify-center rounded-xl relative z-10" onClick={fetchData} title="Atualizar fila">
              <ArrowPathIcon className={`h-5 w-5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        )}

        <div className="glass-card p-6 flex flex-col justify-center gap-3">
          <label className="text-sm font-medium text-gray-500 dark:text-slate-400 flex items-center gap-2">
            <FunnelIcon className="h-4 w-4" />
            Filtrar por Status
          </label>
          <div className="relative">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full appearance-none rounded-xl border border-gray-200/80 dark:border-white/10 bg-white/50 dark:bg-slate-800/50 py-2.5 pl-4 pr-10 text-sm font-medium text-gray-700 dark:text-gray-200 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-all"
            >
              <option value="">Todos os status</option>
              <option value="queued">Queued</option>
              <option value="building">Building</option>
              <option value="validating">Validating</option>
              <option value="success">Success</option>
              <option value="failed">Failed</option>
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-gray-500">
              <svg className="h-4 w-4 fill-current" viewBox="0 0 20 20">
                <path d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" />
              </svg>
            </div>
          </div>
        </div>
      </div>

      <div className="glass-card p-4 sm:p-6">
        {loading ? (
          <div className="flex justify-center py-16">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={builds}
            onRowClick={(row) => navigate(`/patches/${row.cumulative_patch_id}`)}
            emptyMessage="Nenhum build registrado."
          />
        )}
      </div>
    </div>
  );
}
