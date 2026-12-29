import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ChangeEvent } from 'react';
import { useSupabaseAuth } from '../../hooks/useSupabaseAuth';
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

type Vista = 'pool' | 'onboarding' | 'equipo' | 'descartados';

const ROLES_ADMIN = ['admin', 'super_admin', 'director', 'gerente'];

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

  const campo = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm';

  return (
    <div className="rounded-lg border border-violet-200 bg-violet-50/50 p-4 space-y-3">
      <p className="text-sm font-semibold text-[#172033]">¿Cómo se envía el headmount?</p>
      {(Object.keys(SHIPPING_COMODATO_LABEL) as ShippingModeComodato[]).map((m) => (
        <label key={m} className="flex items-center gap-2 text-sm">
          <input type="radio" checked={shipping === m} onChange={() => setShipping(m)} disabled={busy} />
          {SHIPPING_COMODATO_LABEL[m]}
        </label>
      ))}

      <p className="text-xs text-slate-500 pt-2">Datos de entrega (confírmalos por WhatsApp)</p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        <input className={campo} placeholder="Nombre" value={envio.nombre} onChange={set('nombre')} disabled={busy} />
        <input className={campo} placeholder="Cédula" value={envio.cedula} onChange={set('cedula')} disabled={busy} />
        <input className={campo} placeholder="Teléfono (obligatorio)" value={envio.telefono} onChange={set('telefono')} disabled={busy} />
        <input className={campo} placeholder="Estado (obligatorio)" value={envio.estado} onChange={set('estado')} disabled={busy} />
        <input className={campo} placeholder="Municipio" value={envio.municipio} onChange={set('municipio')} disabled={busy} />
        <input className={campo} placeholder="Parroquia" value={envio.parroquia} onChange={set('parroquia')} disabled={busy} />
        <input className={`${campo} md:col-span-2`} placeholder="Dirección de entrega (obligatorio)" value={envio.direccion} onChange={set('direccion')} disabled={busy} />
        <input className={`${campo} md:col-span-2`} placeholder="Oficina de retiro (ZOOM)" value={envio.oficina_zoom} onChange={set('oficina_zoom')} disabled={busy} />
      </div>

      {error && <p className="text-sm text-rose-700">{error}</p>}

      <div className="flex gap-2 pt-1">
        <button type="button" className="btn btn-primary !px-4 !py-2 text-sm" disabled={busy} onClick={confirmar}>
          {busy ? 'Guardando.' : 'Confirmar activación'}
        </button>
        <button type="button" className="btn btn-ghost !px-4 !py-2 text-sm" onClick={onCancel} disabled={busy}>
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
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
      <p className="text-xs font-semibold text-slate-600">Código impreso en el headmount comprado</p>
      <div className="flex gap-2">
        <input
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono"
          placeholder="XXXX-XXXX"
          maxLength={9}
          value={codigo}
          onChange={(e) => setCodigo(e.target.value.toUpperCase())}
          disabled={busy}
        />
        <button type="button" className="btn btn-primary !px-4 !py-2 text-sm" disabled={busy || codigo.length < 9} onClick={validar}>
          {busy ? 'Validando.' : 'Validar código'}
        </button>
      </div>
      {error && <p className="text-sm text-rose-700">{error}</p>}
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

  if (!datos) {
    return (
      <button type="button" className="btn btn-ghost !px-3 !py-1.5 text-xs" onClick={ver} disabled={cargando}>
        {cargando ? 'Leyendo.' : 'Ver credenciales de Minute'}
      </button>
    );
  }
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
      <p>Correo: <span className="font-mono">{datos.email ?? '—'}</span></p>
      <p>Clave: <span className="font-mono">{datos.password ?? '—'}</span></p>
    </div>
  );
}

