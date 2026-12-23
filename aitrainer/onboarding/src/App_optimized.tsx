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
    // Mejor manejo de errores específicos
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

// Función para guardar estado en localStorage
const STORAGE_KEY = 'byp_onboarding_progress';
function saveProgress(invite: Invite | null, email: string, nombre: string) {
  if (invite) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      invite,
      email,
      nombre,
      timestamp: Date.now()
    }));
  }
}

function loadProgress(): { invite: Invite, email: string, nombre: string } | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return null;
    
    const data = JSON.parse(saved);
    // Validar que no sea demasiado viejo (24 horas)
    if (Date.now() - data.timestamp > 24 * 60 * 60 * 1000) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

export default function AppOptimized() {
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
  
  const pollRef = useRef<number | undefined>(undefined);
  const popupRef = useRef<Window | null>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);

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

  useEffect(() => {
    return () => {
      window.clearInterval(pollRef.current);
      if (popupRef.current && !popupRef.current.closed) popupRef.current.close();
    };
  }, []);

  function closePopup() {
    if (popupRef.current && !popupRef.current.closed) popupRef.current.close();
    popupRef.current = null;
  }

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

  function openInvitation(url: string) {
    let popup: Window | null = null;
    const popupFeatures = 'popup=yes,width=520,height=760,resizable=yes,scrollbars=yes';
    
    // Intentar abrir popup
    try {
      popup = window.open('about:blank', '_blank', popupFeatures);
      if (popup) {
        // Mostrar mensaje de carga amigable
        const loadingHTML = `
          <!doctype html>
          <html lang="es">
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width,initial-scale=1">
              <title>BYP · Preparando invitación</title>
              <style>
                body {
                  margin: 0;
                  min-height: 100vh;
                  display: grid;
                  place-items: center;
                  background: #0b1020;
                  color: #f4f6fb;
                  font: 16px system-ui, -apple-system, sans-serif;
                  text-align: center;
                  line-height: 1.6;
                }
                main {
                  max-width: 400px;
                  padding: 40px 20px;
                }
                .spinner {
                  width: 40px;
                  height: 40px;
                  border: 4px solid rgba(255, 255, 255, 0.1);
                  border-left-color: #65d9bf;
                  border-radius: 50%;
                  animation: spin 1s linear infinite;
                  margin: 0 auto 20px;
                }
                @keyframes spin {
                  to { transform: rotate(360deg); }
                }
              </style>
            </head>
            <body>
              <main>
                <div class="spinner"></div>
                <strong style="color:#65d9bf;font-size:18px;">BYP SOLUTIONS</strong>
                <p style="margin:20px 0;font-size:15px;">Preparando tu paso seguro con Field Motion…</p>
                <small style="opacity:0.8;">Esta ventana se redirigirá automáticamente en unos segundos</small>
              </main>
            </body>
          </html>
        `;
        
        popup.document.write(loadingHTML);
        popup.document.close();
        
        // Redirigir después de un breve delay para mostrar el spinner
        setTimeout(() => {
          try {
            popup!.location.replace(url);
          } catch {
            popup!.location.href = url;
          }
        }, 500);
        
        setPopupBlocked(false);
      }
    } catch {
      popup = null;
      setPopupBlocked(true);
    }
    
    popupRef.current = popup;
    
    if (popup) {
      setNotice('Completa el registro de Field Motion en la ventana nueva. Esta página verificará automáticamente cuando termines.');
    } else {
      setNotice('Tu navegador bloqueó la ventana emergente. Por favor haz clic en el botón "Abrir invitación" y permite la nueva pestaña.');
    }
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
        window.clearInterval(pollRef.current);
        setPolling(false);
        setProgressStep('complete');
        closePopup();
        setNotice('¡Felicitaciones! Ya estás registrado en el roster de Contributors de BYP.');
      } else if (showMessage) {
        if (result.retry) {
          setNotice('Temporalmente no podemos verificar tu estado. Lo intentaremos nuevamente en unos momentos.');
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
    void checkStatus(externalId, false);
    
    // Polling adaptativo: comienza rápido, luego más lento
    pollRef.current = window.setInterval(() => void checkStatus(externalId, false), 7000);
    window.setTimeout(() => void checkStatus(externalId, false), 1000);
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
    
    // Validar antes de enviar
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
        openInvitation(result.invite_url);
        setProgressStep('waiting');
        startPolling(result.external_id);
      } else {
        closePopup();
        setProgressStep('waiting');
        
        if (result.already_exists) {
          setNotice('Ya existe una invitación para este correo. Por favor revisa tu bandeja de entrada o haz clic en "Abrir invitación" para continuar.');
        } else if (result.invitation_pending) {
          setNotice('Ya existe una invitación pendiente. Estamos verificando el estado; si tienes abierto el registro de Field Motion, termínalo y detectaremos tu incorporación.');
          startPolling(result.external_id);
        } else {
          setNotice('Estamos verificando tu solicitud. El estado se actualizará automáticamente en unos segundos.');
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
          <span>Contributors · Registro Optimizado</span>
        </div>
      </header>
      
      <section className="card">
        <h1>
          {progressStep === 'complete' ? '¡Registro Completado!' :
           progressStep === 'waiting' ? 'Confirmando tu registro' :
           progressStep === 'inviting' ? 'Preparando tu invitación' :
           'Regístrate como Contributor'}
        </h1>
        
        {/* Indicador de progreso */}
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
        
        {progressStep === 'form' ? (
          <>
            <p className="intro">
              Completa tus datos para recibir una invitación personalizada a Field Motion, 
              nuestra plataforma de gestión de contributors.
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
                    // Limpiar error de validación al escribir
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
                      window.open(invite.invite_url, '_blank');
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
                      openInvitation(invite.invite_url); 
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
                </div>
                
                <button 
                  className="secondary" 
                  onClick={() => { 
                    if (invite) void checkStatus(invite.external_id); 
                  }}
                  disabled={checking}
                >
                  {checking ? 'Verificando…' : 'Comprobar mi incorporación ahora'}
                </button>
                
                {polling && (
                  <p className="polling">
                    ⚡ Verificación automática activa. Se verificará cada 7 segundos mientras esta página esté abierta.
                  </p>
                )}
              </>
            )}
            
            {!hasInvite && !isRoster && (
              <button 
                className="secondary" 
                onClick={() => { 
                  if (invite) void checkStatus(invite.external_id); 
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
                    // Limpiar localStorage después de éxito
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
                localStorage.removeItem(STORAGE_KEY);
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