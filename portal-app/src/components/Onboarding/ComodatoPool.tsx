import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ChangeEvent } from 'react';
import { useSupabaseAuth } from '../../hooks/useSupabaseAuth';
import {
  SHIPPING_COMODATO_LABEL,
  aprobarComodato,
  descartarComodato,
  fetchComodatoPool,
  tomarComodato,
  whatsappUrl,
  type ComodatoLead,
  type DatosEntregaComodato,
  type ShippingModeComodato,
} from '../../lib/comodatoPool';
import { showToast } from '../../lib/empowerlinkActions';

type Vista = 'pool' | 'onboarding' | 'resueltas';

const VISTAS: { id: Vista; label: string }[] = [
  { id: 'pool', label: 'Pool' },
  { id: 'onboarding', label: 'En onboarding' },
  { id: 'resueltas', label: 'Aprobados y descartados' },
];

function fechaCorta(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('es-VE', { day: '2-digit', month: 'short', year: 'numeric' });
}

function datosIniciales(l: ComodatoLead): DatosEntregaComodato {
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

interface AprobarFormProps {
  lead: ComodatoLead;
  busy: boolean;
  onConfirm: (shipping: ShippingModeComodato, envio: DatosEntregaComodato) => void;
  onCancel: () => void;
}

function AprobarForm({ lead, busy, onConfirm, onCancel }: AprobarFormProps) {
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
          {busy ? 'Guardando…' : 'Confirmar aprobación'}
        </button>
        <button type="button" className="btn btn-ghost !px-4 !py-2 text-sm" onClick={onCancel} disabled={busy}>
          Cancelar
        </button>
      </div>
    </div>
  );
}

