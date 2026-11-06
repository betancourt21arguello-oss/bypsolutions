import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from './hooks/useAuth';
import { cn } from './lib/utils';
import {
  LayoutDashboard,
  KanbanSquare,
  Users,
  Menu,
  X,
  LogOut,
} from 'lucide-react';
import LoginScreen from './auth/LoginScreen';
import RegisterScreen from './auth/RegisterScreen';
import DashboardPanel from './components/DashboardPanel';
import KanbanBoard from './components/KanbanBoard';
import TeamManager from './components/TeamManager';

type Tab = 'dashboard' | 'kanban' | 'team';

const REGISTER_SECRET = 'byp_secret_2024';

export default function CrmApp() {
  const { user, recruiterId, campaignName, loading, signOut } = useAuth();
  const [tab, setTab] = useState<Tab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showRegister, setShowRegister] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const registerParam = params.get('register');
    setShowRegister(registerParam === REGISTER_SECRET);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-pastel-bg flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-pastel-blue border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (showRegister && !user) {
    return <RegisterScreen />;
  }

  if (!user || !recruiterId) {
    return <LoginScreen />;
  }

  const navItems: { tab: Tab; label: string; icon: typeof LayoutDashboard }[] = [
    { tab: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { tab: 'kanban',    label: 'Embudo',    icon: KanbanSquare },
    { tab: 'team',      label: 'Mi Equipo', icon: Users },
  ];

  const handleLogout = async () => {
    await signOut();
    setTab('dashboard');
  };

  return (
    <div className="min-h-screen bg-pastel-bg flex">
      <aside className={cn(
        'fixed inset-y-0 left-0 z-50 w-64 bg-white/90 backdrop-blur-xl border-r border-pastel-blue/40 transform transition-transform lg:translate-x-0 lg:static lg:block',
        sidebarOpen ? 'translate-x-0' : '-translate-x-full'
      )}>
        <div className="p-6">
          <div className="flex items-center gap-3 mb-8">
            <img src="https://bypsolutionsbpo.com/img/logo.png" alt="ByP" className="h-8 w-auto" />
            <div>
              <div className="text-pastel-text font-bold text-sm">ByP Solutions</div>
              <div className="text-pastel-muted text-[10px]">CRM Reclutadores</div>
            </div>
          </div>
          <nav className="space-y-1">
            {navItems.map(item => (
              <button
                key={item.tab}
                onClick={() => { setTab(item.tab); setSidebarOpen(false); }}
                className={cn(
                  'w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all',
                  tab === item.tab
                    ? 'bg-pastel-blue/30 text-pastel-blue border border-pastel-blue/50'
                    : 'text-pastel-muted hover:text-pastel-text hover:bg-pastel-blue/10'
                )}
              >
                <item.icon size={18} />
                {item.label}
              </button>
            ))}
          </nav>
        </div>
        <div className="absolute bottom-0 left-0 right-0 p-6 border-t border-pastel-blue/30 space-y-3">
          <div className="text-center">
            <div className="text-pastel-text text-sm font-bold truncate">{campaignName || 'Reclutador'}</div>
            <div className="text-pastel-muted text-[10px]">Campaña activa</div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-pastel-rose border border-pastel-rose/40 hover:bg-pastel-rose/10 transition-all"
          >
            <LogOut size={16} />
            Cerrar Sesión
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="lg:hidden flex items-center justify-between p-4 bg-white/80 backdrop-blur-xl border-b border-pastel-blue/30">
          <span className="text-pastel-text font-bold text-sm">ByP CRM</span>
          <button onClick={() => setSidebarOpen(!sidebarOpen)} className="text-pastel-muted">
            {sidebarOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </header>

        <main className="flex-1 p-4 lg:p-8 overflow-y-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.2 }}
            >
              {tab === 'dashboard' && <DashboardPanel />}
              {tab === 'kanban' && <KanbanBoard />}
              {tab === 'team' && <TeamManager />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {sidebarOpen && (
        <div className="fixed inset-0 bg-pastel-blue/20 z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}
    </div>
  );
}