import { useEffect, useState, type ReactNode } from 'react';
import { Check, Eye, KeyRound, Loader2, X } from 'lucide-react';
import {
  activarTier,
  crearCuentaMinutePortal,
  fetchClaveAgente,
  fetchMinuteOrgs,
  registrarMinute,
  TIER_LABEL,
  validarCodigoEquipo,
  type MinuteOrg,
  type MisLead,
} from '../../lib/comodatoPool';
import { nombreVisible } from '../../lib/nombre';
import { showToast } from '../../lib/empowerlinkActions';
import './pool.css';

const CODIGO_RE = /^[0-9A-F]{4}-[0-9A-F]{4}$/;

function formatCodigo(raw: string): string {
  const limpio = raw.toUpperCase().replace(/[^0-9A-F]/g, '');
  return limpio.length > 4 ? `${limpio.slice(0, 4)}-${limpio.slice(4)}` : limpio;
}

function Overlay({ titulo, children, onClose }: { titulo: string; children: ReactNode; onClose: () => void }) {
  return (
    <div className="pool-modal-backdrop" role="dialog" aria-modal="true" aria-label={titulo}>
      <div className="pool-modal">
        <div className="pool-modal-head">
          <h4>{titulo}</h4>
          <button type="button" className="pool-modal-close" onClick={onClose} aria-label="Cerrar">
            <X />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

interface CrearMinuteProps {
  lead: MisLead;
  onClose: () => void;
  onDone: () => void;
}

/** Modal "Ya tiene headmount": crea la cuenta de Minute con los datos del formulario. */
export function CrearMinuteModal({ lead, onClose, onDone }: CrearMinuteProps) {
  const [orgs, setOrgs] = useState<MinuteOrg[]>([]);
  const [org, setOrg] = useState('');
  const [clave, setClave] = useState('');
  const [verClave, setVerClave] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [codigo, setCodigo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [creada, setCreada] = useState<{ email: string; password: string } | null>(null);
  const esCompra = lead.headmount_choice === 'comprar' && !lead.activado_at;

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const [listaOrgs, claveAgente] = await Promise.all([fetchMinuteOrgs(), fetchClaveAgente(lead.id)]);
        if (!vivo) return;
        setOrgs(listaOrgs);
        setOrg(listaOrgs[0]?.org ?? '');
        setClave(claveAgente);
      } catch (e) {
        if (vivo) setError(e instanceof Error ? e.message : 'No se pudieron cargar los datos');
      } finally {
        if (vivo) setCargando(false);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [lead.id]);

  async function crear() {
    setError('');
    if (!org) return setError('Elige la organización de Minute.');
    if (!clave) return setError('El agente no tiene contraseña registrada.');
    if (esCompra && codigo && !CODIGO_RE.test(codigo)) return setError('El código debe tener 8 caracteres (XXXX-XXXX).');
    setBusy(true);
    try {
      const cuenta = await crearCuentaMinutePortal(lead.email, clave, org);
      await registrarMinute(lead.id, cuenta.email, cuenta.password, org);
      setCreada(cuenta);
      if (esCompra && codigo) {
        try {
          await validarCodigoEquipo(lead.id, codigo);
          showToast('Código del headmount validado', 'success');
        } catch (e) {
          showToast(e instanceof Error ? e.message : 'No se pudo validar el código', 'error');
        }
      }
      showToast('Cuenta de Minute creada', 'success');
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo crear la cuenta de Minute');
    } finally {
      setBusy(false);
    }
  }

  if (creada) {
    return (
      <Overlay titulo="Cuenta de Minute creada" onClose={onClose}>
        <div className="pool-modal-stack">
          <div className="pool-alert success" style={{ marginBottom: 0 }}>
            <Check />
            <span>Exitoso. La cuenta quedó guardada en el perfil del agente.</span>
          </div>
          <div className="pool-creds" style={{ marginTop: 0 }}>
            <div className="pool-cred-row">
              <div>
                <span className="pool-cred-label">Correo</span>
                <div className="pool-cred-value">{creada.email}</div>
              </div>
            </div>
            <div className="pool-cred-row">
              <div>
                <span className="pool-cred-label">Clave</span>
                <div className="pool-cred-value">{creada.password}</div>
              </div>
            </div>
          </div>
          <p className="pool-hint">Ahora puedes activar al agente y asignarle su tier.</p>
        </div>
      </Overlay>
    );
  }

  return (
    <Overlay titulo="Crear cuenta de Minute" onClose={onClose}>
      <p className="pool-hint">
        Normalmente no hace falta crearla aquí: al aprobar, la cuenta se crea sola con la clave que el agente escribió
        en su registro y la organización de su camino. Usa este modal solo si ese paso falló.
      </p>
      {cargando ? (
        <p className="pool-muted">Cargando datos del formulario...</p>
      ) : (
        <div className="pool-modal-stack">
          <label className="pool-field">
            <span>Correo electrónico</span>
            <input className="pool-input" value={lead.email} readOnly disabled />
          </label>

          <label className="pool-field">
            <span>Contraseña</span>
            <div className="pool-actions-row">
              <input
                className="pool-input"
                style={{ flex: 1 }}
                type={verClave ? 'text' : 'password'}
                value={clave}
                readOnly={Boolean(clave)}
                onChange={(e) => setClave(e.target.value)}
                autoComplete="off"
              />
              <button
                type="button"
                className="pool-btn ghost"
                onClick={() => setVerClave((v) => !v)}
                aria-label={verClave ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              >
                <Eye /> {verClave ? 'Ocultar' : 'Ver'}
              </button>
            </div>
          </label>

          <label className="pool-field">
            <span>Código de organización</span>
            <select className="pool-select" value={org} onChange={(e) => setOrg(e.target.value)} disabled={busy}>
              {orgs.length === 0 && <option value="">Sin organizaciones configuradas</option>}
              {orgs.map((o) => (
                <option key={o.org} value={o.org}>
                  {o.titulo || o.org}
                </option>
              ))}
            </select>
          </label>

          {esCompra && (
            <label className="pool-field">
              <span>Código impreso en el headmount (opcional ahora; puedes validarlo después)</span>
              <input
                className="pool-input pool-input-mono"
                value={codigo}
                placeholder="XXXX-XXXX"
                maxLength={9}
                onChange={(e) => setCodigo(formatCodigo(e.target.value))}
                disabled={busy}
              />
            </label>
          )}

          {error && <p className="pool-error-text">{error}</p>}

          <div className="pool-modal-actions">
            <button type="button" className="pool-btn primary" disabled={busy || !org} onClick={() => void crear()}>
              {busy ? <Loader2 className="animate-spin" /> : <KeyRound />}
              {busy ? 'Creando cuenta...' : 'Crear cuenta de Minute'}
            </button>
            <button type="button" className="pool-btn ghost" onClick={onClose} disabled={busy}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </Overlay>
  );
}

interface ActivarProps {
  lead: MisLead;
  onClose: () => void;
  onDone: () => void;
}

/** Último paso del onboarding: asigna el tier y pasa al agente a "Mi equipo". */
export function ActivarModal({ lead, onClose, onDone }: ActivarProps) {
  const [tier, setTier] = useState<number>(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function confirmar() {
    setError('');
    setBusy(true);
    try {
      await activarTier(lead.id, tier);
      showToast(`${nombreVisible(lead.nombre)} activado en ${TIER_LABEL[tier]}`, 'success');
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo activar al agente');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Overlay titulo="Activar agente" onClose={onClose}>
      <div className="pool-modal-stack">
        <p className="pool-muted">
          Elige el tier de <strong style={{ color: 'var(--text)' }}>{nombreVisible(lead.nombre)}</strong>. Al activarlo pasa a Mi equipo.
        </p>
        <div className="pool-radio-list">
          {[0, 1, 2, 3].map((t) => (
            <label key={t} className={`pool-radio-card ${tier === t ? 'selected' : ''}`}>
              <input type="radio" checked={tier === t} onChange={() => setTier(t)} disabled={busy} />
              {TIER_LABEL[t]}
            </label>
          ))}
        </div>
        {error && <p className="pool-error-text">{error}</p>}
        <div className="pool-modal-actions">
          <button type="button" className="pool-btn primary" disabled={busy} onClick={() => void confirmar()}>
            {busy ? <Loader2 className="animate-spin" /> : <Check />}
            {busy ? 'Activando...' : 'Activar y pasar a Mi equipo'}
          </button>
          <button type="button" className="pool-btn ghost" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
        </div>
      </div>
    </Overlay>
  );
}
