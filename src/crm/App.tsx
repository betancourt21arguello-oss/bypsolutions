import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import AuthPortal from './components/AuthPortal';
import DashboardPanel from './components/DashboardPanel';
import KanbanBoard from './components/KanbanBoard';
import TeamManager from './components/TeamManager';
import { useAuth } from './hooks/useAuth';
import {
  LayoutDashboard,
  KanbanSquare,
  Users,
  LogOut,
  Menu,
  X,
} from 'lucide-react';

type Tab = 'dashboard' | 'kanban' | 'team';

export default function CrmApp() {
  const { user, profile, loading: authLoading, signOut } = useAuth();
  const [tab, setTab] = useState<Tab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) return <AuthPortal />;

  const navItems: { tab: Tab; label: string; icon: typeof LayoutDashboard }[] = [
    { tab: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { tab: 'kanban',    label: 'Embudo',    icon: KanbanSquare },
    { tab: 'team',      label: 'Mi Equipo', icon: Users },
  ];

  return (
    <div className="min-h-screen bg-slate-900 flex">
      <aside className={cn(
        'fixed inset-y-0 left-0 z-50 w-64 bg-slate-800/95 backdrop-blur-xl border-r border-slate-700/50 transform transition-transform lg:translate-x-0 lg:static lg:block',
        sidebarOpen ? 'translate-x-0' : '-translate-x-full'
      )}>
        <div className="p-6">
          <div className="flex items-center gap-3 mb-8">
            <img src="https://bypsolutionsbpo.com/img/logo.png" alt="ByP" className="h-8 w-auto" />
            <div>
              <div className="text-white font-bold text-sm">ByP Solutions</div>
              <div className="text-slate-500 text-[10px]">CRM Reclutadores</div>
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
                    ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                    : 'text-slate-400 hover:text-slate-300 hover:bg-slate-700/30'
                )}
              >
                <item.icon size={18} />
                {item.label}
              </button>
            ))}
          </nav>
        </div>
        <div className="absolute bottom-0 left-0 right-0 p-6 border-t border-slate-700/50">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white text-xs font-bold">
              {profile?.full_name?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() ?? '??'}
            </div>
            <div className="min-w-0">
              <div className="text-white text-sm font-bold truncate">{profile?.full_name}</div>
              <div className="text-slate-500 text-[10px] truncate">{user.email}</div>
            </div>
          </div>
          <button
            onClick={signOut}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-rose-300 hover:bg-rose-500/10 text-sm font-bold transition-all"
          >
            <LogOut size={16} />
            Cerrar Sesión
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="lg:hidden flex items-center justify-between p-4 bg-slate-800/80 border-b border-slate-700/50">
          <span className="text-white font-bold text-sm">ByP CRM</span>
          <button onClick={() => setSidebarOpen(!sidebarOpen)} className="text-slate-400">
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
        <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}
    </div>
  );
}

function cn(...classes: (string | boolean | undefined)[]) {
  return classes.filter(Boolean).join(' ');
}
