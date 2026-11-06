import { useState } from "react";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import LoginScreen from "@/components/LoginScreen";
import Dashboard from "@/components/Dashboard";
import GlobalSettingsPanel from "@/components/GlobalSettingsPanel";
import PoolManager from "@/components/PoolManager";
import RecruitViewer from "@/components/RecruitViewer";
import RecruiterManager from "@/components/RecruiterManager";

type Section = "dashboard" | "global-settings" | "pool" | "recruits" | "recruiters";

const NAV_ITEMS: { id: Section; label: string; icon: string }[] = [
  { id: "dashboard", label: "Dashboard", icon: "📊" },
  { id: "global-settings", label: "Configuración", icon: "⚙️" },
  { id: "pool", label: "Pool de Leads", icon: "📋" },
  { id: "recruits", label: "Recruits", icon: "👥" },
  { id: "recruiters", label: "Reclutadores", icon: "🎯" },
];

export default function App() {
  const { isAdmin, loading, logout } = useAdminAuth();
  const [section, setSection] = useState<Section>("dashboard");

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-pastel-blue border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAdmin) {
    return <LoginScreen />;
  }

  const renderSection = () => {
    switch (section) {
      case "dashboard":
        return <Dashboard onNavigate={(s) => setSection(s as Section)} />;
      case "global-settings":
        return <GlobalSettingsPanel />;
      case "pool":
        return <PoolManager />;
      case "recruits":
        return <RecruitViewer />;
      case "recruiters":
        return <RecruiterManager />;
      default:
        return <Dashboard onNavigate={(s) => setSection(s as Section)} />;
    }
  };

  return (
    <div className="min-h-screen">
      <nav className="sticky top-0 z-40 bg-white/80 border-b border-pastel-blue/30 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex items-center justify-between h-14">
            <div className="flex items-center gap-2">
              <span className="text-xl">👑</span>
              <span className="text-sm font-bold text-pastel-text">Recruitment Admin</span>
            </div>
            <div className="flex items-center gap-1">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setSection(item.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                    section === item.id
                      ? "bg-pastel-sky/20 text-pastel-blue"
                      : "text-pastel-muted hover:text-pastel-text hover:bg-pastel-sky/10"
                  }`}
                >
                  <span className="mr-1">{item.icon}</span>
                  {item.label}
                </button>
              ))}
              <button onClick={logout} className="ml-2 btn btn-ghost text-xs">
                Cerrar Sesión
              </button>
            </div>
          </div>
        </div>
      </nav>
      <main className="max-w-7xl mx-auto px-4 py-6">
        {renderSection()}
      </main>
    </div>
  );
}
