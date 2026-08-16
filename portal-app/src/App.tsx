import { useState, useEffect } from 'react';
import { useSupabaseAuth, supabase } from './hooks/useSupabaseAuth';
import { materials, type MaterialCategory, type MaterialItem } from './data/materials';
import {
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  Mail,
  Users,
  TrendingUp,
  Clock,
  Target,
  Award,
} from 'lucide-react';

const BUILD_VERSION = '2026-08-16-59852dc0';

console.log(`[Portal App] Build: ${BUILD_VERSION}`);

type Section = 'dashboard' | 'pool' | 'active' | 'leaderboard';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Panel', icon: '📊' },
  { id: 'pool', label: 'Pool', icon: '📋' },
  { id: 'active', label: 'Activos', icon: '✅' },
  { id: 'leaderboard', label: 'Ranking', icon: '🏆' },
] as const;

interface Ailead {
  id: string;
  name: string;
  phone_number: string;
  email: string;
  device: string;
  cid: string | null;
  claimed_by: string | null;
  claimed_at: string | null;
  created_at: string;
}

type LeadStatus = 'pending' | 'contacted' | 'registering' | 'completed' | 'no_response';

const STATUS_CYCLE: LeadStatus[] = ['pending', 'contacted', 'registering', 'completed', 'no_response'];

const STATUS_CONFIG: Record<LeadStatus, { label: string; className: string }> = {
  pending: { label: 'Pendiente', className: 'bg-slate-100 text-slate-700' },
  contacted: { label: 'Contactado', className: 'bg-amber-100 text-amber-700' },
  registering: { label: 'Registrando', className: 'bg-blue-100 text-blue-700' },
  completed: { label: 'Completado', className: 'bg-emerald-100 text-emerald-700' },
  no_response: { label: 'No responde', className: 'bg-red-100 text-red-700' },
};

function getInitials(id: string): string {
  return `Recrutador ${id.slice(0, 4)}`;
}

export default function App() {
  const { isAuthenticated, user, loading, login, logout } = useSupabaseAuth();
  const [section, setSection] = useState<Section>('dashboard');
  const [loginError, setLoginError] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const handleLogin = async (email: string, password: string) => {
    setLoginError('');
    try {
      await login(email, password);
      setSection('dashboard');
    } catch (err: any) {
      setLoginError(err.message || 'Error de inicio de sesión');
      throw err;
    }
  };

  const handleResetPassword = async (email: string) => {
    setLoginError('');
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/login`,
      });
      if (error) throw error;
      setResetSent(true);
    } catch (err: any) {
      setLoginError(err.message || 'Error al enviar correo de recuperación');
      throw err;
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="w-10 h-10 border-4 border-rose-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {!isAuthenticated ? (
        <LoginSection
          onLogin={handleLogin}
          error={loginError}
          onResetPassword={handleResetPassword}
          resetSent={resetSent}
          setResetSent={setResetSent}
        />
      ) : (
        <>
          <header
            className={`hidden md:flex fixed inset-y-0 left-0 z-40 flex-col bg-white border-r border-slate-200 transition-all duration-200 overflow-x-hidden ${
              sidebarCollapsed ? 'w-20' : 'w-64'
            }`}
          >
            <div className="flex items-center justify-between px-4 h-14 border-b border-slate-100">
              {!sidebarCollapsed && (
                <div className="flex items-center gap-2">
                  <span className="text-xl">👑</span>
                  <span className="font-bold text-base text-slate-900">Recruiters Portal</span>
                </div>
              )}
              <button
                onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                className="p-2 rounded-lg hover:bg-slate-50 text-slate-600 transition-colors"
                aria-label={sidebarCollapsed ? 'Expandir menú' : 'Colapsar menú'}
              >
                {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setSection(item.id)}
                  className={`w-full flex items-center ${sidebarCollapsed ? 'justify-center' : 'gap-3 px-4'} py-3 rounded-xl text-sm font-medium transition-colors ${
                    section === item.id
                      ? 'bg-rose-50 text-rose-700'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <span className="text-lg">{item.icon}</span>
                  {!sidebarCollapsed && <span>{item.label}</span>}
                </button>
              ))}
            </nav>
            <div className="p-4 border-t border-slate-100 space-y-3">
              <SidebarLeaderboard />
              <button
                onClick={logout}
                className={`w-full flex items-center ${sidebarCollapsed ? 'justify-center' : 'gap-2 px-4'} py-2.5 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors`}
              >
                {sidebarCollapsed ? <span className="text-lg">🚪</span> : <span>Cerrar sesión</span>}
              </button>
            </div>
          </header>

          <main
            className={`transition-all duration-200 ${
              sidebarCollapsed ? 'md:pl-20' : 'md:pl-64'
            } pb-24 md:pb-8`}
          >
            <div className="max-w-7xl mx-auto px-4 py-6">
              {section === 'dashboard' && <DashboardSection user={user} />}
              {section === 'pool' && <PoolSection />}
              {section === 'active' && <ActiveLeadsSection />}
              {section === 'leaderboard' && <LeaderboardSection />}
            </div>
          </main>

          <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-slate-200 flex justify-around items-center h-16 px-2">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                onClick={() => setSection(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors min-w-[64px] ${
                  section === item.id
                    ? 'text-rose-700'
                    : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <span className="text-lg leading-none">{item.icon}</span>
                <span className="text-[11px]">{item.label}</span>
              </button>
            ))}
            <button
              onClick={logout}
              className="flex flex-col items-center justify-center gap-0.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-rose-700 transition-colors min-w-[64px]"
            >
              <span className="text-lg leading-none">🚪</span>
              <span className="text-[11px]">Salir</span>
            </button>
          </nav>
        </>
      )}
    </div>
  );
}

