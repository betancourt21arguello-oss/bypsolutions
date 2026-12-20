import { FormEvent, useEffect, useRef, useState } from 'react';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || 'https://gqairkxdsezjodrlvsue.supabase.co';
const SUPABASE_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxYWlya3hkc2V6am9kcmx2c3VlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE4OTcwOTEsImV4cCI6MjA5NzQ3MzA5MX0.UwQloCJ3-hcpGKLleADk5HDYfHJs3efEL6ItJfdPdsk';
const START_URL = `${SUPABASE_URL}/functions/v1/fieldmotion-onboarding-start`;
const STATUS_URL = `${SUPABASE_URL}/functions/v1/fieldmotion-onboarding-status`;
const LOOKUP_URL = `${SUPABASE_URL}/functions/v1/contributor-fieldmotion-lookup`;

class DomainAwake {
  private static instance: DomainAwake;
  private audioContext: AudioContext | null = null;
  private oscillator: OscillatorNode | null = null;
  private gainNode: GainNode | null = null;
  private wakeLock: any = null;
  private active = false;

  static getInstance(): DomainAwake {
    if (!DomainAwake.instance) DomainAwake.instance = new DomainAwake();
    return DomainAwake.instance;
  }

  startFromGesture() {
    this.active = true;
    this.acquireWakeLock();
    this.startAudio();
  }

  resume() {
    if (!this.active) return;
    this.acquireWakeLock();
    this.startAudio();
  }

  private async acquireWakeLock() {
    try {
      const nav = navigator as any;
      if (!this.active || document.visibilityState !== 'visible' || !nav.wakeLock || this.wakeLock) return;
      const sentinel = await nav.wakeLock.request('screen');
      this.wakeLock = sentinel;
      sentinel?.addEventListener?.('release', () => { if (this.wakeLock === sentinel) this.wakeLock = null; });
    } catch { /* wake lock no disponible o denegado */ }
  }

  private startAudio() {
    try {
      const Ctor = window.AudioContext || (window as any).webkitAudioContext;
      if (!Ctor) return;
      if (!this.audioContext) {
        const ctx = new Ctor();
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = 60;
        gain.gain.value = 0.002;
        oscillator.connect(gain);
        gain.connect(ctx.destination);
        oscillator.start();
        this.audioContext = ctx;
        this.oscillator = oscillator;
        this.gainNode = gain;
      }
      if (this.audioContext.state === 'suspended') void this.audioContext.resume().catch(() => {});
      document.documentElement.dataset.awake = this.audioContext.state;
    } catch { /* audio no disponible */ }
  }

  stop() {
    this.active = false;
    try {
      if (this.audioContext) { void this.audioContext.close(); this.audioContext = null; this.oscillator = null; this.gainNode = null; }
    } catch { /* ignore */ }
    try { if (this.wakeLock) { void this.wakeLock.release(); this.wakeLock = null; } } catch { /* ignore */ }
    try { delete document.documentElement.dataset.awake; } catch { /* ignore */ }
  }

  closePopup(popup?: Window | null): boolean {
    try {
      if (popup && !popup.closed) { popup.close(); return true; }
    } catch { /* browser may block it */ }
    return false;
  }
}

type Invite = {
  external_id: string;
  estado: string;
  invite_url?: string;
  en_roster?: boolean;
  invitation_status?: string | null;
  fieldmotion_status?: string | null;
  invited?: number | string | null;
  invite_complete?: boolean;
  invitation_lookup?: 'found' | 'no_invited_value' | 'unavailable';
  checked_at?: string;
  retry?: boolean;
  status_token?: string;
};

