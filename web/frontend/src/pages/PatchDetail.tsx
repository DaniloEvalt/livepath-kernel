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
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
      </div>
    );
  }

  if (!patch) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500 dark:text-gray-400">Patch não encontrado</p>
        <Link to="/patches" className="btn-secondary mt-4 inline-flex">Voltar</Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/patches" className="rounded-lg p-2 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors">
            <ArrowLeftIcon className="h-5 w-5 text-gray-500 dark:text-gray-400" />
          </Link>
          <div>
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white">{patch.name}</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 font-mono">{patch.id.slice(0, 12)}...</p>
          </div>
        </div>
        {["failed", "success"].includes(patch.build_status) && (
          <button className="btn-primary" onClick={handleTriggerBuild} disabled={triggering}>
            {triggering ? "Iniciando..." : "Rebuild"}
          </button>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="card space-y-3">
          <h3 className="font-semibold text-gray-900 dark:text-white">Informações</h3>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-gray-500 dark:text-gray-400">Kernel</dt>
              <dd className="font-mono text-gray-900 dark:text-gray-100">{patch.kernel_version}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500 dark:text-gray-400">Módulo</dt>
              <dd className="font-mono text-gray-900 dark:text-gray-100">{patch.module_name || "—"}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500 dark:text-gray-400">SHA256</dt>
              <dd className="font-mono text-xs truncate max-w-[200px] text-gray-900 dark:text-gray-100">{patch.module_sha256 || "—"}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500 dark:text-gray-400">Criado em</dt>
              <dd className="text-gray-900 dark:text-gray-100">{new Date(patch.created_at).toLocaleString("pt-BR")}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-gray-500 dark:text-gray-400">Servidores elegíveis</dt>
              <dd className="flex items-center gap-1">
                <ServerStackIcon className="h-4 w-4 text-green-600 dark:text-green-400" />
                <span className="font-bold text-green-700 dark:text-green-400">{patch.eligible_server_count}</span>
              </dd>
            </div>
          </dl>
        </div>

        <div className="card space-y-4">
          <h3 className="font-semibold text-gray-900 dark:text-white">Status</h3>
          <div className="space-y-4">
            <div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">Pipeline de Build</p>
              <BuildPipeline status={patch.build_status} />
            </div>
            <div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">Pipeline de Validação</p>
              <ValidationPipeline status={patch.validation_status} />
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <h3 className="font-semibold text-gray-900 dark:text-white mb-3">
          CVEs incluídas ({patch.cves.length})
        </h3>
        <div className="space-y-2">
          {patch.cves.map((cve) => (
            <div key={cve.id} className="flex items-center gap-3 rounded-lg border border-gray-100 dark:border-gray-700 p-2.5">
              <span className="font-mono text-sm font-medium text-brand-700 dark:text-brand-400 w-36">{cve.cve_id}</span>
              <SeverityBadge severity={cve.severity} />
              <span className="text-sm text-gray-600 dark:text-gray-300 flex-1 line-clamp-1">{cve.title || "—"}</span>
            </div>
          ))}
          {patch.cves.length === 0 && (
            <p className="text-sm text-gray-400 dark:text-gray-500">Nenhuma CVE vinculada</p>
          )}
        </div>
      </div>

      <div className="card">
        <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Builds</h3>
        {patch.builds.length === 0 ? (
          <p className="text-sm text-gray-400 dark:text-gray-500">Nenhum build registrado.</p>
        ) : (
          <div className="space-y-4">
            {patch.builds.map((build: BuildItem) => (
              <div key={build.id} className="rounded-lg border border-gray-200 dark:border-gray-700 p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <StatusBadge status={build.status} />
                    <span className="text-xs font-mono text-gray-500 dark:text-gray-400">{build.id.slice(0, 12)}</span>
                    <span className="text-xs text-gray-400 dark:text-gray-500">
                      {build.trigger === "auto" ? "automático" : "manual"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {build.status === "failed" && (
                      <button
                        className="btn-secondary text-xs py-1 px-2"
                        onClick={() => handleRetry(build.id)}
                        disabled={retrying === build.id}
                      >
                        <ArrowPathIcon className="h-3.5 w-3.5 mr-1" />
                        {retrying === build.id ? "Retentando..." : "Retry"}
                      </button>
                    )}
                    {autoRefresh && ["queued", "building", "validating"].includes(build.status) && (
                      <span className="flex items-center gap-1 text-xs text-brand-600 dark:text-brand-400">
                        <div className="h-2 w-2 animate-pulse rounded-full bg-brand-500" />
                        Atualizando...
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-xs text-gray-400 dark:text-gray-500 flex gap-4 mb-3">
                  <span>Início: {build.started_at ? new Date(build.started_at).toLocaleString("pt-BR") : "—"}</span>
                  <span>Fim: {build.finished_at ? new Date(build.finished_at).toLocaleString("pt-BR") : "—"}</span>
                </div>

                {build.logs && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs font-medium text-brand-600 dark:text-brand-400 hover:text-brand-700 dark:hover:text-brand-300">
                      Ver Logs
                    </summary>
                    <pre className="mt-2 max-h-96 overflow-auto rounded-lg bg-gray-900 p-4 text-xs text-green-400 font-mono whitespace-pre-wrap">
                      {build.logs}
                    </pre>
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