function LoginSection({ onLogin, error, onResetPassword, resetSent, setResetSent }: {
  onLogin: (email: string, password: string) => void;
  error: string;
  onResetPassword: (email: string) => void;
  resetSent: boolean;
  setResetSent: (value: boolean) => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await onLogin(email, password);
    } catch {
      setIsSubmitting(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await onResetPassword(email);
    } catch {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col md:grid md:grid-cols-2">
      <div className="flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md animate-fade-in">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-rose-50 border border-rose-100 mb-4">
              <span className="text-2xl">👑</span>
            </div>
            <h1 className="text-3xl font-bold text-slate-900 mb-2 tracking-tight">Bienvenido</h1>
            <p className="text-slate-500">Inicia sesión en el Portal de Reclutadores</p>
          </div>

          <div className="bg-white border border-slate-100 rounded-2xl p-6 sm:p-8 shadow-2xl shadow-rose-900/10">
            {error && (
              <div className="bg-rose-50 border border-rose-100 rounded-xl p-4 mb-6 flex items-start gap-3">
                <svg className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p className="text-sm text-rose-700">{error}</p>
              </div>
            )}

            {resetSent && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 mb-6 flex items-start gap-3">
                <svg className="w-5 h-5 text-slate-600 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                <p className="text-sm text-slate-700">Revisa tu correo para restablecer tu contraseña</p>
              </div>
            )}

            {!isResetting ? (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label className="block text-sm font-medium mb-2 text-slate-900">Correo electrónico</label>
                  <div className="relative">
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-4 py-3 pl-11 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition-all"
                      placeholder="tu@email.com"
                      required
                    />
                    <svg className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2 text-slate-900">Contraseña</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-4 py-3 pr-11 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition-all"
                      placeholder="••••••••"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                      aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    >
                      {showPassword ? (
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.292 4.292M3 3l18 18" />
                        </svg>
                      ) : (
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.543 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input type="checkbox" className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 focus:ring-offset-0" />
                    <span className="text-slate-500">Recordarme</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsResetting(true)}
                    className="text-rose-700 hover:text-rose-800 font-medium"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-70 disabled:cursor-not-allowed text-white font-semibold rounded-xl transition-all duration-200 active:scale-[0.98] flex items-center justify-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Iniciando...
                    </>
                  ) : (
                    'Iniciar sesión'
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleForgotPassword} className="space-y-5">
                <div>
                  <label className="block text-sm font-medium mb-2 text-slate-900">Correo electrónico</label>
                  <div className="relative">
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-4 py-3 pl-11 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 transition-all"
                      placeholder="tu@email.com"
                      required
                    />
                    <svg className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                  </div>
                  <p className="text-xs text-slate-500 mt-2">Te enviaremos un enlace para restablecer tu contraseña.</p>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-70 disabled:cursor-not-allowed text-white font-semibold rounded-xl transition-all duration-200 active:scale-[0.98] flex items-center justify-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Enviando...
                    </>
                  ) : (
                    'Enviar enlace de recuperación'
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => { setIsResetting(false); setResetSent(false); }}
                  className="w-full text-sm text-slate-500 hover:text-slate-900 font-medium py-2 transition-colors"
                >
                  Volver al inicio de sesión
                </button>
              </form>
            )}
          </div>

          <p className="text-center text-xs text-slate-400 mt-8">
            © 2024 ByP Solutions. Todos los derechos reservados.
          </p>
        </div>
      </div>

      <div className="hidden md:flex items-center justify-center login-brand-panel p-8">
        <div className="max-w-md text-center">
          <div className="w-20 h-20 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center mx-auto mb-6">
            <span className="text-4xl">👑</span>
          </div>
          <h2 className="text-3xl font-bold text-white mb-4">ByP Solutions</h2>
          <p className="text-rose-100 text-lg leading-relaxed">
            Gestiona tus leads, comparte enlaces de afiliado y haz crecer tu red de reclutamiento.
          </p>
        </div>
      </div>
    </div>
  );
}