export default function ComodatoPool() {
  const { user, role } = useSupabaseAuth();
  const esAdmin = ROLES_ADMIN.includes(role as string);
  const [pool, setPool] = useState<ComodatoLead[]>([]);
  const [misLeads, setMisLeads] = useState<MisLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [vista, setVista] = useState<Vista>('pool');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [envioId, setEnvioId] = useState<string | null>(null);
  const [descartarId, setDescartarId] = useState<string | null>(null);
  const [pagos, setPagos] = useState<Record<string, boolean>>({});
  const [crearMinute, setCrearMinute] = useState<MisLead | null>(null);
  const [activarLead, setActivarLead] = useState<MisLead | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [p, m] = await Promise.all([fetchComodatoPool(), fetchMisLeads()]);
      setPool(p);
      setMisLeads(m);
      setPagos(await fetchPagosEquipo().catch(() => ({})));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al cargar las solicitudes');
    } finally {
      setLoading(false);
    }
  }, [esAdmin]);

  useEffect(() => {
    void cargar();
    const intervalo = window.setInterval(() => {
      if (document.visibilityState === 'visible') void cargar();
    }, 120_000);
    return () => window.clearInterval(intervalo);
  }, [cargar]);

  const poolVisible = useMemo(() => pool.filter((l) => l.estado === 'revision' && !l.supervisor_id), [pool]);
  const enOnboarding = useMemo(() => misLeads.filter((l) => l.estado === 'revision' || l.estado === 'aprobado'), [misLeads]);
  const equipo = useMemo(() => misLeads.filter((l) => l.estado === 'activo'), [misLeads]);
  const descartados = useMemo(() => misLeads.filter((l) => l.estado === 'rechazado'), [misLeads]);

  const conteo: Record<Vista, number> = {
    pool: poolVisible.length,
    onboarding: enOnboarding.length,
    equipo: equipo.length,
    descartados: descartados.length,
  };
  const VISTAS: { id: Vista; label: string }[] = [
    { id: 'pool', label: 'Pool' },
    { id: 'onboarding', label: 'En onboarding' },
    { id: 'equipo', label: 'Mi equipo' },
    { id: 'descartados', label: 'Descartados' },
  ];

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
    if (!esMia) return <p className="text-xs text-slate-500">Asignada a otro supervisor.</p>;

    const sinCuenta = !l.minute_created_at;
    const aprobadoOPropio = l.estado === 'aprobado' || l.headmount_choice === 'propio';
    const listoParaActivar =
      !!l.minute_created_at &&
      (l.headmount_choice !== 'comodato' || l.estado === 'aprobado') &&
      (l.headmount_choice !== 'comprar' || !!l.activado_at);

    return (
      <div className="mt-3 space-y-3">
        {sinCuenta && l.estado === 'revision' && envioId !== l.id && descartarId !== l.id && l.headmount_choice !== 'propio' && (
          <div className="flex gap-2 flex-wrap">
            <button
              type="button"
              className="btn btn-primary !px-4 !py-2 text-sm"
              disabled={ocupado}
              onClick={() => {
                if (l.headmount_choice === 'comodato') setEnvioId(l.id);
                else ejecutar(l.id, () => aprobarCompra(l.id), `${l.nombre} activado`);
              }}
            >
              Activar
            </button>
          </div>
        )}

        {sinCuenta && aprobadoOPropio && (
          <button type="button" className="btn btn-primary !px-4 !py-2 text-sm" onClick={() => setCrearMinute(l)} disabled={ocupado}>
            Ya tiene headmount
          </button>
        )}

        {!sinCuenta && l.headmount_choice === 'comprar' && !l.activado_at && (
          <CodigoInline lead={l} onDone={cargar} />
        )}

        {!sinCuenta && l.estado !== 'activo' && (
          <div className="flex gap-2 flex-wrap items-center">
            <button
              type="button"
              className="btn btn-primary !px-4 !py-2 text-sm"
              disabled={!listoParaActivar || ocupado}
              onClick={() => setActivarLead(l)}
            >
              Activar agente
            </button>
            {!listoParaActivar && (
              <span className="text-xs text-slate-500">
                {l.headmount_choice === 'comodato'
                  ? 'Falta aprobar el envío.'
                  : 'Falta validar el código del headmount.'}
              </span>
            )}
          </div>
        )}

        {envioId === l.id && (
          <EnvioForm
            lead={l}
            busy={ocupado}
            onCancel={() => setEnvioId(null)}
            onConfirm={(shipping, envio) =>
              ejecutar(l.id, () => aprobarComodato(l.id, shipping, envio), `${l.nombre} activado`)
            }
          />
        )}

        {l.estado !== 'activo' && descartarId !== l.id && envioId !== l.id && (
          <button type="button" className="btn btn-ghost !px-4 !py-2 text-sm" onClick={() => setDescartarId(l.id)}>
            Eliminar
          </button>
        )}

        {descartarId === l.id && (
          <div className="rounded-lg border border-rose-200 bg-rose-50/50 p-3 space-y-2">
            <p className="text-sm text-rose-700">¿Eliminar a {l.nombre}? Sale del onboarding.</p>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn !bg-rose-600 !text-white !px-4 !py-2 text-sm"
                disabled={ocupado}
                onClick={() => ejecutar(l.id, () => descartarComodato(l.id), `${l.nombre} eliminado`)}
              >
                {ocupado ? 'Eliminando.' : 'Sí, eliminar'}
              </button>
              <button type="button" className="btn btn-ghost !px-4 !py-2 text-sm" onClick={() => setDescartarId(null)} disabled={ocupado}>
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  function renderLista() {
    if (vista === 'pool') {
      if (poolVisible.length === 0) return <p className="text-sm text-slate-500">No hay solicitudes en el pool.</p>;
      return poolVisible.map((l) => (
        <div key={l.id} className="rounded-xl border border-slate-200 bg-white/60 p-4">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="min-w-0">
              <p className="font-semibold text-[#172033]">{l.nombre}</p>
              <p className="text-xs text-slate-500">C.I. {l.cedula} · {l.entorno} · solicitud del {fechaCorta(l.contrato_firmado_at || l.creado_at)}</p>
              <div className="mt-1"><BadgeHeadmount choice={l.headmount_choice} /></div>
            </div>
            <a href={whatsappUrl(l.telefono)} target="_blank" rel="noopener noreferrer" className="btn btn-ghost !px-3 !py-1.5 text-xs shrink-0">
              WhatsApp · {l.telefono}
            </a>
          </div>
          <div className="mt-3">
            <button
              type="button"
              className="btn btn-primary !px-4 !py-2 text-sm"
              disabled={busyId === l.id}
              onClick={() => ejecutar(l.id, () => tomarComodato(l.id), `${l.nombre} asignado a ti`)}
            >
              {busyId === l.id ? 'Tomando.' : 'Tomar del pool'}
            </button>
          </div>
        </div>
      ));
    }

    const lista = vista === 'onboarding' ? enOnboarding : vista === 'equipo' ? equipo : descartados;
    if (lista.length === 0) {
      return (
        <p className="text-sm text-slate-500">
          {vista === 'onboarding'
            ? 'No tienes solicitudes en onboarding.'
            : vista === 'equipo'
              ? 'Todavía no hay agentes activos.'
              : 'No hay solicitudes eliminadas.'}
        </p>
      );
    }
    return lista.map((l) => (
      <div key={l.id} className="rounded-xl border border-slate-200 bg-white/60 p-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <p className="font-semibold text-[#172033]">{l.nombre}</p>
            <p className="text-xs text-slate-500">C.I. {l.cedula} · {l.entorno} · solicitud del {fechaCorta(l.creado_at)}</p>
            <div className="mt-1 flex gap-2 flex-wrap">
              <BadgeHeadmount choice={l.headmount_choice} />
              {vista === 'equipo' && l.tier !== null && <span className="chip green text-xs">{TIER_LABEL[l.tier]}</span>}
              {vista === 'onboarding' && !l.minute_created_at && <span className="chip text-xs">Sin cuenta de Minute</span>}
              {vista === 'equipo' && pagos[l.id] === false && <span className="chip text-xs">Falta datos de pago</span>}
              {l.minute_created_at && <span className="chip text-xs">Cuenta: {l.minute_email}</span>}
            </div>
            {l.oficina && (
              <p className="text-xs text-slate-500 mt-1">
                Oficina de retiro: {l.oficina.oficina}{l.oficina.ciudad ? ` · ${l.oficina.ciudad}` : ''}
              </p>
            )}
          </div>
          <a href={whatsappUrl(l.telefono)} target="_blank" rel="noopener noreferrer" className="btn btn-ghost !px-3 !py-1.5 text-xs shrink-0">
            WhatsApp · {l.telefono}
          </a>
        </div>

        {vista === 'onboarding' && renderAcciones(l)}
        {vista === 'equipo' && l.minute_created_at && <div className="mt-3"><CredencialesInline leadId={l.id} /></div>}
      </div>
    ));
  }

  return (
    <div className="glass panel mb-6">
      <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
        <div>
          <p className="overline">Onboarding de headmount</p>
          <h3 className="text-lg font-bold text-[#172033]">Pool, onboarding y equipo</h3>
          <p className="text-sm text-slate-500">
            Toma una solicitud del pool, actívala, crea su cuenta de Minute y asígnale su tier.
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {VISTAS.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setVista(v.id)}
              className={`chip ${vista === v.id ? 'blue' : ''}`}
              aria-pressed={vista === v.id}
            >
              {v.label} · {conteo[v.id]}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-100 rounded-xl p-3 mb-4">
          <p className="text-sm text-rose-700">{error}</p>
        </div>
      )}

      {loading ? <p className="text-sm text-slate-500">Cargando solicitudes.</p> : <div className="space-y-3">{renderLista()}</div>}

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
    </div>
  );
}
