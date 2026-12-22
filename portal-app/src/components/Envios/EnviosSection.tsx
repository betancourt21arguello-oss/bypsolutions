import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  PackageCheck,
  Pencil,
  RefreshCw,
  Truck,
  Undo2,
  X,
} from 'lucide-react';
import {
  actualizarEnvio,
  fetchEnvios,
  linkSeguimiento,
  type Envio,
  type EnvioCambios,
  type EnvioEstatus,
} from '../../lib/envios';
import { showToast } from '../../lib/empowerlinkActions';
import { nombreVisible, coincideNombre } from '../../lib/nombre';
import '../Onboarding/onboarding.css';
import './envios.css';

const FILTROS: { id: EnvioEstatus; label: string }[] = [
  { id: 'pendiente', label: 'Por enviar' },
  { id: 'enviado', label: 'En camino' },
  { id: 'entregado', label: 'Entregados' },
  { id: 'cancelado', label: 'Cancelados' },
];

const CHIP_ESTATUS: Record<EnvioEstatus, { clase: string; label: string }> = {
  pendiente: { clase: 'amber', label: 'Por enviar' },
  enviado: { clase: 'blue', label: 'En camino' },
  entregado: { clase: 'green', label: 'Entregado' },
  cancelado: { clase: 'gray', label: 'Cancelado' },
};

const MODO_CORTO = { cobro_destino: 'Cobro en destino', envio_pagado: 'Envío pagado' } as const;

type Modal =
  | { tipo: 'enviar' | 'editar'; envio: Envio }
  | { tipo: 'entregado' | 'cancelar'; envio: Envio };

type Campo = keyof EnvioCambios & keyof Envio;

const CAMPOS_GUIA: [Campo, string, string][] = [
  ['guia', 'Número de guía', 'Ej. 1717818550'],
  ['link_tracking', 'Link de seguimiento (opcional)', 'https://…'],
];

/** Cambiar alguno de estos en un envío ya avisado vuelve a avisar por correo. */
const DATOS_DE_ENTREGA = ['nombre', 'cedula', 'telefono', 'oficina_zoom', 'direccion', 'estado', 'municipio', 'parroquia', 'shipping_mode'];

const CAMPOS_DATOS: [Campo, string, string][] = [
  ['nombre', 'Nombre y apellido', ''],
  ['cedula', 'Cédula', 'V-12345678'],
  ['telefono', 'Teléfono', '+58 412 1234567'],
  ['oficina_zoom', 'Oficina de retiro ZOOM', ''],
  ['direccion', 'Dirección general', ''],
  ['estado', 'Estado', ''],
  ['municipio', 'Municipio', ''],
  ['parroquia', 'Parroquia', ''],
];

function fechaCorta(valor: string | null): string {
  if (!valor) return '';
  // fecha_envio es una fecha sin hora: se interpreta en la zona local.
  const d = new Date(valor.length === 10 ? `${valor}T12:00:00` : valor);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('es-VE', { day: '2-digit', month: 'short' });
}

function waLink(telefono: string): string {
  const digitos = telefono.replace(/\D/g, '');
  if (digitos.length < 10) return '';
  return `https://wa.me/${digitos.startsWith('58') ? digitos : `58${digitos.replace(/^0/, '')}`}`;
}

function textoParaCopiar(e: Envio): string {
  return [
    `Nombre: ${e.nombre}`,
    `Cédula: ${e.cedula}`,
    `Teléfono: ${e.telefono}`,
    `Modo de envío: ${MODO_CORTO[e.shipping_mode]}`,
    `Oficina ZOOM: ${e.oficina_zoom}`,
    `Dirección: ${e.direccion}`,
    `Estado: ${e.estado} · Municipio: ${e.municipio} · Parroquia: ${e.parroquia}`,
  ].join('\n');
}

interface Props {
  esAdmin: boolean;
}

