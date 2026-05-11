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
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
      </div>
    );
  }

  if (!stats) return <p className="text-gray-500 dark:text-gray-400">Erro ao carregar dados.</p>;

  return (
    <div className="space-y-10 animate-slide-up">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-display font-bold text-gray-900 dark:text-white tracking-tight">Dashboard</h2>
          <p className="mt-1 text-sm font-medium text-gray-500 dark:text-slate-400">Visão geral e status da frota</p>
        </div>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <StatsCard title="Total CVEs" value={stats.total_cves} icon={<BugAntIcon />} color="brand" />
        <StatsCard title="CVEs Críticas" value={stats.critical_cves} icon={<ExclamationTriangleIcon />} color="red" />
        <StatsCard
          title="CVEs sem Patch"
          value={stats.cves_without_patch}
          icon={<ExclamationCircleIcon />}
          color="yellow"
          subtitle="Aguardando mitigação"
        />
        <StatsCard
          title="Servidores Vulneráveis"
          value={stats.vulnerable_servers}
          icon={<ShieldExclamationIcon />}
          color="red"
          subtitle={`de ${stats.total_servers} servidores na frota`}
        />
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <StatsCard title="Patches Cumulativos" value={stats.total_patches} icon={<WrenchScrewdriverIcon />} color="purple" />
        <StatsCard title="Builds OK" value={stats.successful_patches} icon={<CheckBadgeIcon />} color="green" />
        <StatsCard title="Builds Falharam" value={stats.failed_patches} icon={<XMarkIcon />} color="yellow" />
        <StatsCard
          title="Frota Total"
          value={stats.total_servers}
          icon={<ServerStackIcon />}
          color="gray"
          subtitle={`${stats.fleet_coverage_pct}% cobertura de patches`}
        />
      </div>

      <div className="glass-card p-6 lg:p-8">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-xl font-display font-semibold text-gray-900 dark:text-white">Atividades Recentes</h3>
        </div>
        
        {stats.recent_activities.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <span className="text-4xl mb-3">📭</span>
            <p className="text-sm font-medium text-gray-400 dark:text-slate-500">Nenhuma atividade recente registrada.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {stats.recent_activities.map((act: ActivityItem) => (
              <div
                key={act.id}
                className="group flex items-center justify-between rounded-xl border border-gray-200/50 bg-white/50 dark:border-white/5 dark:bg-slate-800/40 px-5 py-4 transition-all duration-200 hover:bg-white dark:hover:bg-slate-800 hover:shadow-sm"
              >
                <div className="flex items-center gap-4">
                  <StatusBadge status={act.status} />
                  <span className="text-sm font-medium text-gray-700 dark:text-slate-300">
                    Build <span className="font-mono text-xs text-brand-600 dark:text-brand-400 bg-brand-50 dark:bg-brand-500/10 px-1.5 py-0.5 rounded">{act.id.slice(0, 8)}</span>
                  </span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                    {act.trigger === "auto" ? "Automático" : "Manual"}
                  </span>
                </div>
                <time className="text-xs font-medium text-gray-400 dark:text-slate-500">
                  {new Date(act.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                </time>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
