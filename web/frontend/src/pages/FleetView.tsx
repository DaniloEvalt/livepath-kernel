import { useEffect, useState } from "react";
import { api, ServerListItem } from "../api/client";
import DataTable from "../components/DataTable";
import StatusBadge from "../components/StatusBadge";
import { ServerStackIcon, PlusIcon, ShieldCheckIcon, SignalIcon, FunnelIcon } from "@heroicons/react/24/outline";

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
    "w-full appearance-none rounded-xl border border-gray-200/80 dark:border-white/10 bg-white/50 dark:bg-slate-800/50 py-2.5 pl-9 pr-8 text-sm font-medium text-gray-700 dark:text-gray-200 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-all";

  const inputCls =
    "mt-1.5 w-full rounded-xl border border-gray-200/80 dark:border-white/10 bg-white/50 dark:bg-slate-800/50 py-2.5 px-4 text-sm font-medium text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-slate-500 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-all";

  const columns = [
    {
      header: "Hostname",
      accessor: (row: ServerListItem) => (
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-lg bg-gray-100 dark:bg-slate-800 flex items-center justify-center text-gray-500 dark:text-slate-400 border border-gray-200/50 dark:border-white/5">
            <ServerStackIcon className="h-4 w-4" />
          </div>
          <span className="font-semibold text-gray-900 dark:text-white">{row.hostname}</span>
        </div>
      ),
    },
    {
      header: "IP",
      accessor: (row: ServerListItem) => (
        <span className="font-mono text-sm text-gray-600 dark:text-slate-400">{row.ip || "—"}</span>
      ),
    },
    {
      header: "Kernel",
      accessor: (row: ServerListItem) => (
        <span className="font-mono text-xs font-medium bg-gray-100 dark:bg-slate-800/80 px-2 py-1 rounded-md text-gray-700 dark:text-gray-300 border border-gray-200/50 dark:border-white/5">{row.kernel_version || "—"}</span>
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
          <div className="flex items-center gap-1.5 bg-green-50 dark:bg-green-500/10 text-green-700 dark:text-green-400 px-2.5 py-1 rounded-md border border-green-500/20 w-fit">
            <ShieldCheckIcon className="h-4 w-4" />
            <span className="text-xs font-mono font-bold">{row.active_livepatch_module}</span>
          </div>
        ) : (
          <span className="text-xs font-medium text-gray-400 dark:text-slate-500 bg-gray-50 dark:bg-slate-800/50 px-2 py-1 rounded-md border border-gray-100 dark:border-white/5">Nenhum</span>
        ),
    },
    {
      header: "Agent Report",
      accessor: (row: ServerListItem) =>
        row.reported_at ? (
          <div className="flex flex-col">
            <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
              <SignalIcon className="h-3.5 w-3.5" />
              <span className="text-xs font-semibold">Ativo</span>
            </div>
            <span className="text-[10px] text-gray-500 dark:text-slate-500 mt-0.5">{new Date(row.reported_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span>
          </div>
        ) : (
          <div className="flex flex-col">
            <div className="flex items-center gap-1.5 text-gray-400 dark:text-slate-500">
              <SignalIcon className="h-3.5 w-3.5" />
              <span className="text-xs font-semibold">Sem Agent</span>
            </div>
          </div>
        ),
    },
  ];

  return (
    <div className="space-y-8 animate-slide-up">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-display font-bold text-gray-900 dark:text-white tracking-tight">Fleet View</h2>
          <div className="mt-2 flex items-center gap-3">
            <span className="text-sm font-medium text-gray-500 dark:text-slate-400">
              Total: <strong className="text-gray-900 dark:text-white">{servers.length}</strong>
            </span>
            <span className="w-1 h-1 rounded-full bg-gray-300 dark:bg-slate-600"></span>
            <span className="text-sm font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
              <div className="h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]"></div>
              {agentCount} agents ativos
            </span>
          </div>
        </div>
        <button className="btn-primary" onClick={() => setShowAdd(true)}>
          <PlusIcon className="h-5 w-5 mr-1" />
          Adicionar Servidor
        </button>
      </div>

      <div className="glass-card p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="relative w-full sm:w-64">
            <FunnelIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 pointer-events-none" />
            <select value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)} className={selectCls}>
              <option value="">Todos os grupos de rollout</option>
              {GROUP_OPTIONS.filter(Boolean).map((g) => (
                <option key={g} value={g}>{g.replace(/_/g, " ")}</option>
              ))}
            </select>
          </div>
          <div className="relative w-full sm:w-64">
            <FunnelIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 pointer-events-none" />
            <select value={healthFilter} onChange={(e) => setHealthFilter(e.target.value)} className={selectCls}>
              <option value="">Status de saúde</option>
              {HEALTH_OPTIONS.filter(Boolean).map((h) => (
                <option key={h} value={h}>{h.charAt(0).toUpperCase() + h.slice(1)}</option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
          </div>
        ) : (
          <DataTable columns={columns} data={servers} emptyMessage="Nenhum servidor encontrado para os filtros selecionados." />
        )}
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 dark:bg-black/60 backdrop-blur-md p-4 animate-fade-in">
          <div className="w-full max-w-md rounded-2xl bg-white/95 dark:bg-slate-900/95 p-6 shadow-2xl border border-white/20 dark:border-white/10 animate-slide-up ring-1 ring-black/5">
            <div className="flex items-center gap-3 border-b border-gray-100 dark:border-white/5 pb-4 mb-6">
              <div className="h-10 w-10 rounded-xl bg-brand-500/10 flex items-center justify-center text-brand-600 dark:text-brand-400">
                <ServerStackIcon className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-xl font-display font-bold text-gray-900 dark:text-white">Adicionar Servidor</h3>
                <p className="text-xs font-medium text-gray-500 dark:text-slate-400">
                  Ou instale o agent para registro automático
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-gray-700 dark:text-gray-300">Hostname <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  value={newServer.hostname}
                  onChange={(e) => setNewServer({ ...newServer, hostname: e.target.value })}
                  className={inputCls}
                  placeholder="server-prod-01"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 dark:text-gray-300">Endereço IP</label>
                <input
                  type="text"
                  value={newServer.ip}
                  onChange={(e) => setNewServer({ ...newServer, ip: e.target.value })}
                  className={inputCls}
                  placeholder="192.168.1.100"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 dark:text-gray-300">Versão do Kernel</label>
                <input
                  type="text"
                  value={newServer.kernel_version}
                  onChange={(e) => setNewServer({ ...newServer, kernel_version: e.target.value })}
                  className={inputCls}
                  placeholder="6.8.0-101-generic"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 dark:text-gray-300">Grupo de Rollout</label>
                <select
                  value={newServer.group}
                  onChange={(e) => setNewServer({ ...newServer, group: e.target.value })}
                  className={`${inputCls} appearance-none`}
                >
                  {GROUP_OPTIONS.filter(Boolean).map((g) => (
                    <option key={g} value={g}>{g.replace(/_/g, " ")}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-8 flex justify-end gap-3 pt-4 border-t border-gray-100 dark:border-white/5">
              <button className="btn-secondary" onClick={() => setShowAdd(false)}>Cancelar</button>
              <button className="btn-primary shadow-lg shadow-brand-500/20" onClick={handleAddServer} disabled={adding || !newServer.hostname}>
                {adding ? (
                  <>
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-white mr-2" />
                    Registrando...
                  </>
                ) : (
                  "Registrar Servidor"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
