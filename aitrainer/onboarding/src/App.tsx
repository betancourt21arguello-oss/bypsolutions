import { FormEvent, useEffect, useRef, useState } from 'react';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || 'https://gqairkxdsezjodrlvsue.supabase.co';
const SUPABASE_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxYWlya3hkc2V6am9kcmx2c3VlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE4OTcwOTEsImV4cCI6MjA5NzQ3MzA5MX0.UwQloCJ3-hcpGKLleADk5HDYfHJs3efEL6ItJfdPdsk';
const START_URL = `${SUPABASE_URL}/functions/v1/fieldmotion-onboarding-start`;
const STATUS_URL = `${SUPABASE_URL}/functions/v1/fieldmotion-onboarding-status`;
const LOOKUP_URL = `${SUPABASE_URL}/functions/v1/contributor-fieldmotion-lookup`;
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
    pending: 'Pendiente en Field Motion',
    invited: 'Invitación enviada',
    invitation_pending: 'Invitación pendiente',
    pending_invite: 'Invitación pendiente',
    accepted: 'Invitación aceptada',
    invite_accepted: 'Invitación aceptada',
    invitation_accepted: 'Invitación aceptada',
    registered: 'Registro completado',
    registration_complete: 'Registro completado',
    onboarding_complete: 'Registro completado',
    active: 'Activo en Contributors',
    member: 'Activo en Contributors',
    worker: 'Activo en Contributors',
    owner: 'Activo en Contributors',
    en_roster: 'Confirmado en Contributors',
    fallido: 'Requiere revisión',
  };
  return labels[status] || (status ? status.replace(/[_-]+/g, ' ') : 'Esperando actualización de Field Motion');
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
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');
  const [statusToken, setStatusToken] = useState('');
  const pollRef = useRef<number | undefined>(undefined);
  const popupRef = useRef<Window | null>(null);
  const checkingRef = useRef(false);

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
    try { if (popupRef.current && !popupRef.current.closed) popupRef.current.close(); } catch { /* popup may be browser-owned */ }
  }, []);

  async function checkStatus(showMessage = true, externalIdOverride?: string, tokenOverride?: string) {
    const externalId = externalIdOverride ?? invite?.external_id;
    const token = tokenOverride ?? statusToken;
    if (!externalId || !token || checkingRef.current) return;
    checkingRef.current = true;
    setChecking(true);
    try {
      const result = await api<Invite>(`${STATUS_URL}?external_id=${encodeURIComponent(externalId)}`, { headers: { Authorization: `Bearer ${token}` } });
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
      if (result.en_roster) {
        window.clearInterval(pollRef.current);
        setPolling(false);
        try { if (popupRef.current && !popupRef.current.closed) popupRef.current.close(); } catch { /* browser may have closed it */ }
        popupRef.current = null;
        setNotice('¡Listo! Field Motion confirmó tu incorporación al roster de Contributors.');
      } else if (isInvitationComplete(result)) {
        try { if (popupRef.current && !popupRef.current.closed) popupRef.current.close(); } catch { /* browser may have closed it */ }
        popupRef.current = null;
        setNotice('Field Motion reporta invited = 0. Cerramos la ventana de invitación; seguimos mostrando el estado hasta que se sincronice el roster.');
      } else if (showMessage && result.invitation_lookup === 'unavailable') {
        setNotice('Field Motion no permitió consultar la invitación. Revisaremos el estado de la cuenta y seguiremos intentando.');
      } else if (showMessage && result.invitation_lookup === 'no_invited_value') {
        setNotice('Field Motion respondió, pero no incluyó el campo invited en la invitación de este correo. El pop-up seguirá abierto y la comprobación continuará.');
      } else if (showMessage && (result.invitation_status || result.fieldmotion_status)) {
        const currentStatus = result.invitation_status || result.fieldmotion_status;
        setNotice(`Field Motion actualizó el estado: ${statusLabel(currentStatus)}. Este cambio se muestra sin esperar a que aparezca en el roster.`);
      } else if (showMessage) {
        setNotice(result.retry ? 'No pudimos consultar el estado ahora. Seguimos intentando.' : 'La invitación sigue activa. Mostraremos aquí cualquier cambio que Field Motion reporte; no es necesario esperar a que aparezca en el roster para ver el estado de la invitación.');
      }
    } catch {
      if (showMessage) setNotice('No pudimos consultar el estado ahora. Seguiremos intentando y puedes volver a comprobarlo.');
    } finally { checkingRef.current = false; setChecking(false); }
  }

  function openInvite(url: string) {
    // Must run from a real user gesture for popup-capable browsers. On phones
    // browsers may turn this into a tab; BYP stays open and polls from here.
    const popup = window.open(url, '_blank', 'popup=yes,width=520,height=760,resizable=yes,scrollbars=yes');
    popupRef.current = popup;
    if (!popup) setNotice('Tu navegador bloqueó la ventana. Usa el botón “Abrir invitación” y permite la nueva pestaña; esta página seguirá aquí.');
    else setNotice('Completa el registro de Field Motion en la ventana nueva. BYP seguirá aquí y cerrará la ventana cuando confirme tu alta en Contributors.');
    return popup;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(''); setNotice(''); setBusy(true);
    let pendingPopup: Window | null = null;
    try {
      // Only open Field Motion after the email owner proves access to this inbox.
      if (verificationRequired) {
        pendingPopup = window.open('about:blank', '_blank', 'popup=yes,width=520,height=760,resizable=yes,scrollbars=yes');
        if (pendingPopup) {
          pendingPopup.document.write('<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BYP · Preparando invitación</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0b1020;color:#f4f6fb;font:16px system-ui;text-align:center"><main><strong style="color:#65d9bf">BYP SOLUTIONS</strong><p>Preparando tu paso seguro con Field Motion…</p><small>Esta ventana continuará automáticamente.</small></main></body></html>');
          pendingPopup.document.close();
        }
      }
      const result = await api<Partial<Invite> & { verification_required?: boolean; message?: string; already_exists?: boolean; invitation_pending?: boolean }>(START_URL, {
        method: 'POST',
        body: JSON.stringify({ nombre, email, website, ...(verificationRequired ? { verification_code: verificationCode } : {}) }),
      });
      if (result.verification_required) {
        setVerificationRequired(true);
        setVerificationCode('');
        setNotice(result.message || 'Si puedes recibir correo en esa dirección, te enviamos un código válido por 10 minutos.');
        return;
      }
      if (!result.external_id || !result.status_token) throw new Error('No pudimos validar la sesión. Solicita un código nuevo e inténtalo otra vez.');
      const verifiedInvite = result as Invite & { already_exists?: boolean; invitation_pending?: boolean };
      setInvite(verifiedInvite);
      setStatusToken(verifiedInvite.status_token!);
      setVerificationRequired(false);
      setVerificationCode('');
      if (verifiedInvite.en_roster) {
        try { if (pendingPopup && !pendingPopup.closed) pendingPopup.close(); } catch { /* ignore */ }
        setNotice('¡Listo! Este correo ya está en el roster de Contributors.');
      } else if (isInvitationComplete(verifiedInvite)) {
        try { if (pendingPopup && !pendingPopup.closed) pendingPopup.close(); } catch { /* ignore */ }
        setNotice('Field Motion reporta invited = 0. Cerramos la ventana de invitación; seguiremos mostrando el estado hasta que se sincronice el roster.');
        startPolling(verifiedInvite.external_id, verifiedInvite.status_token);
      } else if (verifiedInvite.invite_url) {
        if (pendingPopup && !pendingPopup.closed) {
          popupRef.current = pendingPopup;
          try { pendingPopup.location.replace(verifiedInvite.invite_url); } catch { pendingPopup.location.href = verifiedInvite.invite_url; }
          setNotice('Completa el registro de Field Motion en la ventana nueva. BYP seguirá aquí y cerrará la ventana cuando confirme tu alta.');
        } else {
          setNotice(verifiedInvite.already_exists ? 'Ya existe una invitación para este correo. Ábrela para continuar.' : 'Invitación lista. Ábrela para continuar.');
        }
        startPolling(verifiedInvite.external_id, verifiedInvite.status_token);
      } else {
        try { if (pendingPopup && !pendingPopup.closed) pendingPopup.close(); } catch { /* ignore */ }
        setNotice(verifiedInvite.invitation_pending ? 'Ya existe una invitación. Estamos consultando el estado; si tienes abierto el registro de Field Motion, termínalo y BYP detectará la incorporación.' : 'Estamos verificando tu solicitud. Vuelve a comprobar el estado en unos segundos.');
        startPolling(verifiedInvite.external_id, verifiedInvite.status_token);
      }
    } catch (e) {
      try { if (pendingPopup && !pendingPopup.closed) pendingPopup.close(); } catch { /* ignore */ }
      setError(e instanceof Error ? e.message : 'No pudimos generar tu invitación.');
    } finally { setBusy(false); }
  }

  async function resendVerificationCode() {
    setError(''); setNotice(''); setBusy(true);
    try {
      const result = await api<{ verification_required?: boolean; message?: string }>(START_URL, { method: 'POST', body: JSON.stringify({ nombre, email, website }) });
      if (result.verification_required) setNotice(result.message || 'Si puedes recibir correo en esa dirección, enviamos un nuevo código.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos enviar otro código.');
    } finally { setBusy(false); }
  }

  function startPolling(externalId?: string, tokenOverride?: string) {
    const id = externalId ?? invite?.external_id;
    const token = tokenOverride ?? statusToken;
    if (!id || !token) return;
    setPolling(true);
    window.clearInterval(pollRef.current);
    pollRef.current = window.setInterval(() => void checkStatus(false, id, token), 7000);
    window.setTimeout(() => void checkStatus(false, id, token), 250);
  }

  const isRoster = invite?.en_roster === true;
  return <main className="page">
    <header className="brand"><div className="brand-mark"><img src="/aitrainer/podio/logo.webp" alt="BYP Solutions BPO" /></div><div><strong>BYP SOLUTIONS BPO</strong><span>Contributors · Registro</span></div></header>
    <section className="card">
      <h1>{invite ? (isRoster ? '¡Ya estás en el roster!' : 'Tu invitación está lista') : 'Regístrate como Contributor'}</h1>

      {!invite ? <>
        <form onSubmit={submit} className="form">
          <label>Nombre y apellido<input autoComplete="name" required minLength={2} maxLength={120} value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Tu nombre completo" disabled={verificationRequired} /></label>
          <label>Correo electrónico<input type="email" autoComplete="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nombre@correo.com" disabled={verificationRequired} /></label>
          {notice && <p className="notice">{notice}</p>}
          {verificationRequired && <>
            <p className="notice">Revisa el correo que ingresaste e introduce el código de 6 dígitos para abrir tu invitación y consultar su estado.</p>
            <label>Código de verificación<input type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} required value={verificationCode} onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" /></label>
            <div className="verify-actions">
              <button type="button" className="text-button" disabled={busy} onClick={() => void resendVerificationCode()}>Reenviar código</button>
              <button type="button" className="text-button" disabled={busy} onClick={() => { setVerificationRequired(false); setVerificationCode(''); setNotice(''); setError(''); }}>Cambiar correo</button>
            </div>
          </>}
          <label className="trap" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></label>
          <button disabled={busy} className="primary">{busy ? (verificationRequired ? 'Verificando correo…' : 'Enviando código…') : verificationRequired ? 'Verificar y continuar' : 'Continuar con mi registro'}</button>
        </form>
      </> : <div className="status-panel" aria-live="polite">
        <div className={`status-icon ${isRoster ? 'success' : ''}`}>{isRoster ? '✓' : '1'}</div>
        <p className="notice">{notice}</p>
        {!isRoster && <div className="invite-status" aria-live="polite">
          <div className="invite-status-row"><span>Invitación BYP</span><strong>{statusLabel(invite.estado)}</strong></div>
          {invite.invitation_status && <div className="invite-status-row"><span>Invitación Field Motion</span><strong>{statusLabel(invite.invitation_status)}</strong></div>}
          {invite.invited !== undefined && invite.invited !== null && <div className="invite-status-row"><span>invited</span><strong>{String(invite.invited)}{isInvitationComplete(invite) ? ' · invitación completada' : ''}</strong></div>}
          {invite.invitation_lookup && <div className="invite-status-row"><span>Consulta de invitación</span><strong>{invite.invitation_lookup === 'found' ? 'Campo invited recibido' : invite.invitation_lookup === 'unavailable' ? 'Endpoint no disponible' : 'Campo invited no recibido'}</strong></div>}
          {invite.fieldmotion_status && <div className="invite-status-row"><span>Cuenta Field Motion</span><strong>{statusLabel(invite.fieldmotion_status)}</strong></div>}
          <div className="invite-status-row"><span>Roster Contributors</span><strong>{isRoster ? 'Confirmado' : 'Aún no reflejado'}</strong></div>
          {invite.checked_at && <small>Última consulta: {new Date(invite.checked_at).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' })}</small>}
        </div>}
        {!isRoster && invite.invite_url && <>
          <button className="primary link-button" onClick={() => { openInvite(invite.invite_url!); startPolling(invite.external_id); }}>Abrir invitación oficial de Field Motion ↗</button>
          <p className="required"><strong>Importante:</strong> Field Motion requiere que completes su registro, verificación de correo y los consentimientos/liberaciones que solicite. BYP mostrará los cambios de estado de la invitación sin esperar a que aparezcas en el roster. La ventana externa se cerrará cuando se confirme el alta final.</p>
          <button className="secondary" onClick={() => void checkStatus()} disabled={checking}>{checking ? 'Actualizando…' : 'Actualizar estado de invitación'}</button>
          {polling && <p className="polling">Comprobación automática activa cada 7 segundos mientras esta página permanezca abierta.</p>}
        </>}
        {!isRoster && !invite.invite_url && <button className="secondary" onClick={() => void checkStatus()} disabled={checking}>{checking ? 'Actualizando…' : 'Actualizar estado de invitación'}</button>}
        <button className="text-button" onClick={() => { window.clearInterval(pollRef.current); setInvite(null); setStatusToken(''); setVerificationRequired(false); setVerificationCode(''); setNotice(''); setError(''); }}>Volver al inicio</button>
      </div>}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  </main>;
}
