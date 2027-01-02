import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ChangeEvent, ComponentType, ReactNode } from 'react';
import {
  AlertCircle,
  Clock,
  KeyRound,
  Loader2,
  MessageCircle,
  PackageCheck,
  RefreshCw,
  Trash2,
  Truck,
  UserCheck,
  Users,
} from 'lucide-react';
import { useSupabaseAuth } from '../../hooks/useSupabaseAuth';
import { inicialesNombre, nombreVisible } from '../../lib/nombre';
import {
  HEADMOUNT_BADGE,
  SHIPPING_COMODATO_LABEL,
  TIER_LABEL,
  aprobarCompra,
  aprobarComodato,
  descartarComodato,
  fetchComodatoPool,
  fetchMisLeads,
  fetchPagosEquipo,
  leerCredencialesMinute,
  tomarComodato,
  whatsappUrl,
  validarCodigoEquipo,
  type ComodatoLead,
  type DatosEntregaComodato,
  type MisLead,
  type ShippingModeComodato,
} from '../../lib/comodatoPool';
import { showToast } from '../../lib/empowerlinkActions';
import { ActivarModal, CrearMinuteModal } from './OnboardingModals';
import './pool.css';

type Vista = 'pool' | 'onboarding' | 'equipo' | 'descartados';

const ROLES_ADMIN = ['admin', 'super_admin', 'director', 'gerente'];

const VISTAS: { id: Vista; label: string; Icono: ComponentType<{ className?: string }> }[] = [
  { id: 'pool', label: 'Pool', Icono: Users },
  { id: 'onboarding', label: 'En onboarding', Icono: Clock },
  { id: 'equipo', label: 'Mi equipo', Icono: UserCheck },
  { id: 'descartados', label: 'Descartados', Icono: Trash2 },
];

function fechaCorta(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('es-VE', { day: '2-digit', month: 'short', year: 'numeric' });
}

function datosIniciales(l: { nombre: string; cedula: string; telefono: string; oficina: ComodatoLead['oficina'] }): DatosEntregaComodato {
  return {
    nombre: l.nombre,
    cedula: l.cedula,
    telefono: l.telefono,
    direccion: '',
    estado: '',
    municipio: '',
    parroquia: '',
    oficina_zoom: l.oficina?.oficina ?? '',
  };
}

function BadgeHeadmount({ choice }: { choice: string | null }) {
  const b = choice ? HEADMOUNT_BADGE[choice] : null;
  if (!b) return null;
  return <span className={`${b.className} text-xs`}>{b.label}</span>;
}

function EstadoVacio({ icono, titulo, texto }: { icono: ReactNode; titulo: string; texto: string }) {
  return (
    <div className="pool-empty">
      <div className="pool-empty-icon">{icono}</div>
      <b>{titulo}</b>
      <p>{texto}</p>
    </div>
  );
}

interface CabeceraLeadProps {
  nombre: string;
  cedula?: string;
  telefono?: string;
  entorno?: string;
  fecha?: string | null;
  headmountChoice?: string | null;
  oficina?: ComodatoLead['oficina'];
  extraTags?: ReactNode;
}

function CabeceraLead({ nombre, cedula, telefono, entorno, fecha, headmountChoice, oficina, extraTags }: CabeceraLeadProps) {
  const vis = nombreVisible(nombre);
  const partes = [
    cedula ? `C.I. ${cedula}` : null,
    entorno || null,
    fecha ? `Solicitud del ${fecha}` : null,
  ].filter(Boolean);

  return (
    <div className="pool-card-head">
      <div className="av2 a">{inicialesNombre(nombre) || '??'}</div>
      <div className="pool-card-main">
        <div className="pool-card-title-row">
          <b className="pool-card-name">{vis || 'Sin nombre'}</b>
        </div>
        {partes.length > 0 && <p className="pool-card-meta">{partes.join(' · ')}</p>}
        {(headmountChoice || extraTags) && (
          <div className="pool-card-tags">
            <BadgeHeadmount choice={headmountChoice ?? null} />
            {extraTags}
          </div>
        )}
        {oficina?.oficina && (
          <p className="pool-card-detail">
            Oficina de retiro: {oficina.oficina}
            {oficina.ciudad ? ` · ${oficina.ciudad}` : ''}
          </p>
        )}
      </div>
      {telefono && (
        <div className="pool-card-side">
          <a
            href={whatsappUrl(telefono)}
            target="_blank"
            rel="noopener noreferrer"
            className="pool-wa-btn"
            title={`Escribir por WhatsApp a ${vis || telefono}`}
            aria-label={`WhatsApp a ${vis || telefono}`}
          >
            <MessageCircle /> WhatsApp · {telefono}
          </a>
        </div>
      )}
    </div>
  );
}

