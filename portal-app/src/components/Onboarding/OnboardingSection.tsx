import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Loader2,
  Package,
  RefreshCw,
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
import { showToast } from '../../lib/empowerlinkActions';
import { nombreVisible } from '../../lib/nombre';

interface Props {
  supervisorId: string;
}

type ModalState =
  | { tipo: 'aprobar'; row: OnboardingRow; paso: 'opciones' | 'envio' | 'vender' }
  | { tipo: 'eliminar'; row: OnboardingRow }
  | { tipo: 'credenciales'; row: OnboardingRow };

interface Credenciales {
  email: string | null;
  password: string | null;
  motivo: string | null;
}

/**
 * La seccion es el pipeline de onboarding: quien falta por firmar o
 * capacitarse, a quién falta aprobar el headmount y a quién generar la cuenta
 * de Minute.
 *
 * ¿La fila sigue en el pipeline?
 * - Sin recruit vinculado no hay nada que firmar ni aprobar.
 * - Con firma o capacitación pendiente entra siempre (cualquier origen).
 * - El flujo de apply entra hasta que quede la decisión de headmount y la
 *   cuenta de Minute creada. Los veteranos del roster (origen "equipo")
 *   sin pendientes NO llenan la sección.
 */
function enPipeline(row: OnboardingRow): boolean {
  if (row.recruit_id === null) return false;
  if (faltaFirma(row.flag) || faltaCapacitacion(row.flag)) return true;
  if (row.origen !== 'apply') return false;
  if (!row.decision) return true;
  return row.minute_status !== 'created';
}

