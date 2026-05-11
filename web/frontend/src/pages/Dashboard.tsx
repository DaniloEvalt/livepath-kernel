import { useEffect, useState } from "react";
import { api, DashboardStats, ActivityItem } from "../api/client";
import StatsCard from "../components/StatsCard";
import StatusBadge from "../components/StatusBadge";
import {
  BugAntIcon,
  ExclamationTriangleIcon,
  WrenchScrewdriverIcon,
  CheckBadgeIcon,
  XMarkIcon,
  ServerStackIcon,
  ShieldExclamationIcon,
  ExclamationCircleIcon,
} from "@heroicons/react/24/outline";

export default function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getDashboardStats()
      .then(setStats)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
      </div>
    );
  }

  if (!stats) return <p className="text-gray-500 dark:text-gray-400">Erro ao carregar dados.</p>;

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Dashboard</h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Visao geral do Livepatch Manager</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatsCard title="Total CVEs" value={stats.total_cves} icon={<BugAntIcon />} color="blue" />
        <StatsCard title="CVEs Criticas" value={stats.critical_cves} icon={<ExclamationTriangleIcon />} color="red" />
        <StatsCard
          title="CVEs sem Patch"
          value={stats.cves_without_patch}
          icon={<ExclamationCircleIcon />}
          color="yellow"
          subtitle="CVEs nao cobertas por nenhum patch"
        />
        <StatsCard
          title="Servidores Vulneraveis"
          value={stats.vulnerable_servers}
          icon={<ShieldExclamationIcon />}
          color="red"
          subtitle={`de ${stats.total_servers} servidores`}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatsCard title="Patches Cumulativos" value={stats.total_patches} icon={<WrenchScrewdriverIcon />} color="purple" />
        <StatsCard title="Builds OK" value={stats.successful_patches} icon={<CheckBadgeIcon />} color="green" />
        <StatsCard title="Builds Falharam" value={stats.failed_patches} icon={<XMarkIcon />} color="yellow" />
        <StatsCard
          title="Servidores"
          value={stats.total_servers}
          icon={<ServerStackIcon />}
          color="gray"
          subtitle={`${stats.fleet_coverage_pct}% com patch ativo`}
        />
      </div>

      <div className="card">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Atividades Recentes</h3>
        {stats.recent_activities.length === 0 ? (
          <p className="text-sm text-gray-400 dark:text-gray-500">Nenhuma atividade registrada.</p>
        ) : (
          <div className="space-y-3">
            {stats.recent_activities.map((act: ActivityItem) => (
              <div
                key={act.id}
                className="flex items-center justify-between rounded-lg border border-gray-100 dark:border-gray-700 px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <StatusBadge status={act.status} />
                  <span className="text-sm text-gray-700 dark:text-gray-300">
                    Build <span className="font-mono text-xs text-gray-500 dark:text-gray-400">{act.id.slice(0, 8)}</span>
                  </span>
                  <span className="text-xs text-gray-400 dark:text-gray-500">
                    {act.trigger === "auto" ? "automatico" : "manual"}
                  </span>
                </div>
                <time className="text-xs text-gray-400 dark:text-gray-500">
                  {new Date(act.created_at).toLocaleString("pt-BR")}
                </time>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
