import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { api, CumulativePatchDetail, BuildItem } from "../api/client";
import SeverityBadge from "../components/SeverityBadge";
import StatusBadge from "../components/StatusBadge";
import { BuildPipeline, ValidationPipeline } from "../components/StatusPipeline";
import { ArrowLeftIcon, ArrowPathIcon, ServerStackIcon } from "@heroicons/react/24/outline";

export default function PatchDetail() {
  const { id } = useParams<{ id: string }>();
  const [patch, setPatch] = useState<CumulativePatchDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [triggering, setTriggering] = useState(false);

  const fetchPatch = async () => {
    if (!id) return;
    try {
      const data = await api.getPatch(id);
      setPatch(data);
      setAutoRefresh(["queued", "building", "validating"].includes(data.build_status));
    } catch {
      setPatch(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPatch();
  }, [id]);

  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(fetchPatch, 3000);
    return () => clearInterval(interval);
  }, [autoRefresh, id]);

  const handleRetry = async (buildId: string) => {
    setRetrying(buildId);
    try {
      await api.retryBuild(buildId);
      setAutoRefresh(true);
      await fetchPatch();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Erro ao retentar");
    } finally {
      setRetrying(null);
    }
  };

  const handleTriggerBuild = async () => {
    if (!id) return;
    setTriggering(true);
    try {
      await api.triggerBuild(id);
      setAutoRefresh(true);
      await fetchPatch();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Erro ao disparar build");
    } finally {
      setTriggering(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
      </div>
    );
  }

  if (!patch) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-center">
        <span className="text-5xl mb-4">🛸</span>
        <p className="text-lg font-medium text-gray-500 dark:text-gray-400">Patch não encontrado</p>
        <Link to="/patches" className="btn-secondary mt-6">Voltar para Patches</Link>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-slide-up">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link to="/patches" className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/50 dark:bg-slate-800/50 border border-gray-200/50 dark:border-white/10 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white hover:bg-white dark:hover:bg-slate-700 transition-all shadow-sm">
            <ArrowLeftIcon className="h-5 w-5" />
          </Link>
          <div>
            <h2 className="text-3xl font-display font-bold text-gray-900 dark:text-white tracking-tight">{patch.name}</h2>
            <p className="mt-1 text-sm font-mono text-brand-600 dark:text-brand-400 bg-brand-50/50 dark:bg-brand-500/10 px-2 py-0.5 rounded-md inline-block border border-brand-500/20">{patch.id.slice(0, 12)}...</p>
          </div>
        </div>
        {["failed", "success"].includes(patch.build_status) && (
          <button className="btn-primary" onClick={handleTriggerBuild} disabled={triggering}>
            {triggering ? "Iniciando..." : "Rebuild Manual"}
          </button>
        )}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="glass-card p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-3 border-b border-gray-200/50 dark:border-white/10 pb-4">
            <div className="h-8 w-8 rounded-lg bg-indigo-500/10 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <span className="text-lg">ℹ️</span>
            </div>
            <h3 className="text-xl font-display font-semibold text-gray-900 dark:text-white">Informações</h3>
          </div>
          
          <dl className="grid grid-cols-1 gap-4">
            <div className="flex justify-between items-center rounded-lg p-3 bg-white/40 dark:bg-slate-800/40">
              <dt className="text-sm font-medium text-gray-500 dark:text-slate-400">Kernel Alvo</dt>
              <dd className="font-mono text-sm font-semibold text-gray-900 dark:text-gray-100">{patch.kernel_version}</dd>
            </div>
            <div className="flex justify-between items-center rounded-lg p-3 bg-white/40 dark:bg-slate-800/40">
              <dt className="text-sm font-medium text-gray-500 dark:text-slate-400">Nome do Módulo</dt>
              <dd className="font-mono text-sm font-semibold text-gray-900 dark:text-gray-100">{patch.module_name || "—"}</dd>
            </div>
            <div className="flex justify-between items-center rounded-lg p-3 bg-white/40 dark:bg-slate-800/40">
              <dt className="text-sm font-medium text-gray-500 dark:text-slate-400">SHA256 Checksum</dt>
              <dd className="font-mono text-xs font-semibold text-gray-900 dark:text-gray-100 truncate max-w-[200px]" title={patch.module_sha256}>{patch.module_sha256 || "—"}</dd>
            </div>
            <div className="flex justify-between items-center rounded-lg p-3 bg-white/40 dark:bg-slate-800/40">
              <dt className="text-sm font-medium text-gray-500 dark:text-slate-400">Data de Criação</dt>
              <dd className="text-sm font-medium text-gray-900 dark:text-gray-100">{new Date(patch.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</dd>
            </div>
            <div className="flex justify-between items-center rounded-lg p-3 bg-brand-50/50 dark:bg-brand-500/10 border border-brand-500/20">
              <dt className="text-sm font-medium text-brand-700 dark:text-brand-300">Servidores Elegíveis</dt>
              <dd className="flex items-center gap-2">
                <ServerStackIcon className="h-5 w-5 text-brand-600 dark:text-brand-400" />
                <span className="text-lg font-bold text-brand-700 dark:text-brand-400">{patch.eligible_server_count}</span>
              </dd>
            </div>
          </dl>
        </div>

        <div className="glass-card p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-3 border-b border-gray-200/50 dark:border-white/10 pb-4">
            <div className="h-8 w-8 rounded-lg bg-green-500/10 flex items-center justify-center text-green-600 dark:text-green-400">
              <span className="text-lg">📊</span>
            </div>
            <h3 className="text-xl font-display font-semibold text-gray-900 dark:text-white">Status Atual</h3>
          </div>
          
          <div className="space-y-8">
            <div>
              <p className="text-sm font-medium text-gray-500 dark:text-slate-400 mb-3">Pipeline de Construção</p>
              <BuildPipeline status={patch.build_status} />
            </div>
            <div className="border-t border-gray-100 dark:border-white/5 pt-6">
              <p className="text-sm font-medium text-gray-500 dark:text-slate-400 mb-3">Pipeline de Validação</p>
              <ValidationPipeline status={patch.validation_status} />
            </div>
          </div>
        </div>
      </div>

      <div className="glass-card p-6 sm:p-8">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-xl font-display font-semibold text-gray-900 dark:text-white">
            CVEs Inclusas <span className="text-sm font-medium bg-brand-100 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300 py-1 px-3 rounded-full ml-2">{patch.cves.length}</span>
          </h3>
        </div>
        
        <div className="space-y-3">
          {patch.cves.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8">
              <span className="text-3xl mb-2">🛡️</span>
              <p className="text-sm font-medium text-gray-400 dark:text-slate-500">Nenhuma CVE vinculada a este patch</p>
            </div>
          ) : (
            patch.cves.map((cve) => (
              <div key={cve.id} className="group flex items-center gap-4 rounded-xl border border-gray-200/50 dark:border-white/10 bg-white/40 dark:bg-slate-800/40 p-4 transition-all hover:bg-white dark:hover:bg-slate-700/50 hover:shadow-sm">
                <span className="font-mono text-sm font-bold text-brand-600 dark:text-brand-400 w-36 shrink-0">{cve.cve_id}</span>
                <SeverityBadge severity={cve.severity} />
                <span className="text-sm font-medium text-gray-700 dark:text-gray-300 flex-1 truncate">{cve.title || "Sem título"}</span>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="glass-card p-6 sm:p-8">
        <h3 className="text-xl font-display font-semibold text-gray-900 dark:text-white mb-6">Histórico de Builds</h3>
        {patch.builds.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10">
            <span className="text-4xl mb-3">⚙️</span>
            <p className="text-sm font-medium text-gray-400 dark:text-slate-500">Nenhum build registrado.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {patch.builds.map((build: BuildItem) => (
              <div key={build.id} className="rounded-2xl border border-gray-200/80 dark:border-white/10 bg-white/50 dark:bg-slate-800/50 p-5 transition-all">
                <div className="flex flex-wrap items-center justify-between gap-4 mb-4 border-b border-gray-100 dark:border-white/5 pb-4">
                  <div className="flex items-center gap-4">
                    <StatusBadge status={build.status} />
                    <div className="flex flex-col">
                      <span className="text-xs font-mono font-bold text-gray-700 dark:text-gray-300">{build.id.slice(0, 12)}</span>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500 mt-0.5">
                        {build.trigger === "auto" ? "Automático" : "Manual"}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {build.status === "failed" && (
                      <button
                        className="btn-secondary text-xs py-1.5 px-3"
                        onClick={() => handleRetry(build.id)}
                        disabled={retrying === build.id}
                      >
                        <ArrowPathIcon className={`h-3.5 w-3.5 mr-1.5 ${retrying === build.id ? "animate-spin" : ""}`} />
                        {retrying === build.id ? "Retentando..." : "Retry Build"}
                      </button>
                    )}
                    {autoRefresh && ["queued", "building", "validating"].includes(build.status) && (
                      <span className="flex items-center gap-2 text-xs font-semibold text-brand-600 dark:text-brand-400 bg-brand-50 dark:bg-brand-500/10 px-3 py-1.5 rounded-lg">
                        <div className="h-2 w-2 animate-pulse rounded-full bg-brand-500" />
                        Atualizando...
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex gap-8 text-xs font-medium text-gray-500 dark:text-slate-400 mb-4 bg-white/40 dark:bg-slate-900/40 p-3 rounded-lg border border-white/5">
                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] uppercase tracking-wider text-gray-400">Início</span>
                    <span className="text-gray-800 dark:text-gray-200">{build.started_at ? new Date(build.started_at).toLocaleString("pt-BR") : "—"}</span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] uppercase tracking-wider text-gray-400">Fim</span>
                    <span className="text-gray-800 dark:text-gray-200">{build.finished_at ? new Date(build.finished_at).toLocaleString("pt-BR") : "—"}</span>
                  </div>
                </div>

                {build.logs && (
                  <details className="mt-4 group">
                    <summary className="cursor-pointer text-sm font-semibold text-brand-600 dark:text-brand-400 hover:text-brand-700 dark:hover:text-brand-300 flex items-center gap-2 select-none">
                      <span className="transition-transform duration-200 group-open:rotate-90">▶</span>
                      Visualizar Logs do Build
                    </summary>
                    <div className="mt-4 p-1 rounded-xl bg-gradient-to-br from-slate-800 to-slate-900 shadow-inner">
                      <pre className="max-h-[500px] overflow-auto rounded-lg p-5 text-xs text-emerald-400 font-mono whitespace-pre-wrap leading-relaxed custom-scrollbar">
                        {build.logs}
                      </pre>
                    </div>
                  </details>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
