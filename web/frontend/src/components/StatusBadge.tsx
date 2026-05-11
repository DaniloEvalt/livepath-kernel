import clsx from "clsx";

const STATUS_COLORS: Record<string, string> = {
  queued: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  building: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300",
  validating: "bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300",
  success: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  failed: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
  new: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  analyzing: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300",
  patch_available: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  patch_applied: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
  ignored: "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400",
  pending: "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300",
  smoke_pass: "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300",
  functional_pass: "bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300",
  stress_pass: "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300",
  all_pass: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  healthy: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  degraded: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300",
  unreachable: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
  unknown: "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300",
  in_progress: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300",
  canary: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  early_adopters: "bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300",
  production_wave1: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  production_wave2: "bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300",
  production_final: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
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
  return (
    <span className={clsx("badge", STATUS_COLORS[status] ?? "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300")}>
      {STATUS_LABELS[status] ?? status.replace(/_/g, " ")}
    </span>
  );
}
