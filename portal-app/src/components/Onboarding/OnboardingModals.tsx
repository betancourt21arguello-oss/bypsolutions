import { useEffect, useState, type ReactNode } from 'react';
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
import { showToast } from '../../lib/empowerlinkActions';

const CODIGO_RE = /^[0-9A-F]{4}-[0-9A-F]{4}$/;

function formatCodigo(raw: string): string {
  const limpio = raw.toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 8);
  return limpio.length > 4 ? `${limpio.slice(0, 4)}-${limpio.slice(4)}` : limpio;
}

function Overlay({ titulo, children, onClose }: { titulo: string; children: ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" role="dialog" aria-modal="true">
      <div className="glass panel w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h4 className="text-lg font-bold text-[#172033]">{titulo}</h4>
          <button type="button" className="btn btn-ghost !px-3 !py-1 text-sm" onClick={onClose}>
            Cerrar
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const campo = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm';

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
        <div className="space-y-3 text-sm">
          <p className="text-emerald-700 font-semibold">Exitoso. La cuenta quedó guardada en el perfil del agente.</p>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs text-slate-500">Correo</p>
            <p className="font-mono break-all">{creada.email}</p>
            <p className="text-xs text-slate-500 mt-2">Clave</p>
            <p className="font-mono break-all">{creada.password}</p>
          </div>
          <p className="text-xs text-slate-500">
            Ahora puedes activar al agente y asignarle su tier.
          </p>
        </div>
      </Overlay>
    );
  }

  return (
    <Overlay titulo="Crear cuenta de Minute" onClose={onClose}>
      {cargando ? (
        <p className="text-sm text-slate-500">Cargando datos del formulario.</p>
      ) : (
        <div className="space-y-3">
          <label className="block text-sm">
            <span className="text-xs font-semibold text-slate-500">Correo electrónico</span>
            <input className={campo} value={lead.email} readOnly disabled />
          </label>

          <label className="block text-sm">
            <span className="text-xs font-semibold text-slate-500">Contraseña</span>
            <div className="flex gap-2">
              <input
                className={campo}
                type={verClave ? 'text' : 'password'}
                value={clave}
                readOnly={Boolean(clave)}
                onChange={(e) => setClave(e.target.value)}
                autoComplete="off"
              />
              <button type="button" className="btn btn-ghost !px-3 !py-1 text-xs shrink-0" onClick={() => setVerClave((v) => !v)}>
                {verClave ? 'Ocultar' : 'Ver'}
              </button>
            </div>
          </label>

          <label className="block text-sm">
            <span className="text-xs font-semibold text-slate-500">Código de organización</span>
            <select className={campo} value={org} onChange={(e) => setOrg(e.target.value)} disabled={busy}>
              {orgs.length === 0 && <option value="">Sin organizaciones configuradas</option>}
              {orgs.map((o) => (
                <option key={o.org} value={o.org}>
                  {o.titulo || o.org}
                </option>
              ))}
            </select>
          </label>

          {esCompra && (
            <label className="block text-sm">
              <span className="text-xs font-semibold text-slate-500">
                Código impreso en el headmount (opcional ahora; puedes validarlo después)
              </span>
              <input
                className={campo}
                value={codigo}
                placeholder="XXXX-XXXX"
                maxLength={9}
                onChange={(e) => setCodigo(formatCodigo(e.target.value))}
                disabled={busy}
              />
            </label>
          )}

          {error && <p className="text-sm text-rose-700">{error}</p>}

          <div className="flex gap-2 pt-1">
            <button type="button" className="btn btn-primary !px-4 !py-2 text-sm" disabled={busy || !org} onClick={crear}>
              {busy ? 'Creando cuenta.' : 'Crear cuenta de Minute'}
            </button>
            <button type="button" className="btn btn-ghost !px-4 !py-2 text-sm" onClick={onClose} disabled={busy}>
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
      showToast(`${lead.nombre} activado en ${TIER_LABEL[tier]}`, 'success');
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo activar al agente');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Overlay titulo="Activar agente" onClose={onClose}>
      <div className="space-y-3">
        <p className="text-sm text-slate-600">
          Elige el tier de <strong>{lead.nombre}</strong>. Al activarlo pasa a Mi equipo.
        </p>
        <div className="grid grid-cols-1 gap-2">
          {[0, 1, 2, 3].map((t) => (
            <label
              key={t}
              className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-sm cursor-pointer ${
                tier === t ? 'border-sky-400 bg-sky-50' : 'border-slate-200 bg-white'
              }`}
            >
              <input type="radio" checked={tier === t} onChange={() => setTier(t)} disabled={busy} />
              {TIER_LABEL[t]}
            </label>
          ))}
        </div>
        {error && <p className="text-sm text-rose-700">{error}</p>}
        <div className="flex gap-2 pt-1">
          <button type="button" className="btn btn-primary !px-4 !py-2 text-sm" disabled={busy} onClick={confirmar}>
            {busy ? 'Activando.' : 'Activar y pasar a Mi equipo'}
          </button>
          <button type="button" className="btn btn-ghost !px-4 !py-2 text-sm" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
        </div>
      </div>
    </Overlay>
  );
}