interface DashboardProps {
  user: { id: string; email: string; user_metadata?: any };
}

function KPICard({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div className="bg-white border border-slate-100 rounded-xl p-4 shadow-sm">
      <div className="flex items-center gap-2 mb-2">
        {icon}
        <span className="text-xs font-medium text-slate-500">{label}</span>
      </div>
      <p className="text-2xl font-bold text-slate-900">{value}</p>
    </div>
  );
}

function DashboardSection({ user }: DashboardProps) {
  const [recruiterName, setRecruiterName] = useState('');
  const [supUrl, setSupUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [kpis, setKpis] = useState({ active: 0, dailyClaimed: 0, converted: 0, pending: 0 });
  const [kpiLoading, setKpiLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const { data, error } = await supabase
          .from('recruiters')
          .select('full_name, Sup_URL')
          .eq('id', user.id)
          .single();

        if (error) throw error;

        if (data) {
          setRecruiterName(data.full_name);
          setSupUrl(data.Sup_URL || '');
        } else {
          setError('No encontrado en la tabla de reclutadores');
        }

        const { data: claimedLeads, error: claimedError } = await supabase
          .from('aileads')
          .select('cid')
          .eq('claimed_by', user.id);

        if (claimedError) {
          console.warn('Failed to fetch claimed leads:', claimedError);
        }

        const { data: recruitsData, error: recruitsError } = await supabase
          .from('recruits')
          .select('cid');

        if (recruitsError) {
          console.warn('Failed to fetch recruits:', recruitsError);
        }

        const usedCids = new Set((recruitsData || []).map((r: any) => r.cid).filter(Boolean));
        const activeCount = (claimedLeads || []).filter((l: any) => !l.cid || !usedCids.has(l.cid)).length;

        const startOfDay = new Date();
        startOfDay.setHours(0, 0, 0, 0);
        const { count: dailyCount, error: dailyError } = await supabase
          .from('aileads')
          .select('*', { count: 'exact', head: true })
          .eq('claimed_by', user.id)
          .gte('claimed_at', startOfDay.toISOString());

        if (dailyError) {
          console.warn('Failed to fetch daily claimed count:', dailyError);
        }

        const claimedWithCid = (claimedLeads || []).filter((l: any) => l.cid);
        const convertedCount = claimedWithCid.filter((l: any) => usedCids.has(l.cid)).length;

        setKpis({
          active: activeCount,
          dailyClaimed: dailyCount || 0,
          converted: convertedCount,
          pending: activeCount,
        });
      } catch (err: any) {
        setError(err.message || 'Error al cargar datos');
      } finally {
        setLoading(false);
        setKpiLoading(false);
      }
    };

    fetchData();
  }, [user.id]);

  const copyToClipboard = () => {
    if (!supUrl) return;
    navigator.clipboard.writeText(supUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  if (loading || kpiLoading) {
    return (
      <div className="max-w-5xl mx-auto space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white border border-slate-100 rounded-xl p-4 animate-pulse">
              <div className="space-y-3">
                <div className="h-4 bg-slate-200 rounded w-1/2" />
                <div className="h-8 bg-slate-200 rounded w-1/3" />
              </div>
            </div>
          ))}
        </div>
        <div className="bg-white border border-slate-100 rounded-xl p-6 sm:p-8 animate-pulse">
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-full bg-slate-200" />
              <div className="space-y-2 flex-1">
                <div className="h-4 bg-slate-200 rounded w-1/3" />
                <div className="h-3 bg-slate-200 rounded w-1/2" />
              </div>
            </div>
            <div className="space-y-2">
              <div className="h-3 bg-slate-200 rounded w-full" />
              <div className="h-3 bg-slate-200 rounded w-2/3" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-fade-in">
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <KPICard icon={<Target className="w-4 h-4 text-rose-600" />} label="Leads activos" value={kpis.active} />
        <KPICard icon={<Clock className="w-4 h-4 text-rose-600" />} label="Reclamados hoy" value={kpis.dailyClaimed} />
        <KPICard icon={<TrendingUp className="w-4 h-4 text-rose-600" />} label="Convertidos" value={kpis.converted} />
        <KPICard icon={<Users className="w-4 h-4 text-rose-600" />} label="Pendientes" value={kpis.pending} />
      </div>

      <div className="bg-white border border-slate-100 rounded-xl p-6 sm:p-8 shadow-sm transition-all hover:shadow-md">
        <div className="flex items-center gap-4 mb-6">
          <div className="w-14 h-14 rounded-full bg-rose-50 border border-rose-100 flex items-center justify-center flex-shrink-0">
            <span className="text-rose-600 font-bold text-xl">
              {recruiterName ? recruiterName.charAt(0).toUpperCase() : 'R'}
            </span>
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold text-lg text-slate-900 truncate">
              {recruiterName ? `Hola, ${recruiterName}` : 'Cargando...'}
            </h3>
            <p className="text-slate-500 text-sm truncate">{user.email}</p>
          </div>
        </div>

        <p className="text-slate-500 text-sm mb-6">
          Bienvenido al portal de reclutadores ByP Solutions
        </p>

        {error && (
          <div className="bg-rose-50 border border-rose-100 rounded-xl p-4 mb-4">
            <p className="text-sm text-rose-700">{error}</p>
          </div>
        )}

        {supUrl && (
          <div className="mb-8">
            <h4 className="font-medium text-sm mb-3 text-slate-900">Tu enlace de afiliado</h4>
            <div className="flex gap-2">
              <div className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 font-mono text-sm text-slate-900 break-all">
                {supUrl}
              </div>
              <button
                onClick={copyToClipboard}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold rounded-xl transition-all duration-200 active:scale-[0.98] whitespace-nowrap"
              >
                {copied ? '¡Copiado!' : 'Copiar'}
              </button>
            </div>
            <p className="text-slate-500 text-xs mt-3 leading-relaxed">
              Comparte este enlace para que tus candidatos creen su perfil en el sistema desde ese link de registro.
            </p>
          </div>
        )}

        <MaterialsSection />
      </div>
    </div>
  );
}

