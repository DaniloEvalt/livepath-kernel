import clsx from "clsx";

const STATUS_COLORS: Record<string, string> = {
  queued: "bg-blue-500/10 text-blue-700 border-blue-500/20 dark:text-blue-400",
  building: "bg-indigo-500/10 text-indigo-700 border-indigo-500/20 dark:text-indigo-400",
  validating: "bg-purple-500/10 text-purple-700 border-purple-500/20 dark:text-purple-400",
  success: "bg-green-500/10 text-green-700 border-green-500/20 dark:text-green-400",
  failed: "bg-red-500/10 text-red-700 border-red-500/20 dark:text-red-400",
  new: "bg-blue-500/10 text-blue-700 border-blue-500/20 dark:text-blue-400",
  analyzing: "bg-yellow-500/10 text-yellow-700 border-yellow-500/20 dark:text-yellow-400",
  patch_available: "bg-green-500/10 text-green-700 border-green-500/20 dark:text-green-400",
  patch_applied: "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-400",
  ignored: "bg-gray-500/10 text-gray-600 border-gray-500/20 dark:text-gray-400",
  pending: "bg-slate-500/10 text-slate-700 border-slate-500/20 dark:text-slate-400",
  smoke_pass: "bg-teal-500/10 text-teal-700 border-teal-500/20 dark:text-teal-400",
  functional_pass: "bg-cyan-500/10 text-cyan-700 border-cyan-500/20 dark:text-cyan-400",
  stress_pass: "bg-sky-500/10 text-sky-700 border-sky-500/20 dark:text-sky-400",
  all_pass: "bg-green-500/10 text-green-700 border-green-500/20 dark:text-green-400",
  healthy: "bg-green-500/10 text-green-700 border-green-500/20 dark:text-green-400",
  degraded: "bg-yellow-500/10 text-yellow-700 border-yellow-500/20 dark:text-yellow-400",
  unreachable: "bg-red-500/10 text-red-700 border-red-500/20 dark:text-red-400",
  unknown: "bg-gray-500/10 text-gray-700 border-gray-500/20 dark:text-gray-400",
  in_progress: "bg-brand-500/10 text-brand-700 border-brand-500/20 dark:text-brand-400",
  canary: "bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-400",
  early_adopters: "bg-orange-500/10 text-orange-700 border-orange-500/20 dark:text-orange-400",
  production_wave1: "bg-blue-500/10 text-blue-700 border-blue-500/20 dark:text-blue-400",
  production_wave2: "bg-cyan-500/10 text-cyan-700 border-cyan-500/20 dark:text-cyan-400",
  production_final: "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-400",
};

const STATUS_LABELS: Record<string, string> = {
  patch_available: "patch disponível",
  patch_applied: "patch aplicado",
  smoke_pass: "smoke ok",
  functional_pass: "funcional ok",
  stress_pass: "stress ok",
  all_pass: "aprovado",
  in_progress: "em progresso",
  early_adopters: "early adopters",
  production_wave1: "prod onda 1",
  production_wave2: "prod onda 2",
  production_final: "prod final",
};

export default function StatusBadge({ status }: { status: string }) {
  const colorClass = STATUS_COLORS[status] ?? "bg-gray-500/10 text-gray-700 border-gray-500/20 dark:text-gray-400";
  return (
    <span className={clsx("badge border", colorClass)}>
      {STATUS_LABELS[status] ?? status.replace(/_/g, " ")}
    </span>
  );
}
