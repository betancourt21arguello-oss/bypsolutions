import { FormEvent, useEffect, useRef, useState } from 'react';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || 'https://gqairkxdsezjodrlvsue.supabase.co';
const SUPABASE_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxYWlya3hkc2V6am9kcmx2c3VlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE4OTcwOTEsImV4cCI6MjA5NzQ3MzA5MX0.UwQloCJ3-hcpGKLleADk5HDYfHJs3efEL6ItJfdPdsk';
const START_URL = `${SUPABASE_URL}/functions/v1/fieldmotion-onboarding-start`;
const STATUS_URL = `${SUPABASE_URL}/functions/v1/fieldmotion-onboarding-status`;

type Invite = {
  external_id: string;
  estado: string;
  invite_url?: string;
  invited?: number | string | null;
  already_exists?: boolean;
  invitation_pending?: boolean;
  retry?: boolean;
  fieldmotion_status?: string | null;
};

const inviteCompleta = (v?: { invited?: number | string | null }) => v?.invited === 0 || v?.invited === '0';

type ValidationError = {
  field: 'nombre' | 'email';
  message: string;
};

type ApiErrorType = 'network' | 'rate_limit' | 'validation' | 'fieldmotion' | 'unknown';

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { 
      apikey: SUPABASE_KEY, 
      Authorization: `Bearer ${SUPABASE_KEY}`, 
      'Content-Type': 'application/json', 
      ...init?.headers 
    },
    cache: 'no-store',
  });
  
  const data = await res.json().catch(() => ({}));
  
  if (!res.ok) {
    if (res.status === 429) {
      throw new Error('rate_limit');
    }
    if (res.status === 422) {
      throw new Error('validation');
    }
    throw new Error(data.error || 'network_error');
  }
  
  return data as T;
}

// Función para mantener el dominio activo (awake)
class DomainAwake {
  private static instance: DomainAwake;
  private intervalId: number | null = null;
  private isActive = false;
  
  private constructor() {}
  
  static getInstance(): DomainAwake {
    if (!DomainAwake.instance) {
      DomainAwake.instance = new DomainAwake();
    }
    return DomainAwake.instance;
  }
  
  start(): void {
    if (this.isActive) return;
    
    this.isActive = true;
    
    // Heartbeat simple para mantener el dominio activo
    this.intervalId = window.setInterval(() => {
      // Petición ligera a nuestro propio dominio para mantener conexión
      fetch('/aitrainer/onboarding/', { 
        method: 'HEAD',
        cache: 'no-store',
        credentials: 'same-origin'
      }).catch(() => {
        // Ignorar errores silenciosamente
      });
    }, 30000); // Cada 30 segundos
  }
  
  stop(): void {
    if (this.intervalId !== null) {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.isActive = false;
  }
  
  isRunning(): boolean {
    return this.isActive;
  }
}

// Función para crear URLs mejoradas para Field Motion
function enhanceFieldMotionUrl(inviteUrl: string, email: string, nombre: string): string {
  try {
    const url = new URL(inviteUrl);
    
    // Si es posible, añadir parámetros para prellenar (dependiendo de lo que Field Motion soporte)
    // Nota: Esto puede no funcionar dependiendo de cómo Field Motion maneje los parámetros
    url.searchParams.set('prefill_email', email);
    url.searchParams.set('prefill_name', nombre);
    url.searchParams.set('source', 'byp_onboarding');
    
    return url.toString();
  } catch {
    return inviteUrl;
  }
}

// Función para detectar si el popup está en la welcome screen
function checkPopupState(popup: Window | null): boolean {
  if (!popup || popup.closed) return false;
  
  try {
    // Intentar detectar el estado del popup (esto tiene limitaciones por same-origin policy)
    // Solo funciona si el popup está en el mismo dominio
    const popupUrl = popup.location.href;
    
    // Buscar indicadores de welcome screen
    // Esto sería específico de Field Motion - necesitaríamos analizar su estructura
    // Por ahora, retornamos falso ya que no podemos acceder al contenido del popup
    return false;
  } catch {
    // Error de same-origin - no podemos acceder al contenido del popup
    return false;
  }
}

// Guardar y cargar progreso
const STORAGE_KEY = 'byp_onboarding_enhanced';
function saveProgress(invite: Invite | null, email: string, nombre: string) {
  if (invite) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      invite,
      email,
      nombre,
      timestamp: Date.now(),
      version: '2.0'
    }));
  }
}

