import { Routes, Route } from "react-router-dom";
import Sidebar from "./components/Sidebar";
import Dashboard from "./pages/Dashboard";
import CVEList from "./pages/CVEList";
import PatchList from "./pages/PatchList";
import PatchDetail from "./pages/PatchDetail";
import CumulativePatchCreate from "./pages/CumulativePatchCreate";
import FleetView from "./pages/FleetView";
import BuildLog from "./pages/BuildLog";
import { useTheme } from "./hooks/useTheme";
import { ThemeContext } from "./contexts/ThemeContext";

export default function App() {
  const themeState = useTheme();

  return (
    <ThemeContext.Provider value={themeState}>
      <div className="flex min-h-screen w-full relative overflow-hidden bg-slate-50 dark:bg-slate-900 transition-colors duration-300">
        {/* Background Gradients */}
        <div className="absolute top-0 -left-4 w-96 h-96 bg-brand-400 rounded-full mix-blend-multiply filter blur-[128px] opacity-20 dark:opacity-10 animate-pulse-slow"></div>
        <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-400 rounded-full mix-blend-multiply filter blur-[128px] opacity-20 dark:opacity-10 animate-pulse-slow" style={{ animationDelay: '2s' }}></div>
        <div className="absolute -bottom-32 left-1/3 w-96 h-96 bg-blue-400 rounded-full mix-blend-multiply filter blur-[128px] opacity-20 dark:opacity-10 animate-pulse-slow" style={{ animationDelay: '4s' }}></div>

        <Sidebar />
        <main className="ml-64 flex-1 p-8 lg:p-10 z-10 animate-fade-in relative h-screen overflow-y-auto">
          <div className="max-w-7xl mx-auto">
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/cves" element={<CVEList />} />
              <Route path="/patches" element={<PatchList />} />
              <Route path="/patches/new" element={<CumulativePatchCreate />} />
              <Route path="/patches/:id" element={<PatchDetail />} />
              <Route path="/builds" element={<BuildLog />} />
              <Route path="/fleet" element={<FleetView />} />
            </Routes>
          </div>
        </main>
      </div>
    </ThemeContext.Provider>
  );
}
