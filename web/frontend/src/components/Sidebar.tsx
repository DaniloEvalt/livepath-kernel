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
    <aside className="fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800 transition-colors">
      <div className="flex h-16 items-center gap-3 border-b border-gray-200 dark:border-gray-700 px-6">
        <ShieldCheckIcon className="h-8 w-8 text-brand-600" />
        <div>
          <h1 className="text-lg font-bold text-gray-900 dark:text-white leading-tight">Livepatch</h1>
          <p className="text-[10px] font-medium uppercase tracking-widest text-gray-400 dark:text-gray-500">Manager</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/" || to === "/patches"}
            className={({ isActive }) =>
              clsx(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                isActive
                  ? "bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300"
                  : "text-gray-600 hover:bg-gray-50 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-100"
              )
            }
          >
            <Icon className="h-5 w-5 shrink-0" />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-gray-200 dark:border-gray-700 p-4 space-y-3">
        <button
          onClick={toggle}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-gray-200 dark:border-gray-600 px-3 py-2 text-sm font-medium text-gray-600 dark:text-gray-300 transition-colors hover:bg-gray-50 dark:hover:bg-gray-700"
        >
          {isDark ? (
            <>
              <SunIcon className="h-4 w-4" />
              Modo Claro
            </>
          ) : (
            <>
              <MoonIcon className="h-4 w-4" />
              Modo Escuro
            </>
          )}
        </button>
        <p className="text-xs text-gray-400 dark:text-gray-500 text-center">Livepatch Kernel v2.0</p>
      </div>
    </aside>
  );
}