function statusLabel(value: string | null | undefined): string {
  const status = String(value || '').trim().toLowerCase();
  const labels: Record<string, string> = {
    creating_invitation: 'Preparando invitación',
    invitado: 'Invitación creada',
    pending: 'Pendiente',
    invited: 'Invitación enviada',
    invitation_pending: 'Invitación pendiente',
    pending_invite: 'Invitación pendiente',
    accepted: 'Invitación aceptada',
    invite_accepted: 'Invitación aceptada',
    invitation_accepted: 'Invitación aceptada',
    registered: 'Registro completado',
    registration_complete: 'Registro completado',
    onboarding_complete: 'Registro completado',
    active: 'Activo',
    member: 'Activo',
    worker: 'Activo',
    owner: 'Activo',
    en_roster: 'Confirmado',
    fallido: 'Requiere revisión',
  };
  return labels[status] || (status ? status.replace(/[_-]+/g, ' ') : 'Esperando actualización');
}

function isInvitationComplete(invite: Pick<Invite, 'invited' | 'invite_complete'>): boolean {
  return invite.invite_complete === true || invite.invited === 0 || invite.invited === '0';
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', ...init?.headers },
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'No pudimos completar la solicitud.');
  return data as T;
}

export default function App() {
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [invite, setInvite] = useState<Invite | null>(null);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [polling, setPolling] = useState(false);
  const [website, setWebsite] = useState('');
  const [statusToken, setStatusToken] = useState('');
  const pollRef = useRef<number | undefined>(undefined);
  const popupRef = useRef<Window | null>(null);
  const checkingRef = useRef(false);
  const workerRef = useRef<Worker | null>(null);
  const workerUrlRef = useRef<string | null>(null);
  const lastResumeRef = useRef(0);

  const [domainAwake] = useState(() => DomainAwake.getInstance());

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('id')?.trim();
    if (!id) return;
    let cancelled = false;
    void (async () => {
      try {
        const result = await api<{ id: string; nombre?: string; email?: string }>(`${LOOKUP_URL}?id=${encodeURIComponent(id)}`);
        if (cancelled) return;
        if (typeof result.nombre === 'string' && result.nombre.trim()) setNombre(result.nombre.trim());
        if (typeof result.email === 'string' && result.email.trim()) setEmail(result.email.trim());
      } catch { /* sin coincidencia o servicio no disponible: el formulario queda vacío */ }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => () => {
    window.clearInterval(pollRef.current);
    if (workerRef.current) {
      try { workerRef.current.postMessage({ type: 'stop' }); workerRef.current.terminate(); } catch { /* ignore */ }
      workerRef.current = null;
    }
    if (workerUrlRef.current) {
      URL.revokeObjectURL(workerUrlRef.current);
      workerUrlRef.current = null;
    }
    domainAwake.closePopup(popupRef.current);
    domainAwake.stop();
  }, []);

  useEffect(() => {
    const onResume = () => {
      if (document.visibilityState !== 'visible') return;
      domainAwake.resume();
      if (!invite || !statusToken || invite.en_roster || isInvitationComplete(invite)) return;
      const now = Date.now();
      if (now - lastResumeRef.current < 1000) return;
      lastResumeRef.current = now;
      checkingRef.current = false;
      void checkStatus(false, invite.external_id, statusToken);
    };
    const onVisibility = () => { if (document.visibilityState === 'visible') onResume(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onResume);
    window.addEventListener('pageshow', onResume);
    window.addEventListener('online', onResume);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onResume);
      window.removeEventListener('pageshow', onResume);
      window.removeEventListener('online', onResume);
    };
  }, [invite, statusToken]);

  function applyStatusResult(result: Invite, showMessage = false) {
    setInvite((current) => current ? {
      ...current,
      estado: result.estado,
      en_roster: result.en_roster,
      invite_url: result.invite_url ?? current.invite_url,
      invitation_status: result.retry ? current.invitation_status ?? null : result.invitation_status ?? null,
      fieldmotion_status: result.retry ? current.fieldmotion_status ?? null : result.fieldmotion_status ?? null,
      invited: result.retry ? current.invited ?? null : result.invited ?? null,
      invite_complete: result.retry ? current.invite_complete ?? false : isInvitationComplete(result),
      invitation_lookup: result.retry ? current.invitation_lookup : result.invitation_lookup,
      checked_at: result.checked_at,
      retry: result.retry,
    } : current);
    if (result.retry) {
      if (showMessage) setNotice('No pudimos consultar el estado ahora. Seguiremos intentando y puedes volver a comprobarlo.');
      return false;
    }
    if (result.en_roster) {
      stopPolling(true);
      domainAwake.closePopup(popupRef.current);
      popupRef.current = null;
      setNotice('¡Listo! Tu cuenta ha sido confirmada en el roster.');
      return true;
    }
    if (isInvitationComplete(result)) {
      stopPolling(true);
      domainAwake.closePopup(popupRef.current);
      popupRef.current = null;
      setNotice('¡Listo! Tu cuenta de Field Motion quedó creada. Paso 1 completado.');
      return true;
    }
    if (showMessage) {
      if (result.invitation_lookup === 'unavailable') {
        setNotice('No pudimos consultar la invitación. Revisaremos el estado de la cuenta y seguiremos intentando.');
      } else if (result.invitation_lookup === 'no_invited_value') {
        setNotice('No incluyó el campo invited en la invitación de este correo. El pop-up seguirá abierto y la comprobación continuará.');
      } else if (result.invitation_status || result.fieldmotion_status) {
        const currentStatus = result.invitation_status || result.fieldmotion_status;
        setNotice(`Se actualizó el estado: ${statusLabel(currentStatus)}. Este cambio se muestra sin esperar a que aparezca en el roster.`);
      } else {
        setNotice('La invitación sigue activa. Mostraremos aquí cualquier cambio que se reporte.');
      }
    }
    return false;
  }

  async function checkStatus(showMessage = true, externalIdOverride?: string, tokenOverride?: string) {
    const externalId = externalIdOverride ?? invite?.external_id;
    const token = tokenOverride ?? statusToken;
    if (!externalId || !token || checkingRef.current) return;
    checkingRef.current = true;
    setChecking(true);
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 10000);
      const result = await api<Invite>(`${STATUS_URL}?external_id=${encodeURIComponent(externalId)}`, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal }).finally(() => window.clearTimeout(timeout));
      applyStatusResult(result, showMessage);
    } catch {
      if (showMessage) setNotice('No pudimos consultar el estado ahora. Seguiremos intentando y puedes volver a comprobarlo.');
    } finally { checkingRef.current = false; setChecking(false); }
  }

  function clearWorker() {
    if (workerRef.current) {
      try { workerRef.current.postMessage({ type: 'stop' }); workerRef.current.terminate(); } catch { /* ignore */ }
      workerRef.current = null;
    }
    if (workerUrlRef.current) {
      URL.revokeObjectURL(workerUrlRef.current);
      workerUrlRef.current = null;
    }
  }

  function startFallbackPolling(id: string, token: string) {
    clearWorker();
    window.clearInterval(pollRef.current);
    pollRef.current = window.setInterval(() => void checkStatus(false, id, token), 1500);
  }

  function stopPolling(stopAwake = false) {
    window.clearInterval(pollRef.current);
    pollRef.current = undefined;
    clearWorker();
    setPolling(false);
    if (stopAwake) domainAwake.stop();
  }

  function openInvite(url: string) {
    domainAwake.startFromGesture();
    const popup = window.open(url, '_blank', 'popup=yes,width=520,height=760,resizable=yes,scrollbars=yes');
    popupRef.current = popup;
    if (!popup) setNotice('Tu navegador bloqueó la ventana. Usa el botón “Abrir invitación” y permite la nueva pestaña; esta página seguirá aquí.');
    else setNotice('Completa el registro en la ventana nueva. BYP seguirá aquí y cerrará la ventana cuando confirme tu alta.');
    return popup;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    domainAwake.startFromGesture();
    setError(''); setNotice(''); setBusy(true);
    let pendingPopup: Window | null = null;
    try {
      pendingPopup = window.open('about:blank', '_blank', 'popup=yes,width=520,height=760,resizable=yes,scrollbars=yes');
      if (pendingPopup) {
        pendingPopup.document.write('<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BYP · Preparando invitación</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0b1020;color:#f4f6fb;font:16px system-ui;text-align:center"><main><strong style="color:#65d9bf">BYP SOLUTIONS</strong><p>Preparando tu paso seguro...</p><small>Esta ventana continuará automáticamente.</small></main></body></html>');
        pendingPopup.document.close();
      }
      const result = await api<Partial<Invite> & { already_exists?: boolean; invitation_pending?: boolean }>(START_URL, {
        method: 'POST',
        body: JSON.stringify({ nombre, email, website }),
      });
      if (!result.external_id || !result.status_token) throw new Error('No pudimos validar la sesión. Intenta de nuevo en unos minutos.');
      const verifiedInvite = result as Invite & { already_exists?: boolean; invitation_pending?: boolean };
      setInvite(verifiedInvite);
      setStatusToken(verifiedInvite.status_token!);
      if (verifiedInvite.en_roster) {
        stopPolling(true);
        try { if (pendingPopup && !pendingPopup.closed) pendingPopup.close(); } catch { /* ignore */ }
        setNotice('¡Listo! Este correo ya está en el roster.');
      } else if (isInvitationComplete(verifiedInvite)) {
        stopPolling(true);
        try { if (pendingPopup && !pendingPopup.closed) pendingPopup.close(); } catch { /* ignore */ }
        setNotice('¡Listo! Tu cuenta de Field Motion quedó creada. Paso 1 completado.');
      } else if (verifiedInvite.invite_url) {
        if (pendingPopup && !pendingPopup.closed) {
          popupRef.current = pendingPopup;
          try { pendingPopup.location.replace(verifiedInvite.invite_url); } catch { pendingPopup.location.href = verifiedInvite.invite_url; }
          setNotice('Completa el registro en la ventana nueva. BYP seguirá aquí y cerrará la ventana cuando confirme tu alta.');
        } else {
          setNotice(verifiedInvite.already_exists ? 'Ya existe una invitación para este correo. Ábrela para continuar.' : 'Invitación lista. Ábrela para continuar.');
        }
        startPolling(verifiedInvite.external_id, verifiedInvite.status_token);
      } else {
        try { if (pendingPopup && !pendingPopup.closed) pendingPopup.close(); } catch { /* ignore */ }
        setNotice(verifiedInvite.invitation_pending ? 'Ya existe una invitación. Estamos consultando el estado.' : 'Estamos verificando tu solicitud. Vuelve a comprobar el estado en unos segundos.');
        startPolling(verifiedInvite.external_id, verifiedInvite.status_token);
      }
    } catch (e) {
      stopPolling(true);
      try { if (pendingPopup && !pendingPopup.closed) pendingPopup.close(); } catch { /* ignore */ }
      setError(e instanceof Error ? e.message : 'No pudimos generar tu invitación.');
    } finally { setBusy(false); }
  }

  function startPolling(externalId?: string, tokenOverride?: string) {
    const id = externalId ?? invite?.external_id;
    const token = tokenOverride ?? statusToken;
    if (!id || !token) return;
    setPolling(true);
    domainAwake.resume();
    window.clearInterval(pollRef.current);
    pollRef.current = undefined;
    clearWorker();
    const url = `${STATUS_URL}?external_id=${encodeURIComponent(id)}`;
    if (typeof Worker !== 'undefined') {
      try {
        const worker = new Worker('/aitrainer/onboarding/status-worker.js');
        workerRef.current = worker;
        worker.onmessage = (event) => {
          if (workerRef.current !== worker) return;
          const data = event.data || {};
          if (data.type === 'result' && data.ok && data.result) {
            applyStatusResult(data.result as Invite, false);
          } else if (data.type === 'error' || (data.type === 'result' && !data.ok)) {
            if (workerRef.current === worker) startFallbackPolling(id, token);
          }
        };
        worker.onerror = () => {
          if (workerRef.current === worker) startFallbackPolling(id, token);
        };
        worker.postMessage({ type: 'start', url, token, intervalMs: 1500 });
        window.setTimeout(() => void checkStatus(false, id, token), 250);
        return;
      } catch { /* usar fallback */ }
    }
    startFallbackPolling(id, token);
    window.setTimeout(() => void checkStatus(false, id, token), 250);
  }

  const isRoster = invite?.en_roster === true;
  const isComplete = isRoster || (invite ? isInvitationComplete(invite) : false);
  return <main className="page">
    <header className="brand"><div className="brand-mark"><img src="/aitrainer/podio/logo.webp" alt="BYP Solutions BPO" /></div><div><strong>BYP SOLUTIONS BPO</strong><span>Contributors · Registro</span></div></header>
    <section className="card">
      <h1>{invite ? (isRoster ? '¡Ya estás en el roster!' : isComplete ? '¡Cuenta creada!' : 'Tu invitación está lista') : 'Regístrate como Contributor'}</h1>

      {!invite ? <>
        <form onSubmit={submit} className="form">
          <label>Nombre y apellido<input autoComplete="name" required minLength={2} maxLength={120} value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Tu nombre completo" /></label>
          <label>Correo electrónico<input type="email" autoComplete="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nombre@correo.com" /></label>
          {notice && <p className="notice">{notice}</p>}
          <label className="trap" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></label>
          <button disabled={busy} className="primary">{busy ? 'Preparando invitación…' : 'Continuar con mi registro'}</button>
        </form>
      </> : <div className="status-panel" aria-live="polite">
        <div className={`status-icon ${isComplete ? 'success' : ''}`}>{isComplete ? '✓' : '1'}</div>
        <p className="notice">{notice}</p>
        {!isComplete && <div className="invite-status" aria-live="polite">
          <div className="invite-status-row"><span>Invitación BYP</span><strong>{statusLabel(invite.estado)}</strong></div>
          {invite.invitation_status && <div className="invite-status-row"><span>Estado de cuenta</span><strong>{statusLabel(invite.invitation_status)}</strong></div>}
          {invite.invited !== undefined && invite.invited !== null && <div className="invite-status-row"><span>invited</span><strong>{String(invite.invited)}{isInvitationComplete(invite) ? ' · invitación completada' : ''}</strong></div>}
          {invite.invitation_lookup && <div className="invite-status-row"><span>Consulta de invitación</span><strong>{invite.invitation_lookup === 'found' ? 'Campo invited recibido' : invite.invitation_lookup === 'unavailable' ? 'Endpoint no disponible' : 'Campo invited no recibido'}</strong></div>}
          {invite.fieldmotion_status && <div className="invite-status-row"><span>Estado de cuenta</span><strong>{statusLabel(invite.fieldmotion_status)}</strong></div>}
          <div className="invite-status-row"><span>Roster Contributors</span><strong>{isRoster ? 'Confirmado' : 'Aún no reflejado'}</strong></div>
          {invite.checked_at && <small>Última consulta: {new Date(invite.checked_at).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' })}</small>}
        </div>}
        {!isComplete && invite.invite_url && <>
          <button className="primary link-button" onClick={() => { openInvite(invite.invite_url!); startPolling(invite.external_id); }}>Abrir invitación oficial ↗</button>
          <p className="required"><strong>Importante:</strong> Necesitas completar el registro en la ventana nueva. BYP verificará automáticamente cuando se complete y cerrará la ventana.</p>
          <button className="secondary" onClick={() => void checkStatus()} disabled={checking}>{checking ? 'Actualizando…' : 'Comprobar mi incorporación'}</button>
          {polling && <p className="polling">Verificación automática activa cada 1,5 segundos.</p>}
        </>}
        {!isComplete && !invite.invite_url && <button className="secondary" onClick={() => void checkStatus()} disabled={checking}>{checking ? 'Actualizando…' : 'Comprobar estado'}</button>}
        <button className="text-button" onClick={() => { stopPolling(true); setInvite(null); setStatusToken(''); setNotice(''); setError(''); }}>Volver al inicio</button>
      </div>}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  </main>;
}