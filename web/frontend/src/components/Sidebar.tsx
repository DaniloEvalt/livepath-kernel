import { NavLink } from "react-router-dom";
import clsx from "clsx";
import {
  ShieldCheckIcon,
  HomeIcon,
  BugAntIcon,
  WrenchScrewdriverIcon,
  ServerStackIcon,
  QueueListIcon,
  PlusCircleIcon,
  SunIcon,
  MoonIcon,
} from "@heroicons/react/24/outline";
import { useThemeContext } from "../contexts/ThemeContext";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: HomeIcon },
  { to: "/cves", label: "CVEs", icon: BugAntIcon },
  { to: "/patches", label: "Patches", icon: WrenchScrewdriverIcon },
  { to: "/patches/new", label: "Criar Cumulativo", icon: PlusCircleIcon },
  { to: "/builds", label: "Builds", icon: QueueListIcon },
  { to: "/fleet", label: "Fleet", icon: ServerStackIcon },
];

export default function Sidebar() {
  const { isDark, toggle } = useThemeContext();

  return (
    <aside className="fixed inset-y-0 left-0 z-30 w-64 p-4 transition-all duration-300">
      <div className="flex h-full flex-col rounded-2xl border border-white/20 bg-white/70 backdrop-blur-xl shadow-lg dark:border-white/10 dark:bg-slate-800/70 overflow-hidden">
        <div className="flex h-20 items-center gap-3 px-6 bg-gradient-to-b from-white/50 to-transparent dark:from-slate-700/50">
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400">
            <ShieldCheckIcon className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-display font-bold text-gray-900 dark:text-white leading-tight">Livepatch</h1>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-brand-600/80 dark:text-brand-400/80">Manager</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1.5 px-4 py-6 overflow-y-auto">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/" || to === "/patches"}
              className={({ isActive }) =>
                clsx(
                  "group flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition-all duration-200",
                  isActive
                    ? "bg-brand-500 text-white shadow-md shadow-brand-500/20"
                    : "text-gray-600 hover:bg-white/60 hover:text-gray-900 hover:shadow-sm dark:text-gray-400 dark:hover:bg-slate-700/50 dark:hover:text-gray-100"
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon className={clsx("h-5 w-5 shrink-0 transition-transform duration-200 group-hover:scale-110", isActive ? "text-white" : "text-gray-400 group-hover:text-brand-500 dark:group-hover:text-brand-400")} />
                  {label}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 bg-gradient-to-t from-white/50 to-transparent dark:from-slate-900/50">
          <button
            onClick={toggle}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-gray-200/50 bg-white/50 dark:border-white/10 dark:bg-slate-800/50 px-4 py-2.5 text-sm font-semibold text-gray-600 dark:text-gray-300 shadow-sm transition-all duration-200 hover:bg-white dark:hover:bg-slate-700 hover:-translate-y-0.5 hover:shadow-md"
          >
            {isDark ? (
              <>
                <SunIcon className="h-4 w-4 text-amber-500" />
                Light Mode
              </>
            ) : (
              <>
                <MoonIcon className="h-4 w-4 text-indigo-500" />
                Dark Mode
              </>
            )}
          </button>
          <div className="mt-4 text-center">
            <p className="text-[10px] font-medium text-gray-400 dark:text-slate-500">Livepatch Kernel v2.0</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
