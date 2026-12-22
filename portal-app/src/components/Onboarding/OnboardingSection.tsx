import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Loader2,
  MapPin,
  Monitor,
  Package,
  Phone,
  RefreshCw,
  Send,
  ShoppingBag,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  DECISION_LABEL,
  SHIPPING_LABEL,
  decidirHeadmount,
  eliminarOnboarding,
  faltaCapacitacion,
  faltaFirma,
  fetchOnboarding,
  generarCuentaMinute,
  leerCredencialesMinute,
  type HeadmountDecision,
  type OnboardingRow,
  type ShippingMode,
} from '../../lib/onboarding';
import { anunciarCambioEnvios, fetchEnvios, type Envio } from '../../lib/envios';
import { showToast } from '../../lib/empowerlinkActions';
import { nombreVisible } from '../../lib/nombre';
import './onboarding.css';

interface Props {
  supervisorId: string;
  /** Abre la sección Envíos (contador y seguimiento). */
  onVerEnvios?: () => void;
}

type EnvioDetails = {
  nombre: string;
  cedula: string;
  telefono: string;
  direccion: string;
  estado: string;
  municipio: string;
  parroquia: string;
  oficinaZoom: string;
};

type ModalState =
  | { tipo: 'aprobar'; row: OnboardingRow; paso: 'opciones' | 'envio' }
  | { tipo: 'confirmacion'; row: OnboardingRow; decision: HeadmountDecision; shippingMode: ShippingMode | null; mensaje: string }
  | { tipo: 'eliminar'; row: OnboardingRow }
  | { tipo: 'credenciales'; row: OnboardingRow };

interface Credenciales {
  email: string | null;
  password: string | null;
  motivo: string | null;
}

function enPipeline(row: OnboardingRow): boolean {
  if (row.recruit_id === null) return false;
  if (faltaFirma(row.flag) || faltaCapacitacion(row.flag)) return true;
  if (row.origen !== 'apply') return false;
  if (!row.decision) return true;
  return row.minute_status !== 'created';
}

const FORM_EMPTY: EnvioDetails = {
  nombre: '', cedula: '', telefono: '', direccion: '', estado: '', municipio: '', parroquia: '', oficinaZoom: '',
};

/** Si ya hay un envío, se parte de sus datos (pueden estar corregidos). */
function detailsFor(row: OnboardingRow, envio?: Envio): EnvioDetails {
  return {
    nombre: envio?.nombre || row.nombre || '', cedula: envio?.cedula || row.id_number || '',
    telefono: envio?.telefono || row.whatsapp || '', direccion: envio?.direccion || row.address || '',
    estado: envio?.estado || row.estado || '', municipio: envio?.municipio || row.municipio || '',
    parroquia: envio?.parroquia || row.parroquia || '', oficinaZoom: envio?.oficina_zoom || row.zoom_office || '',
  };
}

const ENVIO_CHIP: Record<Envio['estatus'], [string, string]> = {
  pendiente: ['amber', 'Envío por hacer'],
  enviado: ['blue', 'Envío en camino'],
  entregado: ['green', 'Headmount entregado'],
  cancelado: ['gray', 'Envío cancelado'],
};

function construirMensaje(
  row: OnboardingRow,
  decision: HeadmountDecision,
  shippingMode: ShippingMode | null,
  details?: EnvioDetails,
): string {
  const persona = nombreVisible(row.nombre);
  const lineas = [
    '📦 *Actualización de onboarding — Headmount*',
    '',
    `*Respuesta del supervisor:* ${DECISION_LABEL[decision]}`,
    `*Persona:* ${persona}`,
  ];
  if (decision === 'enviar' && shippingMode && details) {
    lineas.push(
      `*Modalidad de envío:* ${SHIPPING_LABEL[shippingMode]}`,
      '',
      '*Datos para el envío:*',
      `• Nombre y apellido: ${details.nombre}`,
      `• Cédula: ${details.cedula}`,
      `• Teléfono: ${details.telefono}`,
      `• Dirección general: ${details.direccion}`,
      `• Estado: ${details.estado}`,
      `• Municipio: ${details.municipio}`,
      `• Parroquia: ${details.parroquia}`,
      `• Oficina de retiro ZOOM: ${details.oficinaZoom}`,
    );
  }
  return lineas.join('\n');
}

/**
 * Pipeline de onboarding del equipo: firma, capacitación, decisión de headmount
 * y creación de la cuenta de Minute.
 */
