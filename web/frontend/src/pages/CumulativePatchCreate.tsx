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
    "w-full rounded-xl border border-gray-200/80 dark:border-white/10 bg-white/50 dark:bg-slate-800/50 py-3 px-4 text-sm font-medium text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-slate-500 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-all";

  return (
    <div className="space-y-8 max-w-5xl animate-slide-up">
      <div>
        <h2 className="text-3xl font-display font-bold text-gray-900 dark:text-white tracking-tight">Criar Patch Cumulativo</h2>
        <p className="mt-1 text-sm font-medium text-gray-500 dark:text-slate-400">
          Selecione CVEs para combinar em um único módulo livepatch
        </p>
      </div>

      <div className="flex items-center gap-4">
        <button
          onClick={() => setStep(1)}
          className={`flex items-center gap-3 rounded-xl px-5 py-2.5 text-sm font-bold transition-all duration-200 ${
            step === 1
              ? "bg-brand-600 text-white shadow-md shadow-brand-500/20 scale-105"
              : "bg-white/50 dark:bg-slate-800/50 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white border border-gray-200/50 dark:border-white/10"
          }`}
        >
          <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-black ${step === 1 ? 'bg-white/20' : 'bg-gray-200 dark:bg-slate-700'}`}>1</span>
          Selecionar CVEs
        </button>
        <div className={`h-0.5 w-12 transition-colors ${step === 2 ? 'bg-brand-500' : 'bg-gray-200 dark:bg-slate-700'}`} />
        <button
          onClick={() => selected.size > 0 && setStep(2)}
          className={`flex items-center gap-3 rounded-xl px-5 py-2.5 text-sm font-bold transition-all duration-200 ${
            step === 2
              ? "bg-brand-600 text-white shadow-md shadow-brand-500/20 scale-105"
              : "bg-white/50 dark:bg-slate-800/50 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white border border-gray-200/50 dark:border-white/10"
          } ${selected.size === 0 ? "opacity-50 cursor-not-allowed" : ""}`}
        >
          <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-black ${step === 2 ? 'bg-white/20' : 'bg-gray-200 dark:bg-slate-700'}`}>2</span>
          Configurar e Build
        </button>
      </div>

      {step === 1 && (
        <div className="glass-card p-4 sm:p-6 space-y-6">
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative flex-1 min-w-[200px]">
              <MagnifyingGlassIcon className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Buscar CVE ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={`${inputCls} pl-10`}
              />
            </div>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
              className="appearance-none rounded-xl border border-gray-200/80 dark:border-white/10 bg-white/50 dark:bg-slate-800/50 py-3 px-4 pr-10 text-sm font-medium text-gray-700 dark:text-gray-200 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-all"
            >
              <option value="">Todas severidades</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
            <button className="btn-secondary whitespace-nowrap" onClick={selectAll}>
              {selected.size === cves.length ? "Desmarcar todos" : "Selecionar todos"}
            </button>
            <span className="text-sm font-semibold text-brand-600 dark:text-brand-400 bg-brand-50 dark:bg-brand-500/10 px-3 py-1.5 rounded-lg border border-brand-500/20">
              {selected.size} selecionada{selected.size !== 1 ? "s" : ""}
            </span>
          </div>

          {loading ? (
            <div className="flex justify-center py-16">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
            </div>
          ) : (
            <div className="space-y-3 max-h-[500px] overflow-y-auto custom-scrollbar pr-2">
              {cves.map((cve) => (
                <label
                  key={cve.id}
                  className={`group flex items-center gap-4 rounded-xl border p-4 cursor-pointer transition-all duration-200 ${
                    selected.has(cve.id)
                      ? "border-brand-500/50 bg-brand-50/50 dark:bg-brand-500/10 shadow-sm"
                      : "border-gray-200/50 dark:border-white/5 bg-white/40 dark:bg-slate-800/30 hover:bg-white dark:hover:bg-slate-800/60 hover:shadow-sm"
                  }`}
                >
                  <div
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 transition-all duration-200 ${
                      selected.has(cve.id)
                        ? "border-brand-600 bg-brand-600 shadow-inner"
                        : "border-gray-300 dark:border-gray-600 group-hover:border-brand-400"
                    }`}
                  >
                    {selected.has(cve.id) && <CheckIcon className="h-4 w-4 text-white" />}
                  </div>
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={selected.has(cve.id)}
                    onChange={() => toggleCVE(cve.id)}
                  />
                  <div className="flex-1 flex flex-wrap sm:flex-nowrap items-center gap-4">
                    <span className="font-mono text-sm font-bold text-brand-600 dark:text-brand-400 w-36 shrink-0">{cve.cve_id}</span>
                    <div className="shrink-0">
                      <SeverityBadge severity={cve.severity} />
                    </div>
                    <div className="shrink-0 hidden md:block">
                      <StatusBadge status={cve.status} />
                    </div>
                    <span className="text-sm font-medium text-gray-700 dark:text-gray-300 line-clamp-1 flex-1 min-w-[200px]">{cve.title || "Sem título"}</span>
                  </div>
                </label>
              ))}
              {cves.length === 0 && (
                <div className="text-center py-12">
                  <span className="text-4xl mb-4 block">🔍</span>
                  <p className="text-sm font-medium text-gray-400 dark:text-slate-500">Nenhuma CVE encontrada para os filtros selecionados.</p>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end pt-4 border-t border-gray-100 dark:border-white/5">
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
          <div className="glass-card p-6 sm:p-8 space-y-6">
            <div className="flex items-center gap-3 border-b border-gray-200/50 dark:border-white/10 pb-4">
              <div className="h-8 w-8 rounded-lg bg-brand-500/10 flex items-center justify-center text-brand-600 dark:text-brand-400">
                <span className="text-lg">⚙️</span>
              </div>
              <h3 className="text-xl font-display font-semibold text-gray-900 dark:text-white">Configuração do Patch</h3>
            </div>

            <div className="grid gap-6 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">Nome do Patch</label>
                <input
                  type="text"
                  value={patchName}
                  onChange={(e) => setPatchName(e.target.value)}
                  placeholder={autoName}
                  className={inputCls}
                />
                <p className="mt-2 text-xs font-medium text-gray-400 dark:text-slate-500">
                  Deixe vazio para gerar: <span className="text-gray-500 dark:text-gray-400">{autoName}</span>
                </p>
              </div>

              <div>
                <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">Versão do Kernel Alvo</label>
                <input
                  type="text"
                  value={kernelVersion}
                  onChange={(e) => setKernelVersion(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          <div className="glass-card p-6 sm:p-8">
            <div className="flex items-center justify-between mb-6 border-b border-gray-200/50 dark:border-white/10 pb-4">
              <h3 className="text-xl font-display font-semibold text-gray-900 dark:text-white">
                CVEs selecionadas <span className="text-sm font-medium bg-brand-100 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300 py-1 px-3 rounded-full ml-2">{selectedCVEs.length}</span>
              </h3>
            </div>
            
            <div className="space-y-3 max-h-64 overflow-y-auto custom-scrollbar pr-2">
              {selectedCVEs.map((cve) => (
                <div key={cve.id} className="group flex items-center justify-between gap-4 rounded-xl border border-gray-200/50 dark:border-white/5 bg-white/30 dark:bg-slate-800/30 p-3 transition-all hover:bg-white dark:hover:bg-slate-800/60">
                  <div className="flex items-center gap-4 flex-1 overflow-hidden">
                    <span className="font-mono text-sm font-bold text-brand-600 dark:text-brand-400 w-36 shrink-0">{cve.cve_id}</span>
                    <div className="shrink-0 hidden sm:block">
                      <SeverityBadge severity={cve.severity} />
                    </div>
                    <span className="text-sm font-medium text-gray-600 dark:text-gray-300 line-clamp-1">{cve.title || "—"}</span>
                  </div>
                  <button
                    className="text-xs font-bold text-red-500 bg-red-50 dark:bg-red-500/10 hover:bg-red-100 dark:hover:bg-red-500/20 px-3 py-1.5 rounded-lg transition-colors"
                    onClick={() => toggleCVE(cve.id)}
                  >
                    Remover
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4">
            <button className="btn-secondary w-full sm:w-auto" onClick={() => setStep(1)}>
              Voltar para Seleção
            </button>
            <button
              className="btn-primary w-full sm:w-auto"
              onClick={handleCreate}
              disabled={creating || selected.size === 0}
            >
              {creating ? (
                <>
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-white mr-2" />
                  Iniciando Pipeline...
                </>
              ) : (
                `Confirmar e Iniciar Build (${selected.size} CVEs)`
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
