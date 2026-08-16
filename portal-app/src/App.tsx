import { useState, useEffect } from 'react';
import { useSupabaseAuth, supabase } from './hooks/useSupabaseAuth';

type Section = 'login' | 'dashboard' | 'pool';

const NAV_ITEMS = [
  { id: 'login', label: 'Iniciar sesión', icon: '🔐' },
  { id: 'dashboard', label: 'Panel', icon: '📊' },
  { id: 'pool', label: 'Pool de Leads', icon: '📋' },
];

export default function App() {
  const { isAuthenticated, user, loading, login, logout } = useSupabaseAuth();
  const [section, setSection] = useState<Section>('login');
  const [loginError, setLoginError] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const handleLogin = async (email: string, password: string) => {
    setLoginError('');
    try {
      await login(email, password);
      setSection('dashboard');
    } catch (err: any) {
      setLoginError(err.message || 'Error de inicio de sesión');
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
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-rose-soft via-background to-background">
        <div className="w-10 h-10 border-4 border-rose border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-border">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xl">👑</span>
            <span className="font-bold text-lg text-text">Recruiters Portal</span>
          </div>
          {isAuthenticated && (
            <button onClick={logout} className="text-sm font-medium text-rose-2 hover:text-rose transition-colors">
              Cerrar sesión
            </button>
          )}
        </div>
      </header>

      <main>
        {!isAuthenticated ? (
          <LoginSection 
            onLogin={handleLogin} 
            error={loginError} 
            onResetPassword={handleResetPassword} 
            resetSent={resetSent} 
            setResetSent={setResetSent} 
          />
        ) : (
          <div className="max-w-7xl mx-auto px-4 py-6">
            <nav className="flex gap-2 mb-6 overflow-x-auto pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 no-scrollbar">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setSection(item.id as Section)}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-all ${
                    section === item.id
                      ? 'bg-rose text-white shadow-sm'
                      : 'bg-white text-text-2 border border-border hover:border-rose hover:text-rose'
                  }`}
                >
                  <span>{item.icon}</span>
                  {item.label}
                </button>
              ))}
            </nav>

            {section === 'dashboard' && <DashboardSection user={user} />}
            {section === 'pool' && <PoolSection />}
            {section === 'login' && <LoginSection onLogin={handleLogin} error={loginError} />}
          </div>
        )}
      </main>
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onLogin(email, password);
  };

  const handleForgotPassword = (e: React.FormEvent) => {
    e.preventDefault();
    onResetPassword(email);
  };

  return (
    <div className="min-h-[calc(100vh-3.5rem)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md animate-fade-in">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-rose-soft border border-rose-line mb-4">
            <span className="text-2xl">👑</span>
          </div>
          <h1 className="text-3xl font-bold text-text mb-2 tracking-tight">Bienvenido</h1>
          <p className="text-text-2">Inicia sesión en el Portal de Reclutadores</p>
        </div>

        <div className="bg-white border border-border rounded-2xl p-6 sm:p-8 shadow-lg">
          {error && (
            <div className="bg-rose-soft border border-rose-line rounded-xl p-4 mb-6 flex items-start gap-3">
              <svg className="w-5 h-5 text-rose-2 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p className="text-sm text-rose-2">{error}</p>
            </div>
          )}

          {resetSent && (
            <div className="bg-sage-soft border border-sage-line rounded-xl p-4 mb-6 flex items-start gap-3">
              <svg className="w-5 h-5 text-sage-2 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              <p className="text-sm text-sage-2">Revisa tu correo para restablecer tu contraseña</p>
            </div>
          )}

          {!isResetting ? (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-sm font-medium mb-2 text-text">Correo electrónico</label>
                <div className="relative">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-4 py-3 pl-11 bg-background-2 border border-border-2 rounded-xl text-text placeholder-text-2 focus:outline-none focus:border-rose focus:ring-2 focus:ring-rose/10 transition-all"
                    placeholder="tu@email.com"
                    required
                  />
                  <svg className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-text-2 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2 text-text">Contraseña</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-4 py-3 pr-11 bg-background-2 border border-border-2 rounded-xl text-text placeholder-text-2 focus:outline-none focus:border-rose focus:ring-2 focus:ring-rose/10 transition-all"
                    placeholder="••••••••"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-text-2 hover:text-text p-1"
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
                  <input type="checkbox" className="w-4 h-4 rounded border-border-2 text-rose focus:ring-rose focus:ring-offset-0" />
                  <span className="text-text-2">Recordarme</span>
                </label>
                <button 
                  type="button" 
                  onClick={() => setIsResetting(true)} 
                  className="text-rose-2 hover:text-rose font-medium"
                >
                  ¿Olvidaste tu contraseña?
                </button>
              </div>

              <button type="submit" className="w-full py-3.5 bg-rose hover:bg-rose-2 text-white font-semibold rounded-xl transition-all active:scale-[0.98]">
                Iniciar sesión
              </button>
            </form>
          ) : (
            <form onSubmit={handleForgotPassword} className="space-y-5">
              <div>
                <label className="block text-sm font-medium mb-2 text-text">Correo electrónico</label>
                <div className="relative">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-4 py-3 pl-11 bg-background-2 border border-border-2 rounded-xl text-text placeholder-text-2 focus:outline-none focus:border-rose focus:ring-2 focus:ring-rose/10 transition-all"
                    placeholder="tu@email.com"
                    required
                  />
                  <svg className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-text-2 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                </div>
                <p className="text-xs text-text-2 mt-2">Te enviaremos un enlace para restablecer tu contraseña.</p>
              </div>

              <button type="submit" className="w-full py-3.5 bg-rose hover:bg-rose-2 text-white font-semibold rounded-xl transition-all active:scale-[0.98]">
                Enviar enlace de recuperación
              </button>

              <button 
                type="button" 
                onClick={() => { setIsResetting(false); setResetSent(false); }} 
                className="w-full text-sm text-text-2 hover:text-text font-medium py-2"
              >
                Volver al inicio de sesión
              </button>
            </form>
          )}
        </div>

        <p className="text-center text-xs text-text-2 mt-8">
          © 2024 ByP Solutions. Todos los derechos reservados.
        </p>
      </div>
    </div>
  );
}

interface DashboardProps {
  user: { id: string; email: string; user_metadata?: any };
}

function DashboardSection({ user }: DashboardProps) {
  const [recruiterName, setRecruiterName] = useState('');
  const [affiliateLink, setAffiliateLink] = useState('');
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchRecruiterData = async () => {
      try {
        const { data, error } = await supabase
          .from('recruiters')
          .select('full_name, email')
          .eq('id', user.id)
          .single();

        if (error) throw error;

        if (data) {
          setRecruiterName(data.full_name);
          const link = `${window.location.origin}/register?ref=${user.id}`;
          setAffiliateLink(link);
        } else {
          setError('No encontrado en la tabla de reclutadores');
        }
      } catch (err: any) {
        setError(err.message || 'Error al cargar datos del reclutador');
      } finally {
        setLoading(false);
      }
    };

    fetchRecruiterData();
  }, [user.id]);

  const copyToClipboard = () => {
    navigator.clipboard.writeText(affiliateLink).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="w-8 h-8 border-4 border-rose border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-fade-in">
      <div className="bg-white border border-border rounded-2xl p-6 sm:p-8 shadow-lg">
        <div className="flex items-center gap-4 mb-6">
          <div className="w-14 h-14 rounded-full bg-rose-soft flex items-center justify-center flex-shrink-0">
            <span className="text-rose-2 font-bold text-xl">
              {recruiterName ? recruiterName.charAt(0).toUpperCase() : 'R'}
            </span>
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold text-lg text-text truncate">
              {recruiterName ? `Hola, ${recruiterName}` : 'Cargando...'}
            </h3>
            <p className="text-text-2 text-sm truncate">{user.email}</p>
          </div>
        </div>

        <p className="text-text-2 text-sm mb-6">
          Bienvenido al portal de reclutadores ByP Solutions
        </p>

        {error && (
          <div className="bg-rose-soft border border-rose-line rounded-xl p-4 mb-4">
            <p className="text-sm text-rose-2">{error}</p>
          </div>
        )}

        <div>
          <h4 className="font-medium text-sm mb-3 text-text">Tu enlace de afiliado</h4>
          <div className="bg-background-2 border border-border rounded-xl p-4 font-mono text-sm text-text break-all">
            {affiliateLink || 'Generando enlace...'}
          </div>
          <button
            onClick={copyToClipboard}
            disabled={!affiliateLink}
            className="mt-4 w-full py-3 bg-rose hover:bg-rose-2 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-xl transition-all active:scale-[0.98]"
          >
            {copied ? '¡Copiado!' : 'Copiar enlace'}
          </button>
          <p className="text-text-2 text-xs mt-3 leading-relaxed">
            Comparte este enlace para que tus candidatos creen su perfil en el sistema desde ese link de registro.
          </p>
        </div>
      </div>
    </div>
  );
}

interface PoolLead {
  id: string;
  full_name: string;
  phone_model: string;
  status: string;
  score_test: number | null;
  created_at: string;
}

function PoolSection() {
  const [leads, setLeads] = useState<PoolLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const { user } = useSupabaseAuth();

  const fetchLeads = async () => {
    try {
      const { data, error } = await supabase
        .from('recruits')
        .select('*')
        .is('recruiter_id', null)
        .order('created_at', { ascending: false })
        .limit(20);

      if (error) throw error;
      setLeads(data || []);
    } catch (err) {
      console.error('Error fetching leads:', err);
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
      const { error } = await supabase
        .from('recruits')
        .update({ recruiter_id: user?.id })
        .eq('id', leadId);

      if (error) throw error;
      fetchLeads();
    } catch (err: any) {
      alert('Error al reclamar el lead: ' + err.message);
    } finally {
      setClaimingId(null);
    }
  };

  const getStatusClass = (status: string) => {
    switch (status) {
      case 'new': return 'bg-gray-100 text-gray-700';
      case 'contacted': return 'bg-blue-100 text-blue-700';
      case 'qualified': return 'bg-green-100 text-green-700';
      case 'rejected': return 'bg-red-100 text-red-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'new': return 'Nuevo';
      case 'contacted': return 'Contactado';
      case 'qualified': return 'Calificado';
      case 'rejected': return 'Rechazado';
      default: return status;
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="w-8 h-8 border-4 border-rose border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto animate-fade-in">
      <div className="bg-white border border-border rounded-2xl p-6 sm:p-8 shadow-lg">
        <h3 className="text-xl font-bold text-text mb-6 tracking-tight">Pool de Leads Disponibles</h3>
        
        {leads.length === 0 ? (
          <p className="text-text-2 text-sm text-center py-8">No hay leads disponibles en este momento.</p>
        ) : (
          <div className="space-y-4">
            {leads.map((lead) => (
              <div key={lead.id} className="p-4 border border-border rounded-xl hover:bg-background-2 transition-colors">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <h4 className="font-medium text-text truncate">{lead.full_name}</h4>
                    <p className="text-xs text-text-2 mt-1">Teléfono: {lead.phone_model}</p>
                    <p className="text-xs text-text-2">Puntuación test: {lead.score_test !== null ? lead.score_test : 'N/A'}</p>
                    <p className="text-xs text-text-2">Fecha: {new Date(lead.created_at).toLocaleDateString()}</p>
                  </div>
                  <div className="flex sm:flex-col items-center sm:items-end gap-3">
                    <span className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusClass(lead.status)}`}>
                      {getStatusText(lead.status)}
                    </span>
                    <button
                      onClick={() => claimLead(lead.id)}
                      disabled={claimingId === lead.id}
                      className="px-4 py-2 bg-rose hover:bg-rose-2 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium rounded-xl transition-all active:scale-[0.98] whitespace-nowrap"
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
