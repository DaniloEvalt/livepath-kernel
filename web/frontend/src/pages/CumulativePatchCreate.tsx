import { useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { api, CVEListItem } from "../api/client";
import SeverityBadge from "../components/SeverityBadge";
import StatusBadge from "../components/StatusBadge";
import { MagnifyingGlassIcon, CheckIcon } from "@heroicons/react/24/outline";

export default function CumulativePatchCreate() {
  const navigate = useNavigate();
  const [cves, setCves] = useState<CVEListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [severity, setSeverity] = useState("");
  const [patchName, setPatchName] = useState("");
  const [kernelVersion, setKernelVersion] = useState("6.8.0-101-generic");
  const [creating, setCreating] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);

  useEffect(() => {
    const params: Record<string, string> = {};
    if (search) params.search = search;
    if (severity) params.severity = severity;
    api.listCVEs(params).then(setCves).finally(() => setLoading(false));
  }, [search, severity]);

  const toggleCVE = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    if (selected.size === cves.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(cves.map((c) => c.id)));
    }
  };

  const selectedCVEs = useMemo(
    () => cves.filter((c) => selected.has(c.id)),
    [cves, selected]
  );

  const autoName = useMemo(() => {
    const date = new Date().toISOString().slice(0, 10);
    return `cumulative-${kernelVersion}-${date}`;
  }, [kernelVersion]);

  const handleCreate = async () => {
    if (selected.size === 0) return;
    setCreating(true);
    try {
      const data = {
        name: patchName || autoName,
        kernel_version: kernelVersion,
        cve_ids: Array.from(selected),
      };
      const patch = await api.createCumulativePatch(data);
      await api.triggerBuild(patch.id);
      navigate(`/patches/${patch.id}`);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Erro ao criar patch");
    } finally {
      setCreating(false);
    }
  };

  const inputCls =
    "w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 py-2 px-3 text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500";

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Criar Patch Cumulativo</h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Selecione CVEs para combinar em um único módulo livepatch
        </p>
      </div>

      <div className="flex items-center gap-4">
        <button
          onClick={() => setStep(1)}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            step === 1
              ? "bg-brand-600 text-white"
              : "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
          }`}
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20 text-xs font-bold">1</span>
          Selecionar CVEs
        </button>
        <div className="h-0.5 w-8 bg-gray-300 dark:bg-gray-600" />
        <button
          onClick={() => selected.size > 0 && setStep(2)}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            step === 2
              ? "bg-brand-600 text-white"
              : "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
          } ${selected.size === 0 ? "opacity-50 cursor-not-allowed" : ""}`}
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20 text-xs font-bold">2</span>
          Configurar e Build
        </button>
      </div>

      {step === 1 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <MagnifyingGlassIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Buscar CVE ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={`${inputCls} pl-9`}
              />
            </div>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
              className="rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 py-2 px-3 text-sm text-gray-700 dark:text-gray-200 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            >
              <option value="">Todas severidades</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
            <button className="btn-secondary text-xs" onClick={selectAll}>
              {selected.size === cves.length ? "Desmarcar todos" : "Selecionar todos"}
            </button>
            <span className="text-sm text-gray-500 dark:text-gray-400">
              {selected.size} selecionada{selected.size !== 1 ? "s" : ""}
            </span>
          </div>

          {loading ? (
            <div className="flex justify-center py-12">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
            </div>
          ) : (
            <div className="space-y-2 max-h-[500px] overflow-y-auto">
              {cves.map((cve) => (
                <label
                  key={cve.id}
                  className={`flex items-center gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${
                    selected.has(cve.id)
                      ? "border-brand-500 bg-brand-50 dark:bg-brand-900/30 dark:border-brand-600"
                      : "border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800"
                  }`}
                >
                  <div
                    className={`flex h-5 w-5 items-center justify-center rounded border-2 transition-colors ${
                      selected.has(cve.id)
                        ? "border-brand-600 bg-brand-600"
                        : "border-gray-300 dark:border-gray-600"
                    }`}
                  >
                    {selected.has(cve.id) && <CheckIcon className="h-3.5 w-3.5 text-white" />}
                  </div>
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={selected.has(cve.id)}
                    onChange={() => toggleCVE(cve.id)}
                  />
                  <div className="flex-1 flex items-center gap-3">
                    <span className="font-mono text-sm font-medium text-brand-700 dark:text-brand-400 w-36">{cve.cve_id}</span>
                    <SeverityBadge severity={cve.severity} />
                    <StatusBadge status={cve.status} />
                    <span className="text-sm text-gray-600 dark:text-gray-300 line-clamp-1 flex-1">{cve.title || "—"}</span>
                  </div>
                </label>
              ))}
              {cves.length === 0 && (
                <p className="text-center text-sm text-gray-400 dark:text-gray-500 py-8">Nenhuma CVE encontrada</p>
              )}
            </div>
          )}

          <div className="flex justify-end">
            <button
              className="btn-primary"
              disabled={selected.size === 0}
              onClick={() => setStep(2)}
            >
              Próximo: Configurar ({selected.size} CVEs)
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-6">
          <div className="card space-y-4">
            <h3 className="font-semibold text-gray-900 dark:text-white">Configuração do Patch</h3>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Nome do Patch</label>
              <input
                type="text"
                value={patchName}
                onChange={(e) => setPatchName(e.target.value)}
                placeholder={autoName}
                className={`mt-1 ${inputCls}`}
              />
              <p className="mt-1 text-xs text-gray-400 dark:text-gray-500">
                Deixe vazio para gerar: {autoName}
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Versão do Kernel</label>
              <input
                type="text"
                value={kernelVersion}
                onChange={(e) => setKernelVersion(e.target.value)}
                className={`mt-1 ${inputCls}`}
              />
            </div>
          </div>

          <div className="card">
            <h3 className="font-semibold text-gray-900 dark:text-white mb-3">
              CVEs incluídas ({selectedCVEs.length})
            </h3>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {selectedCVEs.map((cve) => (
                <div key={cve.id} className="flex items-center gap-3 text-sm">
                  <span className="font-mono text-brand-700 dark:text-brand-400">{cve.cve_id}</span>
                  <SeverityBadge severity={cve.severity} />
                  <span className="text-gray-600 dark:text-gray-300 line-clamp-1 flex-1">{cve.title || "—"}</span>
                  <button
                    className="text-xs text-red-500 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
                    onClick={() => toggleCVE(cve.id)}
                  >
                    remover
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-between">
            <button className="btn-secondary" onClick={() => setStep(1)}>
              Voltar
            </button>
            <button
              className="btn-primary"
              onClick={handleCreate}
              disabled={creating || selected.size === 0}
            >
              {creating ? "Criando e iniciando build..." : `Criar Patch e Iniciar Build (${selected.size} CVEs)`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
