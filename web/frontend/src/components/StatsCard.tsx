import clsx from "clsx";

interface StatsCardProps {
  title: string;
  value: number | string;
  icon: React.ReactNode;
  color?: "blue" | "red" | "green" | "yellow" | "purple" | "gray";
  subtitle?: string;
}

const BG: Record<string, string> = {
  blue: "bg-blue-50 text-blue-600 dark:bg-blue-900/40 dark:text-blue-400",
  red: "bg-red-50 text-red-600 dark:bg-red-900/40 dark:text-red-400",
  green: "bg-green-50 text-green-600 dark:bg-green-900/40 dark:text-green-400",
  yellow: "bg-yellow-50 text-yellow-600 dark:bg-yellow-900/40 dark:text-yellow-400",
  purple: "bg-purple-50 text-purple-600 dark:bg-purple-900/40 dark:text-purple-400",
  gray: "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400",
};

export default function StatsCard({ title, value, icon, color = "blue", subtitle }: StatsCardProps) {
  return (
    <div className="card flex items-start gap-4">
      <div className={clsx("rounded-lg p-3", BG[color])}>
        <div className="h-6 w-6">{icon}</div>
      </div>
      <div>
        <p className="text-sm font-medium text-gray-500 dark:text-gray-400">{title}</p>
        <p className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">{value}</p>
        {subtitle && <p className="mt-0.5 text-xs text-gray-400 dark:text-gray-500">{subtitle}</p>}
      </div>
    </div>
  );
}
