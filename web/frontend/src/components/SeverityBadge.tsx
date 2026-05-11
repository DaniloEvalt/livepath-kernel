import clsx from "clsx";

const COLORS: Record<string, string> = {
  critical: "bg-red-100 text-red-800 ring-red-600/20 dark:bg-red-900/40 dark:text-red-300 dark:ring-red-500/30",
  high: "bg-orange-100 text-orange-800 ring-orange-600/20 dark:bg-orange-900/40 dark:text-orange-300 dark:ring-orange-500/30",
  medium: "bg-yellow-100 text-yellow-800 ring-yellow-600/20 dark:bg-yellow-900/40 dark:text-yellow-300 dark:ring-yellow-500/30",
  low: "bg-green-100 text-green-800 ring-green-600/20 dark:bg-green-900/40 dark:text-green-300 dark:ring-green-500/30",
  unknown: "bg-gray-100 text-gray-800 ring-gray-600/20 dark:bg-gray-700 dark:text-gray-300 dark:ring-gray-500/30",
};

export default function SeverityBadge({ severity }: { severity: string }) {
  return (
    <span
      className={clsx(
        "badge ring-1 ring-inset uppercase tracking-wide",
        COLORS[severity] ?? COLORS.unknown
      )}
    >
      {severity}
    </span>
  );
}
