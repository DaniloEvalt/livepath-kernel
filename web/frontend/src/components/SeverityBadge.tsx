import clsx from "clsx";

const COLORS: Record<string, string> = {
  critical: "bg-red-500/10 text-red-700 border border-red-500/20 dark:bg-red-500/20 dark:text-red-400 dark:border-red-500/30",
  high: "bg-orange-500/10 text-orange-700 border border-orange-500/20 dark:bg-orange-500/20 dark:text-orange-400 dark:border-orange-500/30",
  medium: "bg-yellow-500/10 text-yellow-700 border border-yellow-500/20 dark:bg-yellow-500/20 dark:text-yellow-400 dark:border-yellow-500/30",
  low: "bg-green-500/10 text-green-700 border border-green-500/20 dark:bg-green-500/20 dark:text-green-400 dark:border-green-500/30",
  unknown: "bg-gray-500/10 text-gray-700 border border-gray-500/20 dark:bg-slate-700/50 dark:text-gray-300 dark:border-slate-600/50",
};

export default function SeverityBadge({ severity }: { severity: string }) {
  return (
    <span
      className={clsx(
        "badge uppercase tracking-wider text-[10px]",
        COLORS[severity] ?? COLORS.unknown
      )}
    >
      {severity}
    </span>
  );
}
