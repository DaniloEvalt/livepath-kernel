import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, BuildItem, QueueStatus } from "../api/client";
import DataTable from "../components/DataTable";
import StatusBadge from "../components/StatusBadge";
import { ArrowPathIcon, QueueListIcon } from "@heroicons/react/24/outline";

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
        <span className="font-mono text-xs text-gray-600 dark:text-gray-400">{row.id.slice(0, 12)}</span>
      ),
    },
    {
      header: "Status",
      accessor: (row: BuildItem) => <StatusBadge status={row.status} />,
    },
    {
      header: "Trigger",
      accessor: (row: BuildItem) => (
        <span className="text-xs text-gray-500 dark:text-gray-400">{row.trigger === "auto" ? "automatico" : "manual"}</span>
      ),
    },
    {
      header: "Posicao na Fila",
      accessor: (row: BuildItem) =>
        row.queue_position != null ? `#${row.queue_position}` : "—",
    },
    {
      header: "Inicio",
      accessor: (row: BuildItem) =>
        row.started_at ? new Date(row.started_at).toLocaleString("pt-BR") : "—",
    },
    {
      header: "Fim",
      accessor: (row: BuildItem) =>
        row.finished_at ? new Date(row.finished_at).toLocaleString("pt-BR") : "—",
    },
    {
      header: "Criado em",
      accessor: (row: BuildItem) => new Date(row.created_at).toLocaleString("pt-BR"),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Builds</h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Lista de builds e status da fila</p>
      </div>

      {queue && (
        <div className="card flex items-center gap-6">
          <QueueListIcon className="h-8 w-8 text-brand-500" />
          <div className="flex-1">
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Status da Fila</h3>
            <div className="mt-1 flex items-center gap-6 text-sm">
              <span className="text-gray-500 dark:text-gray-400">
                Build ativo:{" "}
                {queue.active ? (
                  <StatusBadge status={queue.active.status} />
                ) : (
                  <span className="text-gray-400 dark:text-gray-500">nenhum</span>
                )}
              </span>
              <span className="text-gray-500 dark:text-gray-400">
                Na fila: <span className="font-semibold text-gray-900 dark:text-white">{queue.queue_length}</span>
              </span>
            </div>
          </div>
          <button className="btn-secondary text-xs" onClick={fetchData}>
            <ArrowPathIcon className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="flex items-center gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 py-2 px-3 text-sm text-gray-700 dark:text-gray-200 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        >
          <option value="">Todos status</option>
          <option value="queued">Queued</option>
          <option value="building">Building</option>
          <option value="validating">Validating</option>
          <option value="success">Success</option>
          <option value="failed">Failed</option>
        </select>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={builds}
          onRowClick={(row) => navigate(`/patches/${row.cumulative_patch_id}`)}
          emptyMessage="Nenhum build registrado"
        />
      )}
    </div>
  );
}
