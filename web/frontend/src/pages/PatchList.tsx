import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, CumulativePatchListItem } from "../api/client";
import DataTable from "../components/DataTable";
import StatusBadge from "../components/StatusBadge";

export default function PatchList() {
  const navigate = useNavigate();
  const [patches, setPatches] = useState<CumulativePatchListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");

  useEffect(() => {
    const params: Record<string, string> = {};
    if (statusFilter) params.build_status = statusFilter;
    api.listPatches(params).then(setPatches).finally(() => setLoading(false));
  }, [statusFilter]);

  const columns = [
    {
      header: "Nome",
      accessor: (row: CumulativePatchListItem) => (
        <span className="font-medium text-brand-700 dark:text-brand-400">{row.name}</span>
      ),
    },
    {
      header: "Kernel",
      accessor: (row: CumulativePatchListItem) => (
        <span className="font-mono text-xs">{row.kernel_version}</span>
      ),
    },
    {
      header: "CVEs",
      accessor: (row: CumulativePatchListItem) => (
        <span className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-brand-100 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300 text-xs font-bold">
          {row.cve_count}
        </span>
      ),
    },
    {
      header: "Build",
      accessor: (row: CumulativePatchListItem) => <StatusBadge status={row.build_status} />,
    },
    {
      header: "Validação",
      accessor: (row: CumulativePatchListItem) => <StatusBadge status={row.validation_status} />,
    },
    {
      header: "Criado em",
      accessor: (row: CumulativePatchListItem) => new Date(row.created_at).toLocaleString("pt-BR"),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Patches Cumulativos</h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Patches que agrupam múltiplas CVEs em um único módulo .ko</p>
        </div>
        <button className="btn-primary" onClick={() => navigate("/patches/new")}>
          Criar Cumulativo
        </button>
      </div>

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
          data={patches}
          onRowClick={(row) => navigate(`/patches/${row.id}`)}
          emptyMessage="Nenhum patch cumulativo criado"
        />
      )}
    </div>
  );
}