function MaterialsSection() {
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);

  const toggleCategory = (id: string) => {
    setExpandedCategory(expandedCategory === id ? null : id);
  };

  const handleItemClick = (item: MaterialItem) => {
    if (item.type === 'link' && item.url) {
      window.open(item.url, '_blank', 'noopener,noreferrer');
    } else if (item.type === 'file' && item.fileUrl) {
      window.open(item.fileUrl, '_blank', 'noopener,noreferrer');
    } else if (item.type === 'text') {
      navigator.clipboard.writeText(item.description || item.title);
    }
  };

  return (
    <div className="mt-8">
      <h4 className="font-medium text-sm mb-4 text-slate-900">Materiales</h4>
      <div className="space-y-3">
        {materials.map((category) => (
          <div key={category.id} className="border border-slate-100 rounded-xl overflow-hidden bg-white">
            <button
              onClick={() => toggleCategory(category.id)}
              className="w-full flex items-center justify-between p-4 hover:bg-slate-50 transition-colors text-left"
            >
              <div className="flex items-center gap-3">
                <span className="text-lg">{category.icon}</span>
                <span className="font-medium text-sm text-slate-900">{category.title}</span>
              </div>
              <svg
                className={`w-5 h-5 text-slate-400 transition-transform ${expandedCategory === category.id ? 'rotate-180' : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {expandedCategory === category.id && (
              <div className="border-t border-slate-100 bg-slate-50/50">
                {category.items.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => handleItemClick(item)}
                    className="w-full text-left p-4 hover:bg-slate-50 transition-colors border-b border-slate-100 last:border-b-0"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">{item.title}</p>
                        {item.description && (
                          <p className="text-xs text-slate-500 mt-1">{item.description}</p>
                        )}
                      </div>
                      <span className="text-xs text-rose-600 font-medium whitespace-nowrap">
                        {item.type === 'link' ? 'Abrir' : item.type === 'file' ? 'Descargar' : 'Copiar'}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function EmptyState({ icon, title, description, action }: { icon: string; title: string; description: string; action?: { label: string; onClick: () => void } }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
      <div className="w-16 h-16 rounded-full bg-rose-50 border border-rose-100 flex items-center justify-center mb-4">
        <span className="text-3xl text-rose-500">{icon}</span>
      </div>
      <h3 className="text-lg font-medium text-slate-900 mb-1">{title}</h3>
      <p className="text-sm text-slate-500 max-w-sm mb-4">{description}</p>
      {action && (
        <button
          onClick={action.onClick}
          className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium rounded-xl transition-colors duration-200"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}

function PoolSection({}: PoolProps) {
  const [leads, setLeads] = useState<Ailead[]>([]);
  const [loading, setLoading] = useState(true);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const { user } = useSupabaseAuth();

  const fetchLeads = async () => {
    try {
      const { data: leadsData, error: leadsError } = await supabase
        .from('aileads')
        .select('*')
        .is('claimed_by', null)
        .order('created_at', { ascending: false })
        .limit(50);

      if (leadsError) throw leadsError;

      const { data: recruitsData, error: recruitsError } = await supabase
        .from('recruits')
        .select('cid');

      if (recruitsError) {
        console.warn('Could not fetch recruits cid for filtering:', recruitsError);
      }

      const usedCids = new Set((recruitsData || []).map((r: any) => r.cid).filter(Boolean));
      const filteredLeads = (leadsData || []).filter((lead: Ailead) => !lead.cid || !usedCids.has(lead.cid));
      setLeads(filteredLeads.slice(0, 20));
    } catch (err: any) {
      setError(err.message || 'Error al cargar leads');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeads();
  }, []);

  const claimLead = async (leadId: string) => {
    setClaimingId(leadId);
    try {
      const { data: claimedLeads, error: claimedError } = await supabase
        .from('aileads')
        .select('cid')
        .eq('claimed_by', user?.id);

      if (claimedError) {
        console.warn('Could not fetch claimed leads for cap check:', claimedError);
      }

      const { data: recruitsData, error: recruitsError } = await supabase
        .from('recruits')
        .select('cid');

      if (recruitsError) {
        console.warn('Could not fetch recruits cid for cap check:', recruitsError);
      }

      const usedCids = new Set((recruitsData || []).map((r: any) => r.cid).filter(Boolean));
      const activeCount = (claimedLeads || []).filter((lead: any) => !lead.cid || !usedCids.has(lead.cid)).length;

      if (activeCount >= 5) {
        setError('Ya tienes 5 leads activos. Espera a que se registren para reclamar más.');
        setClaimingId(null);
        return;
      }

      const { error } = await supabase
        .from('aileads')
        .update({ claimed_by: user?.id, claimed_at: new Date().toISOString() })
        .eq('id', leadId);

      if (error) throw error;
      fetchLeads();
    } catch (err: any) {
      setError(err.message || 'Error al reclamar el lead');
    } finally {
      setClaimingId(null);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto space-y-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="bg-white border border-slate-100 rounded-xl p-4 animate-pulse">
            <div className="space-y-3">
              <div className="h-4 bg-slate-200 rounded w-1/3" />
              <div className="h-3 bg-slate-200 rounded w-1/2" />
              <div className="h-3 bg-slate-200 rounded w-1/4" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto animate-fade-in">
      <div className="bg-white border border-slate-100 rounded-xl p-6 sm:p-8 shadow-sm transition-all hover:shadow-md">
        <h3 className="text-xl font-bold text-slate-900 mb-6 tracking-tight">Pool de Leads Disponibles</h3>

        {error && (
          <div className="bg-rose-50 border border-rose-100 rounded-xl p-4 mb-4">
            <p className="text-sm text-rose-700">{error}</p>
          </div>
        )}

        {leads.length === 0 ? (
          <EmptyState
            icon="📋"
            title="No hay leads disponibles"
            description="El pool está vacío por el momento. Vuelve más tarde para ver nuevos leads."
          />
        ) : (
          <div className="space-y-4">
            {leads.map((lead) => (
              <div key={lead.id} className="p-4 border border-slate-100 rounded-xl hover:bg-slate-50 transition-colors">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <h4 className="font-medium text-slate-900 truncate">{lead.name}</h4>
                    <p className="text-xs text-slate-500 mt-1">Teléfono: {lead.phone_number}</p>
                    <p className="text-xs text-slate-500">Email: {lead.email}</p>
                    <p className="text-xs text-slate-500">Dispositivo: {lead.device}</p>
                  </div>
                  <div className="flex sm:flex-col items-center sm:items-end gap-3">
                    <button
                      onClick={() => claimLead(lead.id)}
                      disabled={claimingId === lead.id}
                      className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium rounded-xl transition-all duration-200 active:scale-[0.98] whitespace-nowrap"
                    >
                      {claimingId === lead.id ? 'Reclamando...' : 'Reclamar Lead'}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ActiveLeadsSection() {
  const [leads, setLeads] = useState<Ailead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [leadStatuses, setLeadStatuses] = useState<Record<string, LeadStatus>>({});
  const { user } = useSupabaseAuth();

  const fetchActiveLeads = async () => {
    try {
      const { data: leadsData, error: leadsError } = await supabase
        .from('aileads')
        .select('*')
        .eq('claimed_by', user?.id)
        .order('claimed_at', { ascending: false })
        .limit(50);

      if (leadsError) throw leadsError;

      const { data: recruitsData, error: recruitsError } = await supabase
        .from('recruits')
        .select('cid');

      if (recruitsError) {
        console.warn('Could not fetch recruits cid for filtering:', recruitsError);
      }

      const usedCids = new Set((recruitsData || []).map((r: any) => r.cid).filter(Boolean));
      const filteredLeads = (leadsData || []).filter((lead: Ailead) => !lead.cid || !usedCids.has(lead.cid));
      setLeads(filteredLeads.slice(0, 20));
    } catch (err: any) {
      setError(err.message || 'Error al cargar leads activos');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchActiveLeads();
  }, []);

  const cycleStatus = (leadId: string) => {
    setLeadStatuses((prev) => {
      const current = prev[leadId] || 'pending';
      const currentIndex = STATUS_CYCLE.indexOf(current);
      const nextIndex = (currentIndex + 1) % STATUS_CYCLE.length;
      return { ...prev, [leadId]: STATUS_CYCLE[nextIndex] };
    });
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto space-y-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="bg-white border border-slate-100 rounded-xl p-4 animate-pulse">
            <div className="space-y-3">
              <div className="h-4 bg-slate-200 rounded w-1/3" />
              <div className="h-3 bg-slate-200 rounded w-1/2" />
              <div className="h-3 bg-slate-200 rounded w-1/4" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto animate-fade-in">
      <div className="bg-white border border-slate-100 rounded-xl p-6 sm:p-8 shadow-sm transition-all hover:shadow-md">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-xl font-bold text-slate-900 tracking-tight">Mis leads activos</h3>
          <span className="text-xs font-medium px-3 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-100">
            {leads.length}/5 activos
          </span>
        </div>

        {error && (
          <div className="bg-rose-50 border border-rose-100 rounded-xl p-4 mb-4">
            <p className="text-sm text-rose-700">{error}</p>
          </div>
        )}

        {leads.length === 0 ? (
          <EmptyState
            icon="✅"
            title="No tienes leads activos"
            description="Reclama leads del Pool para empezar a construir tu cartera."
          />
        ) : (
          <div className="space-y-4">
            {leads.map((lead) => {
              const status = leadStatuses[lead.id] || 'pending';
              return (
                <div key={lead.id} className="p-4 border border-slate-100 rounded-xl bg-slate-50/50">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <h4 className="font-medium text-slate-900 truncate">{lead.name}</h4>
                      <p className="text-xs text-slate-500 mt-1">Teléfono: {lead.phone_number}</p>
                      <p className="text-xs text-slate-500">Email: {lead.email}</p>
                      <p className="text-xs text-slate-500">Dispositivo: {lead.device}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => cycleStatus(lead.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${STATUS_CONFIG[status].className}`}
                      >
                        {STATUS_CONFIG[status].label}
                      </button>
                      <a
                        href={`https://wa.me/${lead.phone_number}?text=Hola%20${encodeURIComponent(lead.name)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2.5 rounded-lg hover:bg-slate-100 text-slate-600 transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                        aria-label="WhatsApp"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </a>
                      <a
                        href={`mailto:${lead.email}?subject=Seguimiento%20de%20lead`}
                        className="p-2.5 rounded-lg hover:bg-slate-100 text-slate-600 transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                        aria-label="Email"
                      >
                        <Mail className="w-4 h-4" />
                      </a>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function useLeaderboard() {
  const [leaders, setLeaders] = useState<{ id: string; name: string; count: number }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchLeaderboard = async () => {
      try {
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        sevenDaysAgo.setHours(0, 0, 0, 0);

        const { data: recruitsData, error: recruitsError } = await supabase
          .from('recruits')
          .select('recruiter_id, created_at')
          .gte('created_at', sevenDaysAgo.toISOString())
          .not('recruiter_id', 'is', null);

        if (recruitsError) throw recruitsError;

        const counts: Record<string, number> = {};
        for (const r of recruitsData || []) {
          if (r.recruiter_id) {
            counts[r.recruiter_id] = (counts[r.recruiter_id] || 0) + 1;
          }
        }

        const top = Object.entries(counts)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([id, count]) => ({ id, count }));

        const { data: recruitersData } = await supabase
          .from('recruiters')
          .select('id, full_name')
          .in('id', top.map((l) => l.id));

        const namesMap = new Map((recruitersData || []).map((r: any) => [r.id, r.full_name]));

        const leaders = top.map((l) => ({
          id: l.id,
          name: namesMap.get(l.id) || getInitials(l.id),
          count: l.count,
        }));

        setLeaders(leaders);
      } catch (err: any) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    fetchLeaderboard();
  }, []);

  return { leaders, loading };
}

function SidebarLeaderboard() {
  const { leaders, loading } = useLeaderboard();

  if (loading || leaders.length === 0) return null;

  return (
    <div>
      <h4 className="text-xs font-medium text-slate-500 mb-2">Top Reclutadores</h4>
      <div className="space-y-2">
        {leaders.map((leader, index) => (
          <div key={leader.id} className="flex items-center gap-2">
            <span className="text-xs font-bold text-rose-600 w-4">#{index + 1}</span>
            <span className="text-xs text-slate-700 truncate flex-1">{leader.name}</span>
            <span className="text-xs text-slate-500">{leader.count}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function LeaderboardSection() {
  const { leaders, loading } = useLeaderboard();

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto">
        <div className="bg-white border border-slate-100 rounded-xl p-6 sm:p-8 shadow-sm">
          <h3 className="text-xl font-bold text-slate-900 mb-6 tracking-tight">Ranking de Reclutadores</h3>
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="animate-pulse bg-slate-50 rounded-xl p-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-slate-200" />
                  <div className="space-y-2 flex-1">
                    <div className="h-4 bg-slate-200 rounded w-1/3" />
                    <div className="h-3 bg-slate-200 rounded w-1/4" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (leaders.length === 0) {
    return (
      <div className="max-w-5xl mx-auto">
        <div className="bg-white border border-slate-100 rounded-xl p-6 sm:p-8 shadow-sm">
          <h3 className="text-xl font-bold text-slate-900 mb-6 tracking-tight">Ranking de Reclutadores</h3>
          <EmptyState
            icon="🏆"
            title="Sin datos esta semana"
            description="Aún no hay reclutadores con conversiones en los últimos 7 días."
          />
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto">
      <div className="bg-white border border-slate-100 rounded-xl p-6 sm:p-8 shadow-sm">
        <h3 className="text-xl font-bold text-slate-900 mb-6 tracking-tight">Ranking de Reclutadores</h3>
        <div className="space-y-3">
          {leaders.map((leader, index) => (
            <div key={leader.id} className="flex items-center gap-3 p-4 bg-slate-50 rounded-xl">
              <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center font-bold">
                {index + 1}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-slate-900 truncate">{leader.name}</p>
                <p className="text-xs text-slate-500">{leader.count} conversiones esta semana</p>
              </div>
              {index === 0 && <Award className="w-5 h-5 text-amber-500" />}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

interface PoolProps {}
