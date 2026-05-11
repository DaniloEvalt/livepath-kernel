import clsx from "clsx";

interface StatsCardProps {
  title: string;
  value: number | string;
  icon: React.ReactNode;
  color?: "blue" | "red" | "green" | "yellow" | "purple" | "gray" | "brand";
  subtitle?: string;
}

const BG: Record<string, string> = {
  blue: "bg-blue-500/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400 border border-blue-500/20",
  red: "bg-red-500/10 text-red-600 dark:bg-red-500/20 dark:text-red-400 border border-red-500/20",
  green: "bg-green-500/10 text-green-600 dark:bg-green-500/20 dark:text-green-400 border border-green-500/20",
  yellow: "bg-yellow-500/10 text-yellow-600 dark:bg-yellow-500/20 dark:text-yellow-400 border border-yellow-500/20",
  purple: "bg-purple-500/10 text-purple-600 dark:bg-purple-500/20 dark:text-purple-400 border border-purple-500/20",
  brand: "bg-brand-500/10 text-brand-600 dark:bg-brand-500/20 dark:text-brand-400 border border-brand-500/20",
  gray: "bg-gray-500/10 text-gray-600 dark:bg-slate-700/50 dark:text-gray-400 border border-gray-500/20",
};

export default function StatsCard({ title, value, icon, color = "brand", subtitle }: StatsCardProps) {
  return (
    <div className="glass-card glass-card-hover p-6 flex items-start gap-5">
      <div className={clsx("rounded-2xl p-3.5 shadow-inner", BG[color])}>
        <div className="h-6 w-6">{icon}</div>
      </div>
      <div>
        <p className="text-sm font-medium text-gray-500 dark:text-slate-400">{title}</p>
        <p className="mt-1 text-3xl font-display font-bold text-gray-900 dark:text-white tracking-tight">{value}</p>
        {subtitle && <p className="mt-1 text-xs font-medium text-gray-400 dark:text-slate-500">{subtitle}</p>}
      </div>
    </div>
  );
}