export default function OnboardingSection({ supervisorId }: Props) {
  const [rows, setRows] = useState<OnboardingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState<ModalState | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [accionFila, setAccionFila] = useState<string | null>(null);
  const [credenciales, setCredenciales] = useState<Credenciales | null>(null);

  const cargar = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchOnboarding(supervisorId);
      setRows(data);
    } catch (e: any) {
      setError(e?.message || 'No se pudo cargar el onboarding');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [supervisorId]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const visibles = useMemo(() => rows.filter(enPipeline), [rows]);

  const cerrarModal = () => {
    if (guardando) return;
    setModal(null);
    setCredenciales(null);
  };

  const decidir = async (
    row: OnboardingRow,
    decision: HeadmountDecision,
    shippingMode: ShippingMode | null = null
  ) => {
    if (!row.recruit_id || guardando) return;
    setGuardando(true);
    try {
      const res = await decidirHeadmount(row.recruit_id, decision, shippingMode);
      if (!res.ok) {
        showToast(res.error || 'No se pudo guardar la decision', 'error');
        return;
      }
      showToast(`Decision guardada: ${DECISION_LABEL[decision]}`, 'success');
      setModal(null);
      await cargar();
    } finally {
      setGuardando(false);
    }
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
      if (res.status === 'already_created') {
        showToast('La cuenta de Minute ya estaba creada', 'info');
      } else if (res.status === 'created_no_password') {
        showToast(res.note || 'La cuenta ya existia en Minute', 'info');
      } else {
        showToast(`Cuenta de Minute creada: ${res.email}`, 'success');
      }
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
    setCredenciales({
      email: res.email ?? null,
      password: res.password ?? null,
      motivo: res.ok ? null : res.reason || 'Sin credenciales',
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-6 h-6 animate-spin text-rose-600" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold" style={{ color: 'var(--text)' }}>
            Onboarding
          </h2>
          <p className="text-xs text-slate-500">
            Personas registradas en EmpowerLink que aun no terminan firma, capacitacion o la
            decision de headmount.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void cargar()}
          className="chip slate no-underline"
          title="Recargar"
        >
          <RefreshCw className="w-3 h-3" />
          Recargar
        </button>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-100 rounded-xl p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-rose-700">{error}</p>
        </div>
      )}

      {visibles.length === 0 ? (
        <div className="glass rounded-xl p-8 text-center">
          <p className="text-sm text-slate-500">
            No hay nadie pendiente de firma, capacitacion o headmount.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibles.map((row) => {
            const pendienteFirma = faltaFirma(row.flag);
            const pendienteCapacitacion = faltaCapacitacion(row.flag);
            const puedeAprobar = !pendienteFirma && !!row.recruit_id;
            const minutoListo = row.minute_status === 'created';
            const creando = accionFila === row.recruit_id;

            return (
              <div key={row.recruit_id || row.participante_id || row.nombre} className="glass rounded-xl p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <b className="text-sm" style={{ color: 'var(--text)' }}>
                      {nombreVisible(row.nombre)}
                    </b>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {row.id_number ? `${row.id_number} · ` : ''}
                      {row.whatsapp || 'Sin telefono'}
                      {row.email ? ` · ${row.email}` : ''}
                    </div>
                    {row.flag && (
                      <div className="text-xs text-slate-500 mt-1">Flag: {row.flag}</div>
                    )}
                  </div>

                  <div className="lead-chips">
                    <span className={`chip ${pendienteFirma ? 'amber' : 'green'}`}>
                      {pendienteFirma ? 'Falta firma' : 'Firma lista'}
                    </span>
                    <span className={`chip ${pendienteCapacitacion ? 'amber' : 'green'}`}>
                      {pendienteCapacitacion ? 'Falta capacitacion' : 'Capacitacion lista'}
                    </span>
                    {row.contrato_firmado_at && (
                      <span className="chip slate" title="Contrato de comodato firmado en apply">
                        Contrato firmado
                      </span>
                    )}
                    {row.decision && (
                      <span className="chip blue">
                        {DECISION_LABEL[row.decision]}
                        {row.shipping_mode ? ` · ${SHIPPING_LABEL[row.shipping_mode]}` : ''}
                      </span>
                    )}
                    {row.minute_status === 'error' && (
                      <span className="chip rose" title={row.minute_error || ''}>
                        Minute con error
                      </span>
                    )}
                    {minutoListo && <span className="chip green">Cuenta Minute creada</span>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 mt-3">
                  {puedeAprobar && (
                    <button
                      type="button"
                      onClick={() => setModal({ tipo: 'aprobar', row, paso: 'opciones' })}
                      className="chip green no-underline"
                    >
                      <Check className="w-3 h-3" />
                      {row.decision ? 'Cambiar decision' : 'Aprobar'}
                    </button>
                  )}

                  {row.decision && !minutoListo && (
                    <button
                      type="button"
                      onClick={() => void generarCuenta(row)}
                      className="chip blue no-underline"
                      disabled={creando}
                    >
                      {creando ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <UserPlus className="w-3 h-3" />
                      )}
                      {creando ? 'Generando…' : 'Generar cuenta'}
                    </button>
                  )}

                  {minutoListo && (
                    <button
                      type="button"
                      onClick={() => void verCredenciales(row)}
                      className="chip slate no-underline"
                    >
                      Ver credenciales Minute
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setModal({ tipo: 'eliminar', row })}
                    className="chip rose no-underline"
                    disabled={!row.recruit_id}
                    title="Inhabilitar a la persona: deja de aparecer en el portal"
                  >
                    <Trash2 className="w-3 h-3" />
                    Eliminar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3 mb-3">
              <h3 className="text-base font-bold text-slate-900">
                {modal.tipo === 'aprobar' && 'Aprobar: headmount'}
                {modal.tipo === 'eliminar' && 'Eliminar persona'}
                {modal.tipo === 'credenciales' && 'Credenciales de Minute'}
              </h3>
              <button
                type="button"
                onClick={cerrarModal}
                className="text-slate-400 hover:text-slate-600"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500 mb-4">{nombreVisible(modal.row.nombre)}</p>

            {modal.tipo === 'aprobar' && modal.paso === 'opciones' && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setModal({ ...modal, paso: 'envio' })}
                  className="w-full text-left rounded-xl border border-slate-200 px-4 py-3 text-sm hover:bg-slate-50"
                >
                  <span className="font-semibold">Enviar headmount</span>
                  <span className="block text-xs text-slate-500">Comodato</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModal({ ...modal, paso: 'vender' })}
                  className="w-full text-left rounded-xl border border-slate-200 px-4 py-3 text-sm hover:bg-slate-50"
                >
                  <span className="font-semibold">Vender headmount</span>
                </button>
                <button
                  type="button"
                  onClick={() => void decidir(modal.row, 'propio')}
                  className="w-full text-left rounded-xl border border-slate-200 px-4 py-3 text-sm hover:bg-slate-50"
                  disabled={guardando}
                >
                  <span className="font-semibold">Ya tiene headmount</span>
                </button>
              </div>
            )}

            {modal.tipo === 'aprobar' && modal.paso === 'envio' && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => void decidir(modal.row, 'enviar', 'cobro_destino')}
                  className="w-full text-left rounded-xl border border-slate-200 px-4 py-3 text-sm hover:bg-slate-50"
                  disabled={guardando}
                >
                  <span className="font-semibold flex items-center gap-2">
                    <Package className="w-4 h-4" />
                    Enviar cobro a destino
                  </span>
                  <span className="block text-xs text-slate-500">Se paga al recibir</span>
                </button>
                <button
                  type="button"
                  onClick={() => void decidir(modal.row, 'enviar', 'envio_pagado')}
                  className="w-full text-left rounded-xl border border-slate-200 px-4 py-3 text-sm hover:bg-slate-50"
                  disabled={guardando}
                >
                  <span className="font-semibold flex items-center gap-2">
                    <Package className="w-4 h-4" />
                    Enviar con gasto de envio pago
                  </span>
                  <span className="block text-xs text-slate-500">Se paga al enviar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModal({ ...modal, paso: 'opciones' })}
                  className="w-full text-center text-xs text-slate-500 hover:text-slate-800 py-2"
                >
                  Volver
                </button>
              </div>
            )}

            {modal.tipo === 'aprobar' && modal.paso === 'vender' && (
              <div>
                {/* Modal en blanco por ahora: solo se marca la decision. */}
                <div className="flex justify-end gap-2 mt-4">
                  <button
                    type="button"
                    onClick={cerrarModal}
                    className="px-4 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-50"
                    disabled={guardando}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => void decidir(modal.row, 'vender')}
                    className="px-4 py-2 rounded-xl text-sm font-semibold bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-60"
                    disabled={guardando}
                  >
                    {guardando ? 'Guardando…' : 'Confirmar'}
                  </button>
                </div>
              </div>
            )}

            {modal.tipo === 'eliminar' && (
              <div>
                <p className="text-sm text-slate-600">
                  La persona quedara inhabilitada y dejara de aparecer en el portal.
                </p>
                <div className="flex justify-end gap-2 mt-4">
                  <button
                    type="button"
                    onClick={cerrarModal}
                    className="px-4 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-50"
                    disabled={guardando}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => void eliminar(modal.row)}
                    className="px-4 py-2 rounded-xl text-sm font-semibold bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-60"
                    disabled={guardando}
                  >
                    {guardando ? 'Eliminando…' : 'Eliminar'}
                  </button>
                </div>
              </div>
            )}

            {modal.tipo === 'credenciales' && (
              <div className="space-y-2">
                {!credenciales ? (
                  <div className="flex items-center gap-2 text-sm text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Cargando…
                  </div>
                ) : credenciales.motivo ? (
                  <p className="text-sm text-slate-600">{credenciales.motivo}</p>
                ) : (
                  <div className="space-y-1 text-sm">
                    <p>
                      <span className="text-slate-500">Correo: </span>
                      <b>{credenciales.email || '—'}</b>
                    </p>
                    <p>
                      <span className="text-slate-500">Clave: </span>
                      <b>{credenciales.password || '—'}</b>
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
