import { useState, useEffect } from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import {
  Home, BookOpen, Users, Building2, AlertTriangle,
  HelpCircle, Calculator, CheckSquare, Menu, X, ChevronRight
} from 'lucide-react';

const navItems = [
  { path: '/', label: 'Inicio', icon: Home },
  { path: '/manual', label: 'Manual de la App', icon: BookOpen },
  { path: '/hogares', label: 'Hogares (B2C)', icon: Users },
  { path: '/empresas', label: 'Empresas (B2B)', icon: Building2 },
  { path: '/problemas', label: 'Solución de Problemas', icon: AlertTriangle },
  { path: '/faq', label: 'Preguntas Frecuentes', icon: HelpCircle },
  { path: '/calculadora', label: 'Calculadora de Horas', icon: Calculator },
  { path: '/checklist', label: 'Lista de Verificación', icon: CheckSquare },
];

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Nav */}
      <header className="glass-strong sticky top-0 z-50 border-b border-blue-100/50 px-4 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl hover:bg-blue-50 transition-colors"
            >
              <Menu className="w-5 h-5 text-blue-600" />
            </button>
            <Link to="/" className="flex items-center gap-3">
              <img
                src="https://bypsolutionsbpo.com/img/logo.png"
                alt="BYP Solutions"
                className="h-8 w-auto"
                onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
              />
              <div className="flex items-center gap-2">
                <span className="font-bold text-lg text-gray-800">Minute</span>
                <span className="text-xs bg-blue-100 text-blue-600 px-2 py-0.5 rounded-full font-medium">Portal Educativo</span>
              </div>
            </Link>
          </div>
          <nav className="hidden lg:flex items-center gap-1">
            {navItems.slice(0, 6).map(item => (
              <Link
                key={item.path}
                to={item.path}
                className={`px-3 py-2 rounded-xl text-sm font-medium transition-all ${
                  location.pathname === item.path
                    ? 'bg-blue-100 text-blue-700'
                    : 'text-gray-600 hover:bg-blue-50 hover:text-blue-600'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      {/* Mobile Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-[100] lg:hidden">
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
          <div className="absolute left-0 top-0 bottom-0 w-80 bg-white shadow-2xl animate-slide-in-right overflow-y-auto">
            <div className="p-4 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <img
                  src="https://bypsolutionsbpo.com/img/logo.png"
                  alt="BYP"
                  className="h-7 w-auto"
                  onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                />
                <span className="font-bold text-gray-800">Minute Portal</span>
              </div>
              <button onClick={() => setSidebarOpen(false)} className="p-2 rounded-xl hover:bg-gray-100">
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>
            <nav className="p-3 space-y-1">
              {navItems.map(item => {
                const Icon = item.icon;
                const active = location.pathname === item.path;
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={() => setSidebarOpen(false)}
                    className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${
                      active
                        ? 'bg-blue-50 text-blue-700 font-semibold'
                        : 'text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    <Icon className={`w-5 h-5 ${active ? 'text-blue-600' : 'text-gray-400'}`} />
                    <span className="flex-1">{item.label}</span>
                    <ChevronRight className={`w-4 h-4 ${active ? 'text-blue-400' : 'text-gray-300'}`} />
                  </Link>
                );
              })}
            </nav>
            <div className="p-4 m-3 bg-blue-50 rounded-2xl">
              <p className="text-xs text-blue-600 font-medium mb-1">Baker Data LLC</p>
              <p className="text-xs text-blue-500">com.bakerdata.minute · v1.22.0</p>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1">
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="border-t border-blue-100/50 bg-white/60 backdrop-blur-sm py-6 px-4">
        <div className="max-w-7xl mx-auto text-center">
          <p className="text-xs text-gray-400">
            Minute · com.bakerdata.minute · Baker Data LLC · Manual Operativo Educativo
          </p>
          <p className="text-xs text-gray-300 mt-1">
            Material interno de capacitación. Las marcas pertenecen a sus respectivos titulares.
          </p>
        </div>
      </footer>

      {/* Mobile Bottom Nav */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 glass-strong border-t border-blue-100/50 z-40">
        <div className="flex items-center justify-around py-2 px-1">
          {navItems.slice(0, 5).map(item => {
            const Icon = item.icon;
            const active = location.pathname === item.path;
            return (
              <Link
                key={item.path}
                to={item.path}
                className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-xl transition-all ${
                  active ? 'text-blue-600' : 'text-gray-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium">{item.label.split(' ')[0]}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