export default function ComodatoPool() {
  const { user } = useSupabaseAuth();
  const [leads, setLeads] = useState<ComodatoLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [vista, setVista] = useState<Vista>('pool');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [aprobarId, setAprobarId] = useState<string | null>(null);
  const [descartarId, setDescartarId] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      setLeads(await fetchComodatoPool());
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al cargar las solicitudes');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
    const intervalo = window.setInterval(() => {
      if (document.visibilityState === 'visible') void cargar();
    }, 120_000);
    return () => window.clearInterval(intervalo);
  }, [cargar]);

  const pool = useMemo(() => leads.filter((l) => l.estado === 'revision' && !l.supervisor_id), [leads]);
  const enOnboarding = useMemo(() => leads.filter((l) => l.estado === 'revision' && l.supervisor_id), [leads]);
  const resueltas = useMemo(() => leads.filter((l) => l.estado === 'aprobado' || l.estado === 'rechazado'), [leads]);

  const lista = vista === 'pool' ? pool : vista === 'onboarding' ? enOnboarding : resueltas;

  async function ejecutar(id: string, accion: () => Promise<void>, ok: string) {
    setBusyId(id);
    try {
      await accion();
      showToast(ok, 'success');
      setAprobarId(null);
      setDescartarId(null);
      await cargar();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'No se pudo completar la acción', 'error');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="glass panel mb-6">
      <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
        <div>
          <p className="overline">Comodato de headmount</p>
          <h3 className="text-lg font-bold text-[#172033]">Solicitudes para enviar headmount</h3>
          <p className="text-sm text-slate-500">
            Toma una solicitud del pool, entrevístala por WhatsApp y decide si se aprueba o se descarta.
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {VISTAS.map((v) => {
            const n = v.id === 'pool' ? pool.length : v.id === 'onboarding' ? enOnboarding.length : resueltas.length;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setVista(v.id)}
                className={`chip ${vista === v.id ? 'blue' : ''}`}
                aria-pressed={vista === v.id}
              >
                {v.label} · {n}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-100 rounded-xl p-3 mb-4">
          <p className="text-sm text-rose-700">{error}</p>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Cargando solicitudes…</p>
      ) : lista.length === 0 ? (
        <p className="text-sm text-slate-500">
          {vista === 'pool'
            ? 'No hay solicitudes de comodato en el pool.'
            : vista === 'onboarding'
              ? 'No tienes solicitudes en onboarding.'
              : 'Todavía no hay solicitudes aprobadas ni descartadas.'}
        </p>
      ) : (
        <div className="space-y-3">
          {lista.map((l) => {
            const esMia = l.supervisor_id === user?.id;
            const ocupado = busyId === l.id;
            return (
              <div key={l.id} className="rounded-xl border border-slate-200 bg-white/60 p-4">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#172033]">{l.nombre}</p>
                    <p className="text-xs text-slate-500">
                      C.I. {l.cedula} · {l.entorno} · solicitud del {fechaCorta(l.contrato_firmado_at || l.creado_at)}
                    </p>
                    {l.oficina && (
                      <p className="text-xs text-slate-500 mt-1">
                        Oficina de retiro: {l.oficina.oficina}
                        {l.oficina.ciudad ? ` · ${l.oficina.ciudad}` : ''}
                        {l.oficina.estado ? `, ${l.oficina.estado}` : ''}
                      </p>
                    )}
                    {vista === 'resueltas' && (
                      <p className="text-xs mt-1">
                        <span className={`chip ${l.estado === 'aprobado' ? 'green' : 'rose'}`}>
                          {l.estado === 'aprobado'
                            ? l.shipping_mode
                              ? SHIPPING_COMODATO_LABEL[l.shipping_mode]
                              : 'Aprobado'
                            : 'Descartado'}
                        </span>
                      </p>
                    )}
                  </div>

                  <a
                    href={whatsappUrl(l.telefono)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-ghost !px-3 !py-1.5 text-xs shrink-0"
                  >
                    WhatsApp · {l.telefono}
                  </a>
                </div>

                {vista === 'pool' && (
                  <div className="mt-3">
                    <button
                      type="button"
                      className="btn btn-primary !px-4 !py-2 text-sm"
                      disabled={ocupado}
                      onClick={() => ejecutar(l.id, () => tomarComodato(l.id), `${l.nombre} asignado a ti`)}
                    >
                      {ocupado ? 'Tomando…' : 'Tomar del pool'}
                    </button>
                  </div>
                )}

                {vista === 'onboarding' && esMia && (
                  <div className="mt-3 space-y-3">
                    {aprobarId !== l.id && descartarId !== l.id && (
                      <div className="flex gap-2 flex-wrap">
                        <button type="button" className="btn btn-primary !px-4 !py-2 text-sm" onClick={() => setAprobarId(l.id)}>
                          Aprobar
                        </button>
                        <button type="button" className="btn btn-ghost !px-4 !py-2 text-sm" onClick={() => setDescartarId(l.id)}>
                          Descartar
                        </button>
                      </div>
                    )}

                    {aprobarId === l.id && (
                      <AprobarForm
                        lead={l}
                        busy={ocupado}
                        onCancel={() => setAprobarId(null)}
                        onConfirm={(shipping, envio) =>
                          ejecutar(l.id, () => aprobarComodato(l.id, shipping, envio), `${l.nombre} aprobado`)
                        }
                      />
                    )}

                    {descartarId === l.id && (
                      <div className="rounded-lg border border-rose-200 bg-rose-50/50 p-3 space-y-2">
                        <p className="text-sm text-rose-700">¿Descartar a {l.nombre}? Esta acción saca la solicitud del onboarding.</p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            className="btn !bg-rose-600 !text-white !px-4 !py-2 text-sm"
                            disabled={ocupado}
                            onClick={() => ejecutar(l.id, () => descartarComodato(l.id), `${l.nombre} descartado`)}
                          >
                            {ocupado ? 'Descartando…' : 'Sí, descartar'}
                          </button>
                          <button type="button" className="btn btn-ghost !px-4 !py-2 text-sm" onClick={() => setDescartarId(null)} disabled={ocupado}>
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {vista === 'onboarding' && !esMia && (
                  <p className="mt-3 text-xs text-slate-500">Asignada a otro supervisor.</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