export default function OnboardingSection({ supervisorId, onVerEnvios }: Props) {
  const [rows, setRows] = useState<OnboardingRow[]>([]);
  const [envios, setEnvios] = useState<Map<string, Envio>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState<ModalState | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [accionFila, setAccionFila] = useState<string | null>(null);
  const [credenciales, setCredenciales] = useState<Credenciales | null>(null);
  const [shippingMode, setShippingMode] = useState<ShippingMode | null>(null);
  const [envioDetails, setEnvioDetails] = useState<EnvioDetails>(FORM_EMPTY);
  const [formError, setFormError] = useState('');

  const cargar = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRows(await fetchOnboarding(supervisorId));
    } catch (e: any) {
      setError(e?.message || 'No se pudo cargar el onboarding');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [supervisorId]);

  useEffect(() => { void cargar(); }, [cargar]);

  const cargarEnvios = useCallback(async () => {
    try {
      setEnvios(new Map((await fetchEnvios()).map((e) => [e.recruit_id, e])));
    } catch (e) {
      console.error('[onboarding] envios:', e);
    }
  }, []);

  useEffect(() => { void cargarEnvios(); }, [cargarEnvios]);

  useEffect(() => {
    if (!modal) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !guardando) cerrarModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [modal, guardando]);

  const visibles = useMemo(() => rows.filter(enPipeline), [rows]);
  const cerrarModal = () => {
    if (guardando) return;
    setModal(null);
    setCredenciales(null);
    setFormError('');
  };

  const abrirAprobacion = (row: OnboardingRow) => {
    setShippingMode(null);
    setEnvioDetails(detailsFor(row, envios.get(row.recruit_id || '')));
    setFormError('');
    setModal({ tipo: 'aprobar', row, paso: 'opciones' });
  };

  const decidir = async (
    row: OnboardingRow,
    decision: HeadmountDecision,
    mode: ShippingMode | null = null,
    details?: EnvioDetails,
  ) => {
    if (!row.recruit_id || guardando) return;
    setGuardando(true);
    try {
      const res = await decidirHeadmount(row.recruit_id, decision, mode, details && {
        nombre: details.nombre, cedula: details.cedula, telefono: details.telefono,
        direccion: details.direccion, estado: details.estado, municipio: details.municipio,
        parroquia: details.parroquia, oficina_zoom: details.oficinaZoom,
      });
      if (!res.ok) {
        showToast(res.error || 'No se pudo guardar la decisión', 'error');
        return;
      }
      const mensaje = construirMensaje(row, decision, mode, details);
      showToast(`Respuesta guardada: ${DECISION_LABEL[decision]}`, 'success');
      setModal({ tipo: 'confirmacion', row, decision, shippingMode: mode, mensaje });
      // Refresca la fila en segundo plano sin desmontar el modal de confirmación.
      void fetchOnboarding(supervisorId).then(setRows).catch((e: any) => {
        console.error('[onboarding] refresh after decision:', e);
      });
      void cargarEnvios();
      anunciarCambioEnvios();
    } finally {
      setGuardando(false);
    }
  };

  const confirmarEnvio = () => {
    const campos: [keyof EnvioDetails, string][] = [
      ['nombre', 'nombre y apellido'], ['cedula', 'cédula'], ['telefono', 'teléfono'],
      ['direccion', 'dirección general'], ['estado', 'estado'], ['municipio', 'municipio'],
      ['parroquia', 'parroquia'], ['oficinaZoom', 'oficina de retiro ZOOM'],
    ];
    const faltantes = campos.filter(([key]) => !envioDetails[key].trim()).map(([, label]) => label);
    if (!shippingMode) {
      setFormError('Selecciona cómo se pagará el envío.');
      return;
    }
    if (faltantes.length) {
      setFormError(`Completa estos datos: ${faltantes.join(', ')}.`);
      return;
    }
    if (!/^\+?[\d\s()-]{7,20}$/.test(envioDetails.telefono.trim())) {
      setFormError('Verifica el formato del teléfono.');
      return;
    }
    setFormError('');
    if (modal?.tipo === 'aprobar') void decidir(modal.row, 'enviar', shippingMode, envioDetails);
  };

  const eliminar = async (row: OnboardingRow) => {
    if (!row.recruit_id || guardando) return;
    setGuardando(true);
    try {
      const res = await eliminarOnboarding(row.recruit_id);
      if (!res.ok) {
        showToast(res.error || 'No se pudo eliminar', 'error');
        return;
      }
      showToast(`${nombreVisible(row.nombre)} ya no aparece en el portal`, 'success');
      setModal(null);
      anunciarCambioEnvios();
      await cargar();
    } finally {
      setGuardando(false);
    }
  };

  const generarCuenta = async (row: OnboardingRow) => {
    if (!row.recruit_id || accionFila) return;
    setAccionFila(row.recruit_id);
    try {
      const res = await generarCuentaMinute(row.recruit_id);
      if (!res.ok) {
        showToast(res.error || 'No se pudo crear la cuenta de Minute', 'error');
        await cargar();
        return;
      }
      if (res.status === 'already_created') showToast('La cuenta de Minute ya estaba creada', 'info');
      else if (res.status === 'created_no_password') showToast(res.note || 'La cuenta ya existía en Minute', 'info');
      else showToast(`Cuenta de Minute creada: ${res.email}`, 'success');
      await cargar();
    } finally {
      setAccionFila(null);
    }
  };

  const verCredenciales = async (row: OnboardingRow) => {
    if (!row.recruit_id) return;
    setModal({ tipo: 'credenciales', row });
    setCredenciales(null);
    const res = await leerCredencialesMinute(row.recruit_id);
    setCredenciales({ email: res.email ?? null, password: res.password ?? null, motivo: res.ok ? null : res.reason || 'Sin credenciales' });
  };

  if (loading) {
    return <div className="flex items-center justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-rose-600" /></div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold" style={{ color: 'var(--text)' }}>Onboarding</h2>
          <p className="text-xs text-slate-500">Personas pendientes de firma, capacitación o decisión de headmount.</p>
        </div>
        <button type="button" onClick={() => void cargar()} className="chip slate no-underline" title="Recargar">
          <RefreshCw className="w-3 h-3" /> Recargar
        </button>
      </div>

      {error && <div className="bg-rose-50 border border-rose-100 rounded-xl p-4 flex items-start gap-3"><AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" /><p className="text-sm text-rose-700">{error}</p></div>}

      {visibles.length === 0 ? (
        <div className="glass rounded-xl p-8 text-center"><p className="text-sm text-slate-500">No hay nadie pendiente de firma, capacitación o headmount.</p></div>
      ) : (
        <div className="space-y-3">
          {visibles.map((row) => {
            const pendienteFirma = faltaFirma(row.flag);
            const pendienteCapacitacion = faltaCapacitacion(row.flag);
            const puedeAprobar = !pendienteFirma && !!row.recruit_id;
            const minutoListo = row.minute_status === 'created';
            const creando = accionFila === row.recruit_id;
            const envio = envios.get(row.recruit_id || '');
            return (
              <div key={row.recruit_id || row.participante_id || row.nombre} className="glass rounded-xl p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <b className="text-sm" style={{ color: 'var(--text)' }}>{nombreVisible(row.nombre)}</b>
                    <div className="text-xs text-slate-500 mt-0.5 break-words">
                      {row.id_number ? `${row.id_number} · ` : ''}{row.whatsapp || 'Sin teléfono'}{row.email ? ` · ${row.email}` : ''}
                    </div>
                    {row.flag && <div className="text-xs text-slate-500 mt-1">Flag: {row.flag}</div>}
                  </div>
                  <div className="lead-chips">
                    <span className={`chip ${pendienteFirma ? 'amber' : 'green'}`}>{pendienteFirma ? 'Falta firma' : 'Firma lista'}</span>
                    <span className={`chip ${pendienteCapacitacion ? 'amber' : 'green'}`}>{pendienteCapacitacion ? 'Falta capacitación' : 'Capacitación lista'}</span>
                    {row.contrato_firmado_at && <span className="chip slate">Contrato firmado</span>}
                    {row.decision && <span className="chip blue">{DECISION_LABEL[row.decision]}{row.shipping_mode ? ` · ${SHIPPING_LABEL[row.shipping_mode]}` : ''}</span>}
                    {envio && row.decision === 'enviar' && <span className={`chip ${ENVIO_CHIP[envio.estatus][0]}`}>{ENVIO_CHIP[envio.estatus][1]}</span>}
                    {row.minute_status === 'error' && <span className="chip rose" title={row.minute_error || ''}>Minute con error</span>}
                    {minutoListo && <span className="chip green">Cuenta Minute creada</span>}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-3">
                  {puedeAprobar && <button type="button" onClick={() => abrirAprobacion(row)} className="chip green no-underline"><Check className="w-3 h-3" />{row.decision ? 'Cambiar decisión' : 'Aprobar'}</button>}
                  {row.decision && !minutoListo && <button type="button" onClick={() => void generarCuenta(row)} className="chip blue no-underline" disabled={creando}>{creando ? <Loader2 className="w-3 h-3 animate-spin" /> : <UserPlus className="w-3 h-3" />}{creando ? 'Generando…' : 'Generar cuenta'}</button>}
                  {minutoListo && <button type="button" onClick={() => void verCredenciales(row)} className="chip slate no-underline">Ver credenciales Minute</button>}
                  <button type="button" onClick={() => setModal({ tipo: 'eliminar', row })} className="chip rose no-underline" disabled={!row.recruit_id} title="Inhabilitar a la persona: deja de aparecer en el portal"><Trash2 className="w-3 h-3" />Eliminar</button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modal && (
        <div className="onboarding-dialog-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) cerrarModal(); }}>
          <section className="onboarding-dialog" role="dialog" aria-modal="true" aria-labelledby="onboarding-dialog-title">
            <header className="onboarding-dialog-header">
              <div className="onboarding-dialog-mark"><Monitor size={20} /></div>
              <div className="min-w-0 flex-1">
                <h3 id="onboarding-dialog-title">
                  {modal.tipo === 'aprobar' && (modal.paso === 'envio' ? 'Datos para el envío' : 'Decisión de headmount')}
                  {modal.tipo === 'confirmacion' && 'Respuesta registrada'}
                  {modal.tipo === 'eliminar' && 'Eliminar persona'}
                  {modal.tipo === 'credenciales' && 'Credenciales de Minute'}
                </h3>
                <p>{nombreVisible(modal.row.nombre)}</p>
              </div>
              <button type="button" onClick={cerrarModal} className="onboarding-dialog-close" aria-label="Cerrar" disabled={guardando}><X size={19} /></button>
            </header>

            {modal.tipo === 'aprobar' && modal.paso === 'opciones' && (
              <div className="onboarding-dialog-body">
                <p className="onboarding-dialog-intro">Elige qué respuesta debe quedar registrada para esta persona.</p>
                <div className="onboarding-choice-list">
                  <button type="button" className="onboarding-choice" onClick={() => { setShippingMode(null); setModal({ ...modal, paso: 'envio' }); }}>
                    <span className="onboarding-choice-icon blue"><Package size={20} /></span><span><b>Enviar headmount</b><small>Coordinar envío y datos de entrega</small></span><span className="onboarding-choice-arrow">›</span>
                  </button>
                  <button type="button" className="onboarding-choice" onClick={() => void decidir(modal.row, 'vender')} disabled={guardando}>
                    <span className="onboarding-choice-icon amber"><ShoppingBag size={20} /></span><span><b>Vender headmount</b><small>Registrar que la persona lo comprará</small></span><span className="onboarding-choice-arrow">›</span>
                  </button>
                  <button type="button" className="onboarding-choice" onClick={() => void decidir(modal.row, 'propio')} disabled={guardando}>
                    <span className="onboarding-choice-icon green"><CheckCircle2 size={20} /></span><span><b>Ya tiene headmount</b><small>Registrar que ya cuenta con uno</small></span><span className="onboarding-choice-arrow">›</span>
                  </button>
                </div>
                {guardando && <div className="onboarding-saving"><Loader2 size={17} className="animate-spin" /> Guardando respuesta…</div>}
              </div>
            )}

            {modal.tipo === 'aprobar' && modal.paso === 'envio' && (
              <div className="onboarding-dialog-body onboarding-shipping-body">
                <button type="button" className="onboarding-back" onClick={() => { setFormError(''); setModal({ ...modal, paso: 'opciones' }); }}><ArrowLeft size={15} /> Volver a las opciones</button>
                <p className="onboarding-dialog-intro">Confirma quién asume el costo del envío y revisa los datos de entrega.</p>
                <div className="onboarding-shipping-options" role="radiogroup" aria-label="Modalidad de pago del envío">
                  <button type="button" role="radio" aria-checked={shippingMode === 'cobro_destino'} className={`onboarding-shipping-option ${shippingMode === 'cobro_destino' ? 'selected' : ''}`} onClick={() => { setShippingMode('cobro_destino'); setFormError(''); }}>
                    <span className="onboarding-radio" /><span><b>Cobro a destino</b><small>La persona paga al recibir</small></span>
                  </button>
                  <button type="button" role="radio" aria-checked={shippingMode === 'envio_pagado'} className={`onboarding-shipping-option ${shippingMode === 'envio_pagado' ? 'selected' : ''}`} onClick={() => { setShippingMode('envio_pagado'); setFormError(''); }}>
                    <span className="onboarding-radio" /><span><b>Envío pagado</b><small>El envío se paga por adelantado</small></span>
                  </button>
                </div>
                <div className="onboarding-form-heading"><MapPin size={16} /><span>Datos de la persona</span><small>Todos los campos son obligatorios</small></div>
                <div className="onboarding-shipping-form">
                  {([
                    ['nombre', 'Nombre y apellido', 'Ej. María Pérez'], ['cedula', 'Cédula', 'V-12345678'],
                    ['telefono', 'Teléfono', '+58 412 1234567'], ['direccion', 'Dirección general', 'Calle, sector, punto de referencia'],
                    ['estado', 'Estado', 'Estado'], ['municipio', 'Municipio', 'Municipio'],
                    ['parroquia', 'Parroquia', 'Parroquia'], ['oficinaZoom', 'Oficina de retiro ZOOM', 'Nombre de la oficina'],
                  ] as [keyof EnvioDetails, string, string][]).map(([key, label, placeholder]) => (
                    <label key={key} className={`onboarding-field ${key === 'direccion' ? 'wide' : ''}`}>
                      <span>{label}</span>
                      <input value={envioDetails[key]} onChange={(e) => { setEnvioDetails((prev) => ({ ...prev, [key]: e.target.value })); setFormError(''); }} placeholder={placeholder} autoComplete="off" />
                    </label>
                  ))}
                </div>
                {formError && <div className="onboarding-form-error" role="alert"><AlertCircle size={16} />{formError}</div>}
                <button type="button" onClick={confirmarEnvio} className="onboarding-primary-button" disabled={guardando}>
                  {guardando ? <><Loader2 size={17} className="animate-spin" /> Guardando…</> : <><Check size={17} /> Guardar respuesta</>}
                </button>
                <p className="onboarding-privacy-note">Al guardar, queda en Envíos y operaciones recibe un correo con estos datos.</p>
              </div>
            )}

            {modal.tipo === 'confirmacion' && (
              <div className="onboarding-dialog-body">
                <div className="onboarding-success"><CheckCircle2 size={22} /><div><b>{DECISION_LABEL[modal.decision]}</b><small>{modal.decision === 'enviar' ? 'El envío quedó registrado en Envíos y se avisa por correo a operaciones.' : 'La selección del supervisor se guardó correctamente.'}</small></div></div>
                {modal.decision === 'enviar' && modal.shippingMode && <div className="onboarding-confirm-shipping"><Package size={16} />{SHIPPING_LABEL[modal.shippingMode]}</div>}
                {modal.decision === 'enviar' && onVerEnvios && <button type="button" className="onboarding-primary-button" onClick={() => { setModal(null); onVerEnvios(); }}><Package size={17} /> Ver en Envíos</button>}
                <div className="onboarding-whatsapp-note"><Phone size={17} /><span>{modal.decision === 'enviar' ? 'Si además quieres avisar por WhatsApp, el mensaje con los datos está listo.' : 'El mensaje de WhatsApp con la respuesta está listo.'}</span></div>
                <a className={modal.decision === 'enviar' ? 'onboarding-secondary-button' : 'onboarding-whatsapp-button'} href={`https://wa.me/584128913842?text=${encodeURIComponent(modal.mensaje)}`} target="_blank" rel="noopener noreferrer" onClick={() => setModal(null)}><Send size={17} /> {modal.decision === 'enviar' ? 'Enviar también por WhatsApp' : 'Abrir WhatsApp y enviar'}</a>
                <button type="button" className="onboarding-secondary-button" onClick={cerrarModal}>Listo, cerrar</button>
              </div>
            )}

            {modal.tipo === 'eliminar' && (
              <div className="onboarding-dialog-body"><p className="onboarding-dialog-intro">La persona quedará inhabilitada y dejará de aparecer en el portal.</p><div className="onboarding-dialog-actions"><button type="button" className="onboarding-secondary-button" onClick={cerrarModal} disabled={guardando}>Cancelar</button><button type="button" className="onboarding-danger-button" onClick={() => void eliminar(modal.row)} disabled={guardando}>{guardando ? 'Eliminando…' : 'Eliminar'}</button></div></div>
            )}

            {modal.tipo === 'credenciales' && (
              <div className="onboarding-dialog-body">
                {!credenciales ? <div className="onboarding-saving"><Loader2 size={17} className="animate-spin" /> Cargando…</div> : credenciales.motivo ? <p className="onboarding-dialog-intro">{credenciales.motivo}</p> : <div className="onboarding-credentials"><p>Correo <b>{credenciales.email || '—'}</b></p><p>Clave <b>{credenciales.password || '—'}</b></p></div>}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