function loadProgress(): { invite: Invite, email: string, nombre: string } | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return null;
    
    const data = JSON.parse(saved);
    
    // Validar versión y antigüedad (24 horas máximo)
    if (data.version !== '2.0') return null;
    if (Date.now() - data.timestamp > 24 * 60 * 60 * 1000) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

export default function AppEnhanced() {
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [invite, setInvite] = useState<Invite | null>(null);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [validationErrors, setValidationErrors] = useState<ValidationError[]>([]);
  const [apiError, setApiError] = useState<{ type: ApiErrorType; message: string } | null>(null);
  const [notice, setNotice] = useState('');
  const [polling, setPolling] = useState(false);
  const [website, setWebsite] = useState('');
  const [progressStep, setProgressStep] = useState<'form' | 'inviting' | 'waiting' | 'complete'>('form');
  const [popupBlocked, setPopupBlocked] = useState(false);
  const [popupStatus, setPopupStatus] = useState<'closed' | 'open' | 'unknown'>('unknown');
  const [awakeActive, setAwakeActive] = useState(false);
  
  const pollRef = useRef<number | undefined>(undefined);
  const popupRef = useRef<Window | null>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const awakeRef = useRef<DomainAwake | null>(null);

  // Inicializar awake system
  useEffect(() => {
    awakeRef.current = DomainAwake.getInstance();
    return () => {
      if (awakeRef.current) {
        awakeRef.current.stop();
      }
    };
  }, []);

  // Cargar progreso guardado al iniciar
  useEffect(() => {
    const saved = loadProgress();
    if (saved) {
      setNombre(saved.nombre);
      setEmail(saved.email);
      setInvite(saved.invite);
      if (inviteCompleta(saved.invite)) {
        setProgressStep('complete');
      } else if (saved.invite.invite_url) {
        setProgressStep('waiting');
        startPolling(saved.invite.external_id);
      }
    }
  }, []);

  // Iniciar awake system cuando se abre un popup
  useEffect(() => {
    if (popupRef.current && !popupRef.current.closed && !awakeActive) {
      if (awakeRef.current) {
        awakeRef.current.start();
        setAwakeActive(true);
      }
    }
    
    return () => {
      if (awakeActive && awakeRef.current) {
        awakeRef.current.stop();
        setAwakeActive(false);
      }
    };
  }, [popupRef.current, awakeActive]);

  function validateForm(): boolean {
    const errors: ValidationError[] = [];
    
    if (!nombre.trim() || nombre.length < 2) {
      errors.push({ field: 'nombre', message: 'Por favor ingresa tu nombre completo' });
    }
    
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      errors.push({ field: 'email', message: 'Por favor ingresa un correo electrónico válido' });
    }
    
    setValidationErrors(errors);
    return errors.length === 0;
  }

  function openEnhancedInvitation(inviteUrl: string, userEmail: string, userName: string) {
    let popup: Window | null = null;
    const enhancedUrl = enhanceFieldMotionUrl(inviteUrl, userEmail, userName);
    
    // Abrir popup con tamaño responsivo
    const isMobile = window.innerWidth <= 768;
    const popupFeatures = isMobile 
      ? 'popup=yes,width=100%,height=100%,scrollbars=yes'
      : 'popup=yes,width=600,height=800,resizable=yes,scrollbars=yes';
    
    try {
      popup = window.open('', '_blank', popupFeatures);
      
      if (popup) {
        // Página de carga optimizada
        const loadingHTML = `
          <!doctype html>
          <html lang="es">
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width,initial-scale=1">
              <title>BYP · Preparando invitación</title>
              <style>
                * { margin: 0; padding: 0; box-sizing: border-box; }
                body {
                  margin: 0;
                  min-height: 100vh;
                  display: grid;
                  place-items: center;
                  background: linear-gradient(135deg, #0b1020 0%, #1a1f3a 100%);
                  color: #f4f6fb;
                  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif;
                  text-align: center;
                  line-height: 1.6;
                  padding: 20px;
                }
                main {
                  max-width: 400px;
                  width: 100%;
                  padding: 40px 24px;
                  animation: fadeIn 0.5s ease;
                }
                @keyframes fadeIn {
                  from { opacity: 0; transform: translateY(10px); }
                  to { opacity: 1; transform: translateY(0); }
                }
                .logo {
                  color: #65d9bf;
                  font-size: 24px;
                  font-weight: 800;
                  letter-spacing: 0.05em;
                  margin-bottom: 20px;
                }
                .spinner {
                  width: 60px;
                  height: 60px;
                  border: 4px solid rgba(101, 217, 191, 0.1);
                  border-left-color: #65d9bf;
                  border-radius: 50%;
                  animation: spin 1.2s linear infinite;
                  margin: 0 auto 24px;
                }
                @keyframes spin {
                  to { transform: rotate(360deg); }
                }
                h1 {
                  font-size: 20px;
                  font-weight: 600;
                  margin-bottom: 12px;
                  color: #fff;
                }
                p {
                  font-size: 16px;
                  margin-bottom: 8px;
                  opacity: 0.9;
                }
                small {
                  font-size: 13px;
                  opacity: 0.7;
                  margin-top: 24px;
                  display: block;
                }
                .progress-bar {
                  width: 100%;
                  height: 4px;
                  background: rgba(255, 255, 255, 0.1);
                  border-radius: 2px;
                  margin: 20px 0;
                  overflow: hidden;
                }
                .progress-fill {
                  height: 100%;
                  width: 0%;
                  background: #65d9bf;
                  border-radius: 2px;
                  animation: progress 2s ease-in-out infinite;
                }
                @keyframes progress {
                  0% { width: 0%; transform: translateX(-100%); }
                  50% { width: 100%; transform: translateX(0%); }
                  100% { width: 0%; transform: translateX(100%); }
                }
              </style>
            </head>
            <body>
              <main>
                <div class="logo">BYP SOLUTIONS</div>
                <div class="spinner"></div>
                <div class="progress-bar">
                  <div class="progress-fill"></div>
                </div>
                <h1>Conectándote con Field Motion</h1>
                <p>Preparando tu acceso seguro a la plataforma</p>
                <p>Email: ${userEmail}</p>
                <small>Serás redirigido automáticamente en unos segundos</small>
              </main>
              <script>
                // Redirigir después de mostrar la animación
                setTimeout(() => {
                  try {
                    window.location.replace('${enhancedUrl}');
                  } catch {
                    window.location.href = '${enhancedUrl}';
                  }
                }, 1000);
              </script>
            </body>
          </html>
        `;
        
        popup.document.write(loadingHTML);
        popup.document.close();
        
        setPopupBlocked(false);
        setPopupStatus('open');
        
        // Monitorear el popup para cerrarlo automáticamente
        monitorPopup(popup);
      }
    } catch {
      popup = null;
      setPopupBlocked(true);
      setPopupStatus('closed');
    }
    
    popupRef.current = popup;
    
    if (popup) {
      setNotice('Ya puedes completar tu registro en Field Motion. Esta página verificará automáticamente cuando termines y cerrará la ventana cuando tu cuenta esté activa.');
    } else {
      setNotice('Tu navegador bloqueó la ventana emergente. Haz clic en "Abrir invitación" para continuar.');
    }
  }

  // Monitorear el popup para detectar cuando cerrarlo
  function monitorPopup(popup: Window) {
    const checkInterval = 2000; // Verificar cada 2 segundos
    
    const intervalId = window.setInterval(() => {
      if (popup.closed) {
        window.clearInterval(intervalId);
        setPopupStatus('closed');
        return;
      }
      
      // Intentar detectar si debemos cerrar el popup
      // Esto sería mejor con una solución server-side que Field Motion pueda llamar
      // Por ahora, dependemos del polling del status
    }, checkInterval);
  }

  async function checkStatus(externalId: string, showMessage = true) {
    setChecking(true);
    try {
      const result = await api<Invite & { fieldmotion_status?: string | null; retry?: boolean }>(
        `${STATUS_URL}?external_id=${encodeURIComponent(externalId)}`
      );
      
      setInvite((current) => 
        current ? { 
          ...current, 
          estado: result.estado, 
          invited: result.invited, 
          invite_url: result.invite_url ?? current.invite_url 
        } : current
      );
      
      saveProgress(result, email, nombre);
      
      if (inviteCompleta(result)) {
        // ¡Éxito! Cerrar popup si está abierto
        closePopup();
        setPolling(false);
        setProgressStep('complete');
        setNotice('¡Registro completado! Ya estás en el roster de Contributors.');
        
        // Detener awake system
        if (awakeRef.current) {
          awakeRef.current.stop();
          setAwakeActive(false);
        }
      } else if (showMessage) {
        if (result.retry) {
          setNotice('Verificación temporalmente no disponible. Continuaremos intentando en segundo plano.');
        } else {
          setNotice('Esperando confirmación de Field Motion. Si ya completaste el registro, la verificación ocurrirá automáticamente.');
        }
      }
    } catch (error) {
      if (showMessage) {
        setNotice('No pudimos verificar tu estado en este momento. Intentaremos nuevamente automáticamente.');
      }
    } finally { 
      setChecking(false); 
    }
  }

  function startPolling(externalId: string) {
    window.clearInterval(pollRef.current);
    setPolling(true);
    
    // Polling adaptativo: más frecuente al inicio, luego más espaciado
    let attempts = 0;
    const pollFunction = () => {
      void checkStatus(externalId, false);
      attempts++;
      
      // Ajustar intervalo según intentos
      if (attempts < 5) {
        // Primeros 5 intentos: cada 3 segundos
        return 3000;
      } else if (attempts < 15) {
        // Siguientes 10 intentos: cada 7 segundos
        return 7000;
      } else {
        // Después: cada 15 segundos
        return 15000;
      }
    };
    
    // Ejecutar primera verificación inmediata
    setTimeout(() => {
      const interval = pollFunction();
      pollRef.current = window.setInterval(() => {
        const newInterval = pollFunction();
        if (newInterval !== interval) {
          window.clearInterval(pollRef.current);
          pollRef.current = window.setInterval(pollFunction, newInterval);
        }
      }, interval);
    }, 1000);
  }

  function closePopup() {
    if (popupRef.current && !popupRef.current.closed) {
      try {
        popupRef.current.close();
      } catch {
        // Ignorar errores de cierre
      }
      popupRef.current = null;
      setPopupStatus('closed');
    }
  }

  function getErrorMessage(errorType: ApiErrorType): string {
    switch (errorType) {
      case 'rate_limit':
        return 'Has realizado muchas solicitudes. Por favor espera unos minutos antes de intentar nuevamente.';
      case 'validation':
        return 'Los datos ingresados no son válidos. Por favor verifica tu nombre y correo.';
      case 'network_error':
        return 'Problema de conexión. Verifica tu internet e intenta nuevamente.';
      case 'fieldmotion':
        return 'Error al conectar con Field Motion. Por favor intenta más tarde.';
      default:
        return 'No pudimos procesar tu solicitud. Por favor intenta nuevamente.';
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    
    if (!validateForm()) {
      if (emailInputRef.current) {
        emailInputRef.current.focus();
      }
      return;
    }
    
    setValidationErrors([]);
    setApiError(null);
    setNotice('');
    setBusy(true);
    setProgressStep('inviting');
    
    try {
      const result = await api<Invite>(START_URL, {
        method: 'POST',
        body: JSON.stringify({ nombre, email, website })
      });
      
      setInvite(result);
      saveProgress(result, email, nombre);
      
      if (inviteCompleta(result)) {
        closePopup();
        setProgressStep('complete');
        setNotice('¡Ya estás registrado! Este correo ya está en el roster de Contributors.');
      } else if (result.invite_url) {
        openEnhancedInvitation(result.invite_url, email, nombre);
        setProgressStep('waiting');
        startPolling(result.external_id);
      } else {
        closePopup();
        setProgressStep('waiting');
        
        if (result.already_exists) {
          setNotice('Ya existe una invitación para este correo. Por favor revisa tu bandeja de entrada.');
        } else if (result.invitation_pending) {
          setNotice('Ya existe una invitación pendiente. Estamos verificando el estado.');
          startPolling(result.external_id);
        } else {
          setNotice('Estamos verificando tu solicitud. El estado se actualizará automáticamente.');
          startPolling(result.external_id);
        }
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'unknown';
      const errorType: ApiErrorType = 
        errorMessage === 'rate_limit' ? 'rate_limit' :
        errorMessage === 'validation' ? 'validation' :
        errorMessage.includes('network') ? 'network_error' : 'unknown';
      
      setApiError({
        type: errorType,
        message: getErrorMessage(errorType)
      });
      setProgressStep('form');
    } finally { 
      setBusy(false); 
    }
  }

  const isRoster = inviteCompleta(invite);
  const hasInvite = !isRoster && invite?.invite_url;
  
  return (
    <main className="page">
      <header className="brand">
        <div className="brand-mark">
          <img src="/aitrainer/podio/logo.webp" alt="BYP Solutions BPO" />
        </div>
        <div>
          <strong>BYP SOLUTIONS BPO</strong>
          <span>Contributors · Registro Avanzado</span>
        </div>
      </header>
      
      <section className="card">
        <h1>
          {progressStep === 'complete' ? '¡Registro Completado!' :
           progressStep === 'waiting' ? 'Confirmando tu registro' :
           progressStep === 'inviting' ? 'Preparando tu invitación' :
           'Regístrate como Contributor'}
        </h1>
        
        {/* Indicador de progreso avanzado */}
        <div className="progress-indicator">
          <div className={`progress-step ${progressStep === 'form' ? 'active' : 'completed'}`}>
            <span className="step-number">1</span>
            <span className="step-label">Datos personales</span>
          </div>
          <div className={`progress-step ${progressStep === 'inviting' ? 'active' : progressStep === 'waiting' || progressStep === 'complete' ? 'completed' : ''}`}>
            <span className="step-number">2</span>
            <span className="step-label">Invitar a Field Motion</span>
          </div>
          <div className={`progress-step ${progressStep === 'waiting' ? 'active' : progressStep === 'complete' ? 'completed' : ''}`}>
            <span className="step-number">3</span>
            <span className="step-label">Confirmar registro</span>
          </div>
        </div>
        
        {/* Status del sistema */}
        {awakeActive && (
          <div className="system-status">
            <span className="status-dot active"></span>
            <small>Sistema activo monitoreando tu registro</small>
          </div>
        )}
        
        {popupStatus === 'open' && (
          <div className="popup-status">
            <span className="status-dot open"></span>
            <small>Ventana de Field Motion abierta</small>
          </div>
        )}
        
        {progressStep === 'form' ? (
          <>
            <p className="intro">
              Completa tus datos para recibir una invitación personalizada a Field Motion. 
              Te ayudaremos a completar el proceso de registro de manera más fluida.
            </p>
            
            <form onSubmit={submit} className="form">
              <label>
                Nombre y apellido
                <input 
                  autoComplete="name" 
                  required 
                  minLength={2} 
                  maxLength={120} 
                  value={nombre} 
                  onChange={(e) => {
                    setNombre(e.target.value);
                    setValidationErrors(errors => errors.filter(err => err.field !== 'nombre'));
                  }}
                  placeholder="Tu nombre completo"
                  className={validationErrors.some(e => e.field === 'nombre') ? 'error' : ''}
                />
                {validationErrors.find(e => e.field === 'nombre') && (
                  <span className="field-error">{validationErrors.find(e => e.field === 'nombre')!.message}</span>
                )}
              </label>
              
              <label>
                Correo electrónico
                <input 
                  ref={emailInputRef}
                  type="email" 
                  autoComplete="email" 
                  required 
                  maxLength={254} 
                  value={email} 
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setValidationErrors(errors => errors.filter(err => err.field !== 'email'));
                  }}
                  placeholder="nombre@correo.com"
                  className={validationErrors.some(e => e.field === 'email') ? 'error' : ''}
                />
                {validationErrors.find(e => e.field === 'email') && (
                  <span className="field-error">{validationErrors.find(e => e.field === 'email')!.message}</span>
                )}
              </label>
              
              <label className="trap" aria-hidden="true">
                Website
                <input 
                  tabIndex={-1} 
                  autoComplete="off" 
                  value={website} 
                  onChange={(e) => setWebsite(e.target.value)} 
                />
              </label>
              
              <button 
                disabled={busy} 
                className="primary"
                type="submit"
              >
                {busy ? 'Preparando invitación…' : 'Continuar con mi registro'}
              </button>
              
              <div className="privacy-notice">
                <small>
                  Tus datos se usarán solo para crear tu perfil en Field Motion. 
                  Al continuar, aceptas nuestra <a href="/privacy" target="_blank">Política de Privacidad</a>.
                </small>
              </div>
            </form>
          </>
        ) : (
          <div className="status-panel" aria-live="polite">
            <div className={`status-icon ${progressStep === 'complete' ? 'success' : progressStep === 'waiting' ? 'pending' : 'processing'}`}>
              {progressStep === 'complete' ? '✓' : progressStep === 'waiting' ? '⏳' : '⟳'}
            </div>
            
            <p className="notice">{notice}</p>
            
            {popupBlocked && (
              <div className="popup-warning">
                <p>⚠️ Tu navegador bloqueó la ventana emergente.</p>
                <button 
                  className="secondary"
                  onClick={() => {
                    if (invite?.invite_url) {
                      window.open(enhanceFieldMotionUrl(invite.invite_url, email, nombre), '_blank');
                    }
                  }}
                >
                  Abrir en nueva pestaña manualmente
                </button>
              </div>
            )}
            
            {hasInvite && (
              <>
                <button 
                  className="primary link-button" 
                  onClick={() => { 
                    if (invite?.invite_url) {
                      openEnhancedInvitation(invite.invite_url, email, nombre); 
                      startPolling(invite.external_id); 
                    }
                  }}
                >
                  {popupBlocked ? 'Abrir invitación en nueva pestaña ↗' : 'Abrir invitación oficial de Field Motion ↗'}
                </button>
                
                <div className="required">
                  <strong>Importante:</strong> Field Motion requiere que completes su registro, 
                  verificación de correo y los consentimientos/liberaciones que solicite. 
                  Esta página seguirá abierta y verificará automáticamente cuando completes el proceso.
                  
                  <p style={{ marginTop: '10px', fontSize: '12px' }}>
                    <strong>Novedad:</strong> Tu email se enviará a Field Motion para facilitar el registro.
                  </p>
                </div>
                
                <button 
                  className="secondary" 
                  onClick={() => { 
                    if (invite) void checkStatus(invite.external_id, true); 
                  }}
                  disabled={checking}
                >
                  {checking ? 'Verificando…' : 'Comprobar mi incorporación ahora'}
                </button>
                
                {polling && (
                  <div className="polling-info">
                    <p className="polling">
                      ⚡ Verificación automática activa
                    </p>
                    <small>Sistema monitoreando tu registro en tiempo real</small>
                  </div>
                )}
              </>
            )}
            
            {!hasInvite && !isRoster && (
              <button 
                className="secondary" 
                onClick={() => { 
                  if (invite) void checkStatus(invite.external_id, true); 
                }}
                disabled={checking}
              >
                {checking ? 'Verificando…' : 'Comprobar estado actual'}
              </button>
            )}
            
            {isRoster && (
              <div className="success-panel">
                <h3>¡Registro Exitoso!</h3>
                <p>Ya estás en el roster de Contributors de BYP Solutions.</p>
                <button 
                  className="primary"
                  onClick={() => {
                    localStorage.removeItem(STORAGE_KEY);
                    window.location.href = '/aitrainer/dashboard';
                  }}
                >
                  Ir al Dashboard ↗
                </button>
              </div>
            )}
            
            <button 
              className="text-button" 
              onClick={() => { 
                window.clearInterval(pollRef.current); 
                closePopup(); 
                setInvite(null); 
                setNotice(''); 
                setApiError(null); 
                setPolling(false);
                setProgressStep('form');
                setPopupStatus('unknown');
                localStorage.removeItem(STORAGE_KEY);
                
                if (awakeRef.current) {
                  awakeRef.current.stop();
                  setAwakeActive(false);
                }
              }}
            >
              Volver al inicio
            </button>
          </div>
        )}
        
        {apiError && (
          <div className="error" role="alert">
            <strong>Error:</strong> {apiError.message}
            {apiError.type === 'rate_limit' && (
              <p style={{ marginTop: '8px', fontSize: '12px' }}>
                Esto es por seguridad. Puedes intentar nuevamente en 5 minutos.
              </p>
            )}
          </div>
        )}
      </section>
      
      <footer>
        <p>
          ¿Problemas con el registro? Contacta a <a href="mailto:soporte@bypsolutionsbpo.com">soporte@bypsolutionsbpo.com</a>
        </p>
        <p className="bottom">
          BYP Solutions BPO © {new Date().getFullYear()}. Todos los derechos reservados.
        </p>
      </footer>
    </main>
  );
}