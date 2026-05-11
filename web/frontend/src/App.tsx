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
      <div className="flex min-h-screen bg-gray-50 dark:bg-gray-900 transition-colors">
        <Sidebar />
        <main className="ml-64 flex-1 p-6 lg:p-8">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/cves" element={<CVEList />} />
            <Route path="/patches" element={<PatchList />} />
            <Route path="/patches/new" element={<CumulativePatchCreate />} />
            <Route path="/patches/:id" element={<PatchDetail />} />
            <Route path="/builds" element={<BuildLog />} />
            <Route path="/fleet" element={<FleetView />} />
          </Routes>
        </main>
      </div>
    </ThemeContext.Provider>
  );
}
