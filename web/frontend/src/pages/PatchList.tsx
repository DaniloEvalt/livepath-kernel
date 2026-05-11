import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, CumulativePatchListItem } from "../api/client";
import DataTable from "../components/DataTable";
import StatusBadge from "../components/StatusBadge";
import { FunnelIcon } from "@heroicons/react/24/outline";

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
        <span className="font-medium text-brand-600 dark:text-brand-400">{row.name}</span>
      ),
    },
    {
      header: "Kernel",
      accessor: (row: CumulativePatchListItem) => (
        <span className="font-mono text-xs font-medium text-gray-600 dark:text-slate-400">{row.kernel_version}</span>
      ),
    },
    {
      header: "CVEs",
      accessor: (row: CumulativePatchListItem) => (
        <span className="inline-flex items-center justify-center h-6 w-6 rounded-md bg-brand-500/10 dark:bg-brand-500/20 text-brand-700 dark:text-brand-300 text-xs font-bold ring-1 ring-brand-500/20">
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
      accessor: (row: CumulativePatchListItem) => (
        <span className="text-gray-500 dark:text-slate-400 text-sm">{new Date(row.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span>
      ),
    },
  ];

  return (
    <div className="space-y-8 animate-slide-up">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-display font-bold text-gray-900 dark:text-white tracking-tight">Patches Cumulativos</h2>
          <p className="mt-1 text-sm font-medium text-gray-500 dark:text-slate-400">Patches que agrupam múltiplas CVEs em um único módulo</p>
        </div>
        <button className="btn-primary" onClick={() => navigate("/patches/new")}>
          Criar Cumulativo
        </button>
      </div>

      <div className="glass-card p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="relative w-full sm:w-48">
            <FunnelIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 pointer-events-none" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full appearance-none rounded-xl border border-gray-200/80 dark:border-white/10 bg-white/50 dark:bg-slate-800/50 py-2.5 pl-9 pr-8 text-sm font-medium text-gray-700 dark:text-gray-200 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-all"
            >
              <option value="">Todos status de build</option>
              <option value="queued">Queued</option>
              <option value="building">Building</option>
              <option value="validating">Validating</option>
              <option value="success">Success</option>
              <option value="failed">Failed</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={patches}
            onRowClick={(row) => navigate(`/patches/${row.id}`)}
            emptyMessage="Nenhum patch cumulativo encontrado"
          />
        )}
      </div>
    </div>
  );
}
