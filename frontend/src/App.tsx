import { MotionConfig } from "framer-motion";
import { useEffect, useState } from "react";
import { Navigate, Route, BrowserRouter as Router, Routes } from "react-router-dom";
import { api } from "./api";
import { CommandPalette } from "./components/CommandPalette";
import { Sidebar } from "./components/Sidebar";
import { ToastProvider } from "./components/Toast";
import { OverviewPage } from "./pages/OverviewPage";
import { ScanDetailPage } from "./pages/ScanDetailPage";
import { ScansPage } from "./pages/ScansPage";
import { TargetsPage } from "./pages/TargetsPage";
import type { Stats } from "./types";

export function App() {
  const [triageEnabled, setTriageEnabled] = useState<boolean | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [cmdOpen, setCmdOpen] = useState(false);

  useEffect(() => {
    api
      .health()
      .then((h) => setTriageEnabled(h.triageEnabled))
      .catch(() => setTriageEnabled(false));

    const loadStats = () => api.stats().then(setStats).catch(() => setStats(null));
    loadStats();
    const t = setInterval(loadStats, 5000);
    return () => clearInterval(t);
  }, []);

  // Global command palette shortcut (Ctrl/Cmd+K).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    // reducedMotion="user" makes every animation respect prefers-reduced-motion.
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <Router>
          <div className="flex h-full">
            <Sidebar
              triageEnabled={triageEnabled}
              stats={stats}
              onOpenCommand={() => setCmdOpen(true)}
            />
            <main className="flex-1 overflow-auto">
              <Routes>
                <Route path="/" element={<OverviewPage />} />
                <Route path="/targets" element={<TargetsPage />} />
                <Route path="/scans" element={<ScansPage />} />
                <Route path="/scans/:id" element={<ScanDetailPage triageEnabled={triageEnabled} />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </main>
          </div>
          <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
        </Router>
      </ToastProvider>
    </MotionConfig>
  );
}