interface EnvioFormProps {
  lead: { nombre: string; cedula: string; telefono: string; oficina: ComodatoLead['oficina'] };
  busy: boolean;
  onConfirm: (shipping: ShippingModeComodato, envio: DatosEntregaComodato) => void;
  onCancel: () => void;
}

function EnvioForm({ lead, busy, onConfirm, onCancel }: EnvioFormProps) {
  const [shipping, setShipping] = useState<ShippingModeComodato>('cobro_destino');
  const [envio, setEnvio] = useState<DatosEntregaComodato>(() => datosIniciales(lead));
  const [error, setError] = useState('');

  const set = (campo: keyof DatosEntregaComodato) => (e: ChangeEvent<HTMLInputElement>) =>
    setEnvio((prev) => ({ ...prev, [campo]: e.target.value }));

  function confirmar() {
    const faltan = (['telefono', 'direccion', 'estado'] as const).filter((c) => !envio[c].trim());
    if (faltan.length) {
      setError('Completa teléfono, dirección y estado para enviar el headmount.');
      return;
    }
    setError('');
    onConfirm(shipping, envio);
  }

  return (
    <div className="pool-subpanel accent">
      <p className="pool-subpanel-title">
        <Truck /> ¿Cómo se envía el headmount?
      </p>
      <div className="pool-radio-list">
        {(Object.keys(SHIPPING_COMODATO_LABEL) as ShippingModeComodato[]).map((m) => (
          <label key={m} className={`pool-radio-card ${shipping === m ? 'selected' : ''}`}>
            <input type="radio" checked={shipping === m} onChange={() => setShipping(m)} disabled={busy} />
            {SHIPPING_COMODATO_LABEL[m]}
          </label>
        ))}
      </div>

      <p className="pool-hint" style={{ marginTop: 12, marginBottom: 8 }}>
        Datos de entrega (confírmalos por WhatsApp)
      </p>
      <div className="pool-grid-2">
        <input className="pool-input" placeholder="Nombre" aria-label="Nombre" value={envio.nombre} onChange={set('nombre')} disabled={busy} />
        <input className="pool-input" placeholder="Cédula" aria-label="Cédula" value={envio.cedula} onChange={set('cedula')} disabled={busy} />
        <input className="pool-input" placeholder="Teléfono (obligatorio)" aria-label="Teléfono" value={envio.telefono} onChange={set('telefono')} disabled={busy} />
        <input className="pool-input" placeholder="Estado (obligatorio)" aria-label="Estado" value={envio.estado} onChange={set('estado')} disabled={busy} />
        <input className="pool-input" placeholder="Municipio" aria-label="Municipio" value={envio.municipio} onChange={set('municipio')} disabled={busy} />
        <input className="pool-input" placeholder="Parroquia" aria-label="Parroquia" value={envio.parroquia} onChange={set('parroquia')} disabled={busy} />
        <input className="pool-input pool-span-2" placeholder="Dirección de entrega (obligatorio)" aria-label="Dirección de entrega" value={envio.direccion} onChange={set('direccion')} disabled={busy} />
        <input className="pool-input pool-span-2" placeholder="Oficina de retiro (ZOOM)" aria-label="Oficina de retiro" value={envio.oficina_zoom} onChange={set('oficina_zoom')} disabled={busy} />
      </div>

      {error && <p className="pool-error-text">{error}</p>}

      <div className="pool-actions-row" style={{ marginTop: 12 }}>
        <button type="button" className="pool-btn primary" disabled={busy} onClick={confirmar}>
          {busy ? <Loader2 className="animate-spin" /> : <PackageCheck />}
          {busy ? 'Guardando...' : 'Confirmar activación'}
        </button>
        <button type="button" className="pool-btn ghost" onClick={onCancel} disabled={busy}>
          Cancelar
        </button>
      </div>
    </div>
  );
}