/** Envíos de headmount pedidos desde Onboarding y su seguimiento. */
export default function EnviosSection({ esAdmin }: Props) {
  const [envios, setEnvios] = useState<Envio[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filtro, setFiltro] = useState<EnvioEstatus>('pendiente');
  const [busqueda, setBusqueda] = useState('');
  const [modal, setModal] = useState<Modal | null>(null);
  const [form, setForm] = useState<EnvioCambios>({});
  const [guardando, setGuardando] = useState(false);
  const [formError, setFormError] = useState('');

  const cargar = useCallback(async () => {
    setError('');
    try {
      setEnvios(await fetchEnvios());
    } catch (e: any) {
      setError(e?.message || 'No se pudieron cargar los envíos');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void cargar(); }, [cargar]);

  const conteos = useMemo(() => {
    const c: Record<EnvioEstatus, number> = { pendiente: 0, enviado: 0, entregado: 0, cancelado: 0 };
    for (const e of envios) c[e.estatus] += 1;
    return c;
  }, [envios]);

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return envios.filter((e) =>
      q
        ? coincideNombre(q, e.nombre) || e.cedula.toLowerCase().includes(q) || e.guia.toLowerCase().includes(q)
        : e.estatus === filtro,
    );
  }, [envios, filtro, busqueda]);

  const guardar = async (envio: Envio, cambios: EnvioCambios, exito: string) => {
    setGuardando(true);
    setFormError('');
    try {
      await actualizarEnvio(envio.id, cambios);
      showToast(exito, 'success');
      setModal(null);
      await cargar();
    } catch (e: any) {
      const msg = e?.message || 'No se pudo guardar';
      if (modal) setFormError(msg);
      else showToast(msg, 'error');
    } finally {
      setGuardando(false);
    }
  };

  const abrir = (tipo: Modal['tipo'], envio: Envio) => {
    setFormError('');
    if (tipo === 'enviar') {
      setForm({
        guia: envio.guia,
        link_tracking: envio.link_tracking,
        estatus_pago: envio.estatus_pago,
        fecha_envio: new Date().toLocaleDateString('en-CA'),
      });
    } else if (tipo === 'editar') {
      const inicial: Record<string, string> = {};
      for (const [k] of [...CAMPOS_DATOS, ...CAMPOS_GUIA]) inicial[k] = String(envio[k] ?? '');
      setForm({
        ...(inicial as EnvioCambios),
        guia_pdf: envio.guia_pdf,
        estatus_pago: envio.estatus_pago,
        shipping_mode: envio.shipping_mode,
        fecha_envio: envio.fecha_envio ?? '',
        comentario: envio.comentario,
      });
    } else {
      setForm({});
    }
    setModal({ tipo, envio });
  };

  const cerrar = () => {
    if (!guardando) setModal(null);
  };

  const copiar = async (envio: Envio) => {
    try {
      await navigator.clipboard.writeText(textoParaCopiar(envio));
      showToast('Datos copiados', 'success');
    } catch {
      showToast('No se pudo copiar', 'error');
    }
  };

  const enviarModal = () => {
    if (!modal) return;
    const { envio, tipo } = modal;
    if (tipo === 'enviar') {
      void guardar(envio, { ...form, estatus: 'enviado' }, `Envío de ${nombreVisible(envio.nombre)} marcado como enviado`);
    } else if (tipo === 'editar') {
      // Solo lo que cambió, para no pisar ediciones de otra persona.
      const cambios: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(form)) {
        if (String((envio as any)[k] ?? '') !== String(v ?? '')) cambios[k] = v;
      }
      if (Object.keys(cambios).length === 0) {
        setModal(null);
        return;
      }
      const reavisar = envio.estatus === 'pendiente' && !!envio.aviso_enviado_at
        && Object.keys(cambios).some((k) => DATOS_DE_ENTREGA.includes(k));
      if (reavisar) cambios.avisar = true;
      void guardar(envio, cambios as EnvioCambios, reavisar ? 'Envío actualizado; se avisará por correo' : 'Envío actualizado');
    } else if (tipo === 'entregado') {
      void guardar(envio, { estatus: 'entregado' }, `${nombreVisible(envio.nombre)} ya tiene headmount`);
    } else {
      void guardar(envio, { estatus: 'cancelado' }, 'Envío cancelado');
    }
  };

  const campo = (k: Campo, label: string, placeholder: string, wide = false, type = 'text') => (
    <label key={k} className={`onboarding-field ${wide ? 'wide' : ''}`}>
      <span>{label}</span>
      <input
        type={type}
        value={String((form as any)[k] ?? '')}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setFormError(''); }}
      />
    </label>
  );

  if (loading) {
    return <div className="envios-loading"><Loader2 className="w-6 h-6 animate-spin text-rose-600" /></div>;
  }

  return (
    <div className="envios">
      <div className="envios-head">
        <div>
          <h2 className="text-lg font-bold" style={{ color: 'var(--text)' }}>Envíos</h2>
          <p className="text-xs text-slate-500">
            {esAdmin ? 'Headmounts pedidos por todos los equipos.' : 'Headmounts que pediste para tu equipo.'}
          </p>
        </div>
        <button type="button" onClick={() => void cargar()} className="chip slate no-underline" title="Recargar">
          <RefreshCw className="w-3 h-3" /> Recargar
        </button>
      </div>

      <div className="period-pills">
        {FILTROS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={`period-pill ${!busqueda && filtro === f.id ? 'active' : ''}`}
            onClick={() => { setBusqueda(''); setFiltro(f.id); }}
          >
            {f.label} {conteos[f.id] > 0 && <span>({conteos[f.id]})</span>}
          </button>
        ))}
      </div>

      <label className="onboarding-field">
        <input
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar por nombre, cédula o guía"
          aria-label="Buscar envío"
        />
      </label>

      {error && (
        <div className="envios-error bg-rose-50 border border-rose-100">
          <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0" />
          <p className="text-sm text-rose-700">{error}</p>
        </div>
      )}

      {visibles.length === 0 && !error ? (
        <div className="glass envios-empty">
          <p className="text-sm text-slate-500">
            {busqueda
              ? 'Ningún envío coincide con la búsqueda.'
              : filtro === 'pendiente'
                ? 'No hay envíos pendientes. Se crean al elegir «Enviar headmount» en Onboarding.'
                : 'No hay envíos en este estado.'}
          </p>
        </div>
      ) : (
        <div className="envios-list">
          {visibles.map((e) => {
            const seguimiento = linkSeguimiento(e);
            const whatsapp = waLink(e.telefono);
            const lugar = [e.parroquia, e.municipio, e.estado].filter(Boolean).join(', ');
            return (
              <div key={e.id} className="glass envios-card">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <b className="text-sm" style={{ color: 'var(--text)' }}>{nombreVisible(e.nombre) || 'Sin nombre'}</b>
                    <div className="text-xs text-slate-500 break-words">
                      {e.cedula}
                      {e.telefono && (
                        <>
                          {' · '}
                          {whatsapp
                            ? <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="underline">{e.telefono}</a>
                            : e.telefono}
                        </>
                      )}
                    </div>
                    <div className="text-xs break-words" style={{ color: 'var(--text-2)' }}>
                      {e.oficina_zoom && <b>{e.oficina_zoom}</b>}
                      {e.oficina_zoom && (e.direccion || lugar) ? ' · ' : ''}
                      {[e.direccion, lugar].filter(Boolean).join(' · ')}
                    </div>
                    {e.comentario && <div className="text-xs text-slate-500">Nota: {e.comentario}</div>}
                  </div>
                  <div className="lead-chips">
                    <span className={`chip ${CHIP_ESTATUS[e.estatus].clase}`}>{CHIP_ESTATUS[e.estatus].label}</span>
                    <span className="chip slate">{MODO_CORTO[e.shipping_mode]}</span>
                    {e.estatus_pago === 'pagado' && <span className="chip green">Pagado</span>}
                    {e.estatus === 'pendiente' && e.aviso_error && <span className="chip rose" title={e.aviso_error}>Correo falló</span>}
                    {e.estatus === 'pendiente' && !e.aviso_error && e.aviso_pendiente && <span className="chip slate">Correo en cola</span>}
                  </div>
                </div>

                <div className="text-xs text-slate-500 flex flex-wrap gap-x-3 gap-y-1">
                  <span>Pedido {fechaCorta(e.solicitado_at)}</span>
                  {esAdmin && e.supervisor && <span>Supervisor: {e.supervisor}</span>}
                  {e.aviso_enviado_at && <span>Correo enviado {fechaCorta(e.aviso_enviado_at)}</span>}
                  {e.fecha_envio && <span>Enviado {fechaCorta(e.fecha_envio)}</span>}
                  {e.entregado_at && <span>Entregado {fechaCorta(e.entregado_at)}</span>}
                  {e.guia && <span>Guía {e.guia}</span>}
                  {seguimiento && (
                    <a href={seguimiento} target="_blank" rel="noopener noreferrer" className="underline inline-flex items-center gap-1">
                      <ExternalLink className="w-3 h-3" /> Rastrear
                    </a>
                  )}
                  {e.guia_pdf && (
                    <a href={e.guia_pdf} target="_blank" rel="noopener noreferrer" className="underline inline-flex items-center gap-1">
                      <ExternalLink className="w-3 h-3" /> Guía PDF
                    </a>
                  )}
                </div>

                <div className="envios-actions">
                  {e.estatus === 'pendiente' && (
                    <button type="button" className="chip blue no-underline" onClick={() => abrir('enviar', e)}>
                      <Truck className="w-3 h-3" /> Marcar enviado
                    </button>
                  )}
                  {e.estatus === 'enviado' && (
                    <button type="button" className="chip green no-underline" onClick={() => abrir('entregado', e)}>
                      <PackageCheck className="w-3 h-3" /> Marcar entregado
                    </button>
                  )}
                  {e.estatus === 'cancelado' && (
                    <button type="button" className="chip blue no-underline" disabled={guardando} onClick={() => void guardar(e, { estatus: 'pendiente' }, 'Envío reactivado')}>
                      <Undo2 className="w-3 h-3" /> Reactivar
                    </button>
                  )}
                  <button type="button" className="chip slate no-underline" onClick={() => abrir('editar', e)}>
                    <Pencil className="w-3 h-3" /> Editar
                  </button>
                  <button type="button" className="chip slate no-underline" onClick={() => void copiar(e)}>
                    <Copy className="w-3 h-3" /> Copiar datos
                  </button>
                  {e.estatus === 'pendiente' && (e.aviso_error || !e.aviso_enviado_at) && (
                    <button type="button" className="chip slate no-underline" disabled={guardando} onClick={() => void guardar(e, { avisar: true }, 'Se enviará el correo a operaciones')}>
                      <Mail className="w-3 h-3" /> Avisar por correo
                    </button>
                  )}
                  {e.estatus === 'pendiente' && (
                    <button type="button" className="chip rose no-underline" onClick={() => abrir('cancelar', e)}>
                      <X className="w-3 h-3" /> Cancelar envío
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modal && (
        <div className="onboarding-dialog-backdrop" onMouseDown={(ev) => { if (ev.target === ev.currentTarget) cerrar(); }}>
          <section className="onboarding-dialog" role="dialog" aria-modal="true" aria-labelledby="envio-dialog-title">
            <header className="onboarding-dialog-header">
              <div className="onboarding-dialog-mark"><Truck size={20} /></div>
              <div className="min-w-0 flex-1">
                <h3 id="envio-dialog-title">
                  {modal.tipo === 'enviar' && 'Marcar como enviado'}
                  {modal.tipo === 'editar' && 'Editar envío'}
                  {modal.tipo === 'entregado' && 'Confirmar entrega'}
                  {modal.tipo === 'cancelar' && 'Cancelar envío'}
                </h3>
                <p>{nombreVisible(modal.envio.nombre)}</p>
              </div>
              <button type="button" onClick={cerrar} className="onboarding-dialog-close" aria-label="Cerrar" disabled={guardando}><X size={19} /></button>
            </header>
            <div className="onboarding-dialog-body">
              {modal.tipo === 'entregado' && (
                <p className="onboarding-dialog-intro">La persona quedará marcada en el equipo como que ya tiene headmount.</p>
              )}
              {modal.tipo === 'cancelar' && (
                <p className="onboarding-dialog-intro">
                  Se quita de los envíos por hacer{modal.envio.aviso_enviado_at ? ' y se avisa por correo a operaciones' : ''}.
                </p>
              )}

              {(modal.tipo === 'enviar' || modal.tipo === 'editar') && (
                <div className="onboarding-shipping-form">
                  {modal.tipo === 'editar' && CAMPOS_DATOS.map(([k, label, ph]) => campo(k, label, ph, k === 'direccion'))}
                  {CAMPOS_GUIA.map(([k, label, ph]) => campo(k, label, ph, k === 'link_tracking'))}
                  {campo('fecha_envio', 'Fecha de envío', '', false, 'date')}
                  <label className="onboarding-field">
                    <span>Pago del envío</span>
                    <select
                      value={form.estatus_pago ?? ''}
                      onChange={(ev) => setForm((f) => ({ ...f, estatus_pago: ev.target.value as Envio['estatus_pago'] }))}
                    >
                      <option value="">Sin indicar</option>
                      <option value="pendiente">Pendiente</option>
                      <option value="pagado">Pagado</option>
                    </select>
                  </label>
                  {modal.tipo === 'editar' && (
                    <>
                      <label className="onboarding-field">
                        <span>Modo de envío</span>
                        <select
                          value={form.shipping_mode}
                          onChange={(ev) => setForm((f) => ({ ...f, shipping_mode: ev.target.value as Envio['shipping_mode'] }))}
                        >
                          <option value="cobro_destino">Cobro en destino</option>
                          <option value="envio_pagado">Envío pagado</option>
                        </select>
                      </label>
                      {campo('guia_pdf', 'Link de la guía PDF', 'https://…', true)}
                      {campo('comentario', 'Comentario', '', true)}
                    </>
                  )}
                </div>
              )}

              {formError && <div className="onboarding-form-error" role="alert"><AlertCircle size={16} />{formError}</div>}

              <button
                type="button"
                onClick={enviarModal}
                disabled={guardando}
                className={modal.tipo === 'cancelar' ? 'onboarding-danger-button envios-danger' : 'onboarding-primary-button'}
              >
                {guardando ? (
                  <><Loader2 size={17} className="animate-spin" /> Guardando…</>
                ) : (
                  <>
                    <Check size={17} />
                    {modal.tipo === 'enviar' && 'Marcar como enviado'}
                    {modal.tipo === 'editar' && 'Guardar cambios'}
                    {modal.tipo === 'entregado' && 'Sí, fue entregado'}
                    {modal.tipo === 'cancelar' && 'Cancelar envío'}
                  </>
                )}
              </button>
              {modal.tipo === 'editar' && modal.envio.estatus === 'pendiente' && modal.envio.aviso_enviado_at && (
                <p className="onboarding-privacy-note">Si cambias los datos de entrega, operaciones recibirá un correo con la versión nueva.</p>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
