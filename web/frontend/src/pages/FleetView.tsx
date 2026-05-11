import { useEffect, useState } from "react";
import { api, ServerListItem } from "../api/client";
import DataTable from "../components/DataTable";
import StatusBadge from "../components/StatusBadge";
import { ServerStackIcon, PlusIcon, ShieldCheckIcon, SignalIcon } from "@heroicons/react/24/outline";

const GROUP_OPTIONS = ["", "canary", "early_adopters", "production_wave1", "production_wave2", "production_final"];
const HEALTH_OPTIONS = ["", "healthy", "degraded", "unreachable", "unknown"];

export default function FleetView() {
  const [servers, setServers] = useState<ServerListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [groupFilter, setGroupFilter] = useState("");
  const [healthFilter, setHealthFilter] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [newServer, setNewServer] = useState({ hostname: "", ip: "", kernel_version: "", group: "canary" });
  const [adding, setAdding] = useState(false);

  const fetchServers = async () => {
    setLoading(true);
    const params: Record<string, string> = {};
    if (groupFilter) params.group = groupFilter;
    if (healthFilter) params.health_status = healthFilter;
    const data = await api.listServers(params);
    setServers(data);
    setLoading(false);
  };

  useEffect(() => {
    fetchServers();
  }, [groupFilter, healthFilter]);

  const handleAddServer = async () => {
    if (!newServer.hostname) return;
    setAdding(true);
    try {
      await api.createServer(newServer);
      setShowAdd(false);
      setNewServer({ hostname: "", ip: "", kernel_version: "", group: "canary" });
      await fetchServers();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Erro ao adicionar servidor");
    } finally {
      setAdding(false);
    }
  };

  const agentCount = servers.filter((s) => s.reported_at).length;

  const selectCls =
    "rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 py-2 px-3 text-sm text-gray-700 dark:text-gray-200 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500";

  const inputCls =
    "mt-1 w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 py-2 px-3 text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500";

  const columns = [
    {
      header: "Hostname",
      accessor: (row: ServerListItem) => (
        <div className="flex items-center gap-2">
          <ServerStackIcon className="h-4 w-4 text-gray-400" />
          <span className="font-medium text-gray-900 dark:text-white">{row.hostname}</span>
        </div>
      ),
    },
    {
      header: "IP",
      accessor: (row: ServerListItem) => (
        <span className="font-mono text-xs text-gray-500 dark:text-gray-400">{row.ip || "—"}</span>
      ),
    },
    {
      header: "Kernel",
      accessor: (row: ServerListItem) => (
        <span className="font-mono text-xs">{row.kernel_version || "—"}</span>
      ),
    },
    {
      header: "Grupo",
      accessor: (row: ServerListItem) => <StatusBadge status={row.group} />,
    },
    {
      header: "Saúde",
      accessor: (row: ServerListItem) => <StatusBadge status={row.health_status} />,
    },
    {
      header: "Patch Ativo",
      accessor: (row: ServerListItem) =>
        row.active_livepatch_module ? (
          <div className="flex items-center gap-1">
            <ShieldCheckIcon className="h-4 w-4 text-green-500" />
            <span className="text-xs text-green-700 dark:text-green-400 font-mono">{row.active_livepatch_module}</span>
          </div>
        ) : (
          <span className="text-xs text-gray-400 dark:text-gray-500">nenhum</span>
        ),
    },
    {
      header: "Agent",
      accessor: (row: ServerListItem) =>
        row.reported_at ? (
          <div className="flex items-center gap-1">
            <SignalIcon className="h-3.5 w-3.5 text-green-500" />
            <span className="text-xs text-gray-500 dark:text-gray-400">{new Date(row.reported_at).toLocaleString("pt-BR")}</span>
          </div>
        ) : (
          <span className="text-xs text-gray-400 dark:text-gray-500">sem agent</span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Fleet View</h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {servers.length} servidores ({agentCount} com agent ativo)
          </p>
        </div>
        <button className="btn-primary" onClick={() => setShowAdd(true)}>
          <PlusIcon className="h-4 w-4 mr-1" />
          Adicionar Servidor
        </button>
      </div>

      <div className="flex items-center gap-3">
        <select value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)} className={selectCls}>
          <option value="">Todos os grupos</option>
          {GROUP_OPTIONS.filter(Boolean).map((g) => (
            <option key={g} value={g}>{g.replace(/_/g, " ")}</option>
          ))}
        </select>
        <select value={healthFilter} onChange={(e) => setHealthFilter(e.target.value)} className={selectCls}>
          <option value="">Todas saúdes</option>
          {HEALTH_OPTIONS.filter(Boolean).map((h) => (
            <option key={h} value={h}>{h}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
        </div>
      ) : (
        <DataTable columns={columns} data={servers} emptyMessage="Nenhum servidor registrado" />
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-gray-800 p-6 shadow-2xl border border-transparent dark:border-gray-700">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">Adicionar Servidor</h3>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Ou instale o agent para registro automático
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Hostname *</label>
                <input
                  type="text"
                  value={newServer.hostname}
                  onChange={(e) => setNewServer({ ...newServer, hostname: e.target.value })}
                  className={inputCls}
                  placeholder="server-prod-01"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">IP</label>
                <input
                  type="text"
                  value={newServer.ip}
                  onChange={(e) => setNewServer({ ...newServer, ip: e.target.value })}
                  className={inputCls}
                  placeholder="192.168.1.100"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Kernel Version</label>
                <input
                  type="text"
                  value={newServer.kernel_version}
                  onChange={(e) => setNewServer({ ...newServer, kernel_version: e.target.value })}
                  className={inputCls}
                  placeholder="6.8.0-101-generic"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Grupo</label>
                <select
                  value={newServer.group}
                  onChange={(e) => setNewServer({ ...newServer, group: e.target.value })}
                  className={inputCls}
                >
                  {GROUP_OPTIONS.filter(Boolean).map((g) => (
                    <option key={g} value={g}>{g.replace(/_/g, " ")}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button className="btn-secondary" onClick={() => setShowAdd(false)}>Cancelar</button>
              <button className="btn-primary" onClick={handleAddServer} disabled={adding || !newServer.hostname}>
                {adding ? "Adicionando..." : "Adicionar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