function CodigoInline({ lead, onDone }: { lead: MisLead; onDone: () => void }) {
  const [codigo, setCodigo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function validar() {
    setError('');
    setBusy(true);
    try {
      await validarCodigoEquipo(lead.id, codigo);
      showToast('Código del headmount validado', 'success');
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo validar el código');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pool-subpanel">
      <p className="pool-subpanel-title">
        <KeyRound /> Código impreso en el headmount comprado
      </p>
      <div className="pool-actions-row">
        <input
          className="pool-input pool-input-mono"
          style={{ flex: '0 1 180px' }}
          placeholder="XXXX-XXXX"
          aria-label="Código del headmount"
          maxLength={9}
          value={codigo}
          onChange={(e) => setCodigo(e.target.value.toUpperCase())}
          disabled={busy}
        />
        <button type="button" className="pool-btn primary" disabled={busy || codigo.length < 9} onClick={validar}>
          {busy ? <Loader2 className="animate-spin" /> : <KeyRound />}
          {busy ? 'Validando...' : 'Validar código'}
        </button>
      </div>
      {error && <p className="pool-error-text">{error}</p>}
    </div>
  );
}

function CredencialesInline({ leadId }: { leadId: string }) {
  const [datos, setDatos] = useState<{ email: string | null; password: string | null } | null>(null);
  const [cargando, setCargando] = useState(false);

  async function ver() {
    setCargando(true);
    try {
      setDatos(await leerCredencialesMinute(leadId));
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'No se pudieron leer las credenciales', 'error');
    } finally {
      setCargando(false);
    }
  }

  async function copiar(valor: string | null) {
    if (!valor) return;
    try {
      await navigator.clipboard.writeText(valor);
      showToast('Copiado al portapapeles', 'success');
    } catch {
      showToast('No se pudo copiar', 'error');
    }
  }

  if (!datos) {
    return (
      <button type="button" className="pool-btn ghost" onClick={ver} disabled={cargando}>
        {cargando ? <Loader2 className="animate-spin" /> : <KeyRound />}
        {cargando ? 'Leyendo...' : 'Ver credenciales de Minute'}
      </button>
    );
  }
  return (
    <div className="pool-creds">
      <div className="pool-cred-row">
        <div>
          <span className="pool-cred-label">Correo</span>
          <div className="pool-cred-value">{datos.email ?? '—'}</div>
        </div>
        {datos.email && (
          <button type="button" className="pool-copy-btn" onClick={() => void copiar(datos.email)}>
            Copiar
          </button>
        )}
      </div>
      <div className="pool-cred-row">
        <div>
          <span className="pool-cred-label">Clave</span>
          <div className="pool-cred-value">{datos.password ?? '—'}</div>
        </div>
        {datos.password && (
          <button type="button" className="pool-copy-btn" onClick={() => void copiar(datos.password)}>
            Copiar
          </button>
        )}
      </div>
    </div>
  );
}

export default function ComodatoPool() {
  const { user, role } = useSupabaseAuth();
  const esAdmin = ROLES_ADMIN.includes(role as string);
  const [pool, setPool] = useState<ComodatoLead[]>([]);
  const [misLeads, setMisLeads] = useState<MisLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState('');
  const [vista, setVista] = useState<Vista>('pool');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [envioId, setEnvioId] = useState<string | null>(null);
  const [descartarId, setDescartarId] = useState<string | null>(null);
  const [pagos, setPagos] = useState<Record<string, boolean>>({});
  const [crearMinute, setCrearMinute] = useState<MisLead | null>(null);
  const [activarLead, setActivarLead] = useState<MisLead | null>(null);

  const cargar = useCallback(async (manual = false) => {
    if (manual) setRefrescando(true);
    try {
      const [p, m, pag] = await Promise.all([
        fetchComodatoPool(),
        fetchMisLeads(),
        fetchPagosEquipo().catch(() => ({})),
      ]);
      setPool(p);
      setMisLeads(m);
      setPagos(pag);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al cargar las solicitudes');
    } finally {
      setLoading(false);
      setRefrescando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
    const intervalo = window.setInterval(() => {
      if (document.visibilityState === 'visible') void cargar();
    }, 120_000);
    return () => window.clearInterval(intervalo);
  }, [cargar]);

  const { poolVisible, enOnboarding, equipo, descartados } = useMemo(() => {
    const poolVisible: ComodatoLead[] = [];
    for (const l of pool) {
      if (l.estado === 'revision' && !l.supervisor_id) poolVisible.push(l);
    }
    const enOnboarding: MisLead[] = [];
    const equipo: MisLead[] = [];
    const descartados: MisLead[] = [];
    for (const l of misLeads) {
      if (l.estado === 'revision' || l.estado === 'aprobado') enOnboarding.push(l);
      else if (l.estado === 'activo') equipo.push(l);
      else if (l.estado === 'rechazado') descartados.push(l);
    }
    return { poolVisible, enOnboarding, equipo, descartados };
  }, [pool, misLeads]);

  const conteo: Record<Vista, number> = {
    pool: poolVisible.length,
    onboarding: enOnboarding.length,
    equipo: equipo.length,
    descartados: descartados.length,
  };

  async function ejecutar(id: string, accion: () => Promise<void>, ok: string) {
    setBusyId(id);
    try {
      await accion();
      showToast(ok, 'success');
      setEnvioId(null);
      setDescartarId(null);
      await cargar();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'No se pudo completar la acción', 'error');
    } finally {
      setBusyId(null);
    }
  }

  function renderAcciones(l: MisLead) {
    const ocupado = busyId === l.id;
    const esMia = l.supervisor_id === user?.id || esAdmin;
    if (!esMia) return <p className="pool-card-detail">Asignada a otro supervisor.</p>;

    const sinCuenta = !l.minute_created_at;
    const aprobadoOPropio = l.estado === 'aprobado' || l.headmount_choice === 'propio';
    // STRIKER no tiene boton de alta aqui: su cuenta de Minute se crea dentro del
    // flujo "Firmar contrato" (/vincular) desde la app del agente.
    const esStriker = l.camino === 'striker';
    const listoParaActivar =
      !!l.minute_created_at &&
      (l.headmount_choice !== 'comodato' || l.estado === 'aprobado') &&
      (l.headmount_choice !== 'comprar' || !!l.activado_at);

    return (
      <div className="pool-card-body">
        <div className="pool-actions-row">
          {sinCuenta && l.estado === 'revision' && envioId !== l.id && descartarId !== l.id && l.headmount_choice !== 'propio' && (
            <button
              type="button"
              className="pool-btn primary"
              disabled={ocupado}
              onClick={() => {
                if (l.headmount_choice === 'comodato') setEnvioId(l.id);
                else void ejecutar(l.id, () => aprobarCompra(l.id), `${nombreVisible(l.nombre)} activado`);
              }}
            >
              {ocupado ? <Loader2 className="animate-spin" /> : <PackageCheck />}
              {ocupado ? 'Activando...' : 'Activar'}
            </button>
          )}

          {sinCuenta && aprobadoOPropio && !esStriker && (
            <button
              type="button"
              className="pool-btn"
              onClick={() => setCrearMinute(l)}
              disabled={ocupado}
              title="Respaldo: al aprobar, la cuenta se crea sola con la clave del agente"
            >
              <KeyRound /> Crear cuenta manualmente
            </button>
          )}

          {sinCuenta && esStriker && (
            <span className="pool-hint">
              STRIKER: la cuenta se crea cuando la persona firma en la app. Ya no hace falta crearla aqui.
            </span>
          )}

          {!sinCuenta && l.estado !== 'activo' && (
            <>
              <button
                type="button"
                className="pool-btn primary"
                disabled={!listoParaActivar || ocupado}
                onClick={() => setActivarLead(l)}
              >
                <UserCheck /> Activar agente
              </button>
              {!listoParaActivar && (
                <span className="pool-hint">
                  {l.headmount_choice === 'comodato'
                    ? 'Falta aprobar el envío.'
                    : 'Falta validar el código del headmount.'}
                </span>
              )}
            </>
          )}
        </div>

        {!sinCuenta && l.headmount_choice === 'comprar' && !l.activado_at && (
          <CodigoInline lead={l} onDone={() => void cargar()} />
        )}

        {envioId === l.id && (
          <EnvioForm
            lead={l}
            busy={ocupado}
            onCancel={() => setEnvioId(null)}
            onConfirm={(shipping, envio) =>
              void ejecutar(l.id, () => aprobarComodato(l.id, shipping, envio), `${nombreVisible(l.nombre)} activado`)
            }
          />
        )}

        {descartarId === l.id ? (
          <div className="pool-subpanel danger">
            <p className="pool-card-meta" style={{ marginTop: 0, color: 'var(--text)' }}>
              ¿Eliminar a {nombreVisible(l.nombre)}? Sale del onboarding.
            </p>
            <div className="pool-actions-row" style={{ marginTop: 10 }}>
              <button
                type="button"
                className="pool-btn danger"
                disabled={ocupado}
                onClick={() => void ejecutar(l.id, () => descartarComodato(l.id), `${nombreVisible(l.nombre)} eliminado`)}
              >
                {ocupado ? <Loader2 className="animate-spin" /> : <Trash2 />}
                {ocupado ? 'Eliminando...' : 'Sí, eliminar'}
              </button>
              <button
                type="button"
                className="pool-btn ghost"
                onClick={() => setDescartarId(null)}
                disabled={ocupado}
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          l.estado !== 'activo' &&
          envioId !== l.id && (
            <div className="pool-actions-row" style={{ marginTop: 10 }}>
              <button type="button" className="pool-btn danger" onClick={() => setDescartarId(l.id)}>
                <Trash2 /> Eliminar
              </button>
            </div>
          )
        )}
      </div>
    );
  }

  function renderLista() {
    if (vista === 'pool') {
      if (poolVisible.length === 0) {
        return (
          <EstadoVacio
            icono={<Users />}
            titulo="No hay solicitudes en el pool"
            texto="Cuando un candidato complete el registro de headmount, aparecerá aquí para que lo tomes."
          />
        );
      }
      return (
        <div className="pool-list">
          {poolVisible.map((l) => (
            <article key={l.id} className="pool-card">
              <CabeceraLead
                nombre={l.nombre}
                cedula={l.cedula}
                telefono={l.telefono}
                entorno={l.entorno}
                fecha={fechaCorta(l.contrato_firmado_at || l.creado_at)}
                headmountChoice={l.headmount_choice}
              />
              <div className="pool-card-body">
                <div className="pool-actions-row">
                  <button
                    type="button"
                    className="pool-btn primary"
                    disabled={busyId === l.id}
                    onClick={() =>
                      void ejecutar(l.id, () => tomarComodato(l.id), `${nombreVisible(l.nombre)} asignado a ti`)
                    }
                  >
                    {busyId === l.id ? <Loader2 className="animate-spin" /> : <UserCheck />}
                    {busyId === l.id ? 'Tomando...' : 'Tomar del pool'}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      );
    }

    const lista = vista === 'onboarding' ? enOnboarding : vista === 'equipo' ? equipo : descartados;
    if (lista.length === 0) {
      const vacio =
        vista === 'onboarding'
          ? { icono: <Clock />, titulo: 'No tienes solicitudes en onboarding', texto: 'Las solicitudes que tomes del pool aparecerán aquí para activarlas.' }
          : vista === 'equipo'
            ? { icono: <UserCheck />, titulo: 'Todavía no hay agentes activos', texto: 'Cuando actives un agente y le asignes su tier, lo verás en Mi equipo.' }
            : { icono: <Trash2 />, titulo: 'No hay solicitudes eliminadas', texto: 'Las solicitudes que elimines del onboarding se guardarán aquí.' };
      return <EstadoVacio {...vacio} />;
    }

    return (
      <div className="pool-list">
        {lista.map((l) => {
          const extraTags: ReactNode[] = [];
          if (vista === 'equipo' && l.tier !== null) {
            extraTags.push(<span key="tier" className="chip green">{TIER_LABEL[l.tier]}</span>);
          }
          if (l.camino) {
            extraTags.push(<span key="camino" className="chip violet">Camino: {l.camino}</span>);
          }
          if (vista === 'onboarding' && !l.minute_created_at) {
            extraTags.push(
              <span key="minute" className="chip gray">
                {l.camino === 'striker' ? 'Alta al firmar (Striker)' : 'Sin cuenta de Minute'}
              </span>,
            );
          }
          if (vista === 'equipo' && !l.contrato_firmado_at && l.estado !== 'rechazado') {
            extraTags.push(<span key="contrato" className="chip amber">Contrato sin firmar</span>);
          }
          if (vista === 'equipo' && pagos[l.id] === false) {
            extraTags.push(<span key="pago" className="chip amber">Falta datos de pago</span>);
          }
          if (l.minute_created_at) {
            extraTags.push(<span key="cuenta" className="chip blue">Cuenta: {l.minute_email}</span>);
          }
          if (vista === 'descartados') {
            extraTags.push(<span key="estado" className="chip rose">Descartado</span>);
          }
          return (
            <article key={l.id} className={`pool-card ${vista === 'descartados' ? 'muted' : ''}`}>
              <CabeceraLead
                nombre={l.nombre}
                cedula={l.cedula}
                telefono={l.telefono}
                entorno={l.entorno}
                fecha={fechaCorta(l.creado_at)}
                headmountChoice={l.headmount_choice}
                oficina={l.oficina}
                extraTags={extraTags.length ? extraTags : undefined}
              />
              {vista === 'onboarding' && renderAcciones(l)}
              {vista === 'equipo' && l.minute_created_at && (
                <div className="pool-card-body">
                  <CredencialesInline leadId={l.id} />
                </div>
              )}
            </article>
          );
        })}
      </div>
    );
  }

  return (
    <section className="glass panel pool-panel" aria-label="Onboarding de headmount">
      <div className="pool-section-head">
        <div className="pool-section-title">
          <span className="pool-section-icon">
            <PackageCheck />
          </span>
          <div>
            <p className="overline">Onboarding de headmount</p>
            <h3>Pool, onboarding y equipo</h3>
            <p>Toma una solicitud del pool, actívala, crea su cuenta de Minute y asígnale su tier.</p>
          </div>
        </div>
        <div className="pool-section-meta">
          <button
            type="button"
            className="pool-refresh-btn"
            onClick={() => void cargar(true)}
            disabled={loading || refrescando}
          >
            <RefreshCw className={refrescando ? 'animate-spin' : undefined} />
            {refrescando ? 'Actualizando...' : 'Actualizar'}
          </button>
        </div>
      </div>

      <div className="pool-tabs" role="tablist" aria-label="Vistas de solicitudes de headmount">
        {VISTAS.map((v) => {
          const Icono = v.Icono;
          return (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={vista === v.id}
              onClick={() => setVista(v.id)}
              className={`pool-tab ${vista === v.id ? 'active' : ''}`}
            >
              <Icono />
              {v.label}
              <span className="pool-tab-count">{conteo[v.id]}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="pool-alert error" role="alert">
          <AlertCircle />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="pool-list" aria-label="Cargando solicitudes">
          {[0, 1, 2].map((i) => (
            <div key={i} className="pool-skeleton">
              <div className="pool-sk-avatar" />
              <div className="pool-sk-lines">
                <div className="pool-sk-line" style={{ width: '38%' }} />
                <div className="pool-sk-line" style={{ width: '62%' }} />
              </div>
            </div>
          ))}
        </div>
      ) : (
        renderLista()
      )}

      {crearMinute && (
        <CrearMinuteModal
          lead={crearMinute}
          onClose={() => setCrearMinute(null)}
          onDone={() => {
            setCrearMinute(null);
            void cargar();
          }}
        />
      )}
      {activarLead && (
        <ActivarModal
          lead={activarLead}
          onClose={() => setActivarLead(null)}
          onDone={() => {
            setActivarLead(null);
            void cargar();
          }}
        />
      )}
    </section>
  );
}
