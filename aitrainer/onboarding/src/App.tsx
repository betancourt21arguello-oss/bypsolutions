import { FormEvent, useEffect, useRef, useState } from 'react';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || 'https://gqairkxdsezjodrlvsue.supabase.co';
const SUPABASE_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxYWlya3hkc2V6am9kcmx2c3VlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE4OTcwOTEsImV4cCI6MjA5NzQ3MzA5MX0.UwQloCJ3-hcpGKLleADk5HDYfHJs3efEL6ItJfdPdsk';
const START_URL = `${SUPABASE_URL}/functions/v1/fieldmotion-onboarding-start`;
const STATUS_URL = `${SUPABASE_URL}/functions/v1/fieldmotion-onboarding-status`;
type Invite = { external_id: string; estado: string; invite_url?: string; en_roster?: boolean };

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
  const pollRef = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearInterval(pollRef.current), []);

  async function checkStatus(showMessage = true) {
    if (!invite) return;
    setChecking(true);
    try {
      const result = await api<Invite & { fieldmotion_status?: string; retry?: boolean }>(`${STATUS_URL}?external_id=${encodeURIComponent(invite.external_id)}`);
      setInvite((current) => current ? { ...current, estado: result.estado, en_roster: result.en_roster } : current);
      if (result.en_roster) {
        window.clearInterval(pollRef.current);
        setPolling(false);
        setNotice('Field Motion confirmó tu incorporación al roster de Contributors.');
      } else if (showMessage) {
        setNotice(result.retry ? 'No pudimos consultar el estado ahora. Intenta de nuevo en un momento.' : 'Aún aparece pendiente en Field Motion. Termina los pasos allí y vuelve a comprobarlo.');
      }
    } catch {
      if (showMessage) setNotice('No pudimos consultar el estado ahora. Tu invitación sigue disponible; puedes verificarlo más tarde.');
    } finally { setChecking(false); }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(''); setNotice(''); setBusy(true);
    try {
      const result = await api<Invite>(START_URL, { method: 'POST', body: JSON.stringify({ nombre, email, website }) });
      setInvite(result);
      if (result.en_roster) setNotice('Este correo ya está en el roster de Contributors.');
      else if (result.invite_url) setNotice('Invitación individual lista. Ábrela y completa el registro requerido por Field Motion.');
      else setNotice('Estamos verificando el estado de tu solicitud. Vuelve a comprobarlo en unos segundos.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos generar tu invitación.');
    } finally { setBusy(false); }
  }

  function startPolling() {
    if (!invite || invite.en_roster) return;
    setPolling(true);
    void checkStatus(false);
    window.clearInterval(pollRef.current);
    pollRef.current = window.setInterval(() => void checkStatus(false), 30000);
  }

  const isRoster = invite?.en_roster === true;
  return <main className="page">
    <header className="brand"><div className="brand-mark">BYP</div><div><strong>BY PRO SOLUTIONS</strong><span>Contributors · Registro</span></div></header>
    <section className="card">
      <div className="eyebrow">UN SOLO REGISTRO</div>
      <h1>{invite ? (isRoster ? '¡Ya estás en el roster!' : 'Tu invitación está lista') : 'Regístrate como Contributor'}</h1>
      <p className="intro">Completa este paso para iniciar tu incorporación al roster de Contributors de BYP.</p>

      {!invite ? <>
        <form onSubmit={submit} className="form">
          <label>Nombre y apellido<input autoComplete="name" required minLength={2} maxLength={120} value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Tu nombre completo" /></label>
          <label>Correo electrónico<input type="email" autoComplete="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nombre@correo.com" /></label>
          <label className="trap" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></label>
          <button disabled={busy} className="primary">{busy ? 'Preparando invitación…' : 'Continuar con mi registro'}</button>
        </form>
        <p className="privacy">Usaremos tu nombre y correo para gestionar esta invitación y asociar tu incorporación. No pedimos datos de pago ni de envío en este paso.</p>
      </> : <div className="status-panel" aria-live="polite">
        <div className={`status-icon ${isRoster ? 'success' : ''}`}>{isRoster ? '✓' : '1'}</div>
        <p className="notice">{notice}</p>
        {!isRoster && invite.invite_url && <>
          <a className="primary link-button" href={invite.invite_url} target="_blank" rel="noopener noreferrer">Abrir invitación oficial de Field Motion ↗</a>
          <p className="required"><strong>Importante:</strong> Field Motion requiere que completes su registro, verificación de correo y los consentimientos/liberaciones que solicite. BYP no puede aceptar esos términos por ti. Al terminar, vuelve a esta página para comprobar tu estado.</p>
          <button className="secondary" onClick={() => { startPolling(); }} disabled={checking}>{checking ? 'Verificando…' : 'Ya terminé; comprobar mi incorporación'}</button>
          {polling && <p className="polling">Comprobación automática activa cada 30 segundos mientras esta página permanezca abierta.</p>}
        </>}
        {!isRoster && !invite.invite_url && <button className="secondary" onClick={() => void checkStatus()} disabled={checking}>{checking ? 'Verificando…' : 'Comprobar estado'}</button>}
        <button className="text-button" onClick={() => { window.clearInterval(pollRef.current); setInvite(null); setNotice(''); setError(''); }}>Volver al inicio</button>
      </div>}
      {error && <p className="error" role="alert">{error}</p>}
      <footer>El alta en el roster solo se confirma cuando Field Motion lo reporta como miembro. La invitación por sí sola no completa el registro.</footer>
    </section>
    <p className="bottom">BY PRO SOLUTIONS · Soporte: <a href="mailto:contacto@bypsolutionsbpo.com">contacto@bypsolutionsbpo.com</a></p>
  </main>;
}
