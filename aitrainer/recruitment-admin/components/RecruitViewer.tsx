import { useState } from "react";
import { useRecruitViewer } from "@/hooks/useRecruitViewer";
import { paymentLinkFor, type PaymentMethodRow, type HeadmountContractRow } from "@/lib/supabase";

/**
 * Resumen del contrato de comodato en una linea.
 *
 * Solo dice SI firmo y CUANDO. La fecha importa mas que el documento: lo que el
 * reclutador necesita de un vistazo es "esta persona ya firmo, no tengo que
 * pedirlo", y la imagen de la firma vive en el modal de detalle, donde no
 * estorba a la lectura de la tabla.
 *
 * La celda vacia (`—`) y "sin firmar" son cosas distintas a proposito: la
 * primera es "nunca llego a este paso" y la segunda es "llego pero no firmo".
 * Con el filtro "solo sin firmar" la diferencia importa.
 */
function ContractBadge({ row }: { row?: HeadmountContractRow }) {
  if (!row) {
    return <span className="text-pastel-muted text-xs" title="Nunca llegó al paso del contrato">—</span>;
  }
  if (!row.signed_at) {
    return (
      <span className="chip" style={{ background: "rgba(192,38,78,0.12)" }} title="Llegó al paso pero no firmó">
        Sin firmar
      </span>
    );
  }
  const dia = new Date(row.signed_at).toLocaleDateString("es-VE");
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="chip" style={{ background: "rgba(22,163,107,0.16)" }}>
        Firmado
      </span>
      <span className="mono text-xs text-pastel-muted">{dia}</span>
    </span>
  );
}

/**
 * Resumen de una sola linea del metodo de pago.
 *
 * Se leen tres cosas de un vistazo: si lo mando, si esta bloqueado, y las
 * ultimas cuatro. El ID completo NO se muestra en la tabla: la tabla es
 * larga, se lee de reojo, y mostrar el dato entero ahi multiplica las
 * veces que aparece en una pantalla que se puede compartir o dejar abierta.
 * El completo esta en el modal de detalle.
 */
function PaymentBadge({ row }: { row?: PaymentMethodRow }) {
  if (!row) {
    return <span className="text-pastel-muted text-xs">—</span>;
  }

  if (row.status === "submitted" && row.binance_id) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <span className="chip" style={{ background: "rgba(22,163,107,0.16)" }}>
          Enviado
        </span>
        <span className="mono text-xs text-pastel-muted">
          ···{row.binance_id.slice(-4)}
        </span>
        {row.locked && (
          <span title="Bloqueado: no se puede editar sin desbloquearlo" className="text-xs">
            🔒
          </span>
        )}
      </span>
    );
  }

  if (row.status === "skipped") {
    return (
      <span className="chip" style={{ background: "rgba(199,119,0,0.18)" }}>
        Omitió
      </span>
    );
  }

  return (
    <span className="chip" style={{ background: "rgba(192,38,78,0.12)" }}>
      Pendiente
    </span>
  );
}

export default function RecruitViewer() {
  const {
    recruits,
    payments,
    contracts,
    signatureUrls,
    loading,
    error,
    filters,
    setFilters,
    approveRecruit,
    rejectRecruit,
    toggleLock,
    regenerateLink,
    openContractPdf,
    resolveSignature,
    refetch,
  } = useRecruitViewer();
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const filteredRecruits = recruits.filter((r) => {
    if (filters.status && r.status !== filters.status) return false;
    if (filters.recruiter && r.recruiter_id !== filters.recruiter) return false;
    // El filtro de pago mira SI la fila tiene un ID, no el texto. Por eso
    // `payments` tiene que estar a mano aqui y no dentro de la fila.
    if (filters.payment === "pending" && payments[r.id]?.status === "submitted") {
      return false;
    }
    if (filters.payment === "sent" && payments[r.id]?.status !== "submitted") {
      return false;
    }
    if (filters.payment === "locked" && !payments[r.id]?.locked) return false;
    // El del contrato mira SI hay `signed_at`. Quien nunca llego al paso y
    // quien llego pero no firmo se separan con el filtro "sin firmar" porque
    // son dos situaciones distintas: a la primera no hay que preguntarle nada,
    // a la segunda si.
    if (filters.contract === "unsigned" && contracts[r.id]?.signed_at) return false;
    if (filters.contract === "signed" && !contracts[r.id]?.signed_at) return false;
    if (filters.search) {
      const s = filters.search.toLowerCase();
      return r.full_name?.toLowerCase().includes(s) || r.email?.toLowerCase().includes(s);
    }
    return true;
  });

  const copyLink = async (recruitId: string) => {
    const row = payments[recruitId];
    if (!row) return;
    try {
      await navigator.clipboard.writeText(paymentLinkFor(recruitId, row.payment_token));
      setCopiedId(recruitId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      /* sin permiso de portapapeles */
    }
  };

  const handleToggleLock = async (recruitId: string, locked: boolean) => {
    setBusyId(recruitId);
    await toggleLock(recruitId, locked);
    setBusyId(null);
  };

  const handleRegenerate = async (recruitId: string) => {
    setBusyId(recruitId);
    await regenerateLink(recruitId);
    setBusyId(null);
  };

  const handleReject = async (recruitId: string) => {
    setRejectingId(recruitId);
    const result = await rejectRecruit(recruitId, rejectReason || "Rechazado por admin");
    setRejectingId(null);
    setRejectReason("");
    if (result.ok) {
      await refetch();
    }
  };

  const handleApprove = async (recruitId: string) => {
    const result = await approveRecruit(recruitId);
    if (result.ok) {
      await refetch();
    }
  };

  const detailRecruit = recruits.find((r) => r.id === detailId);
  const detailPayment = detailId ? payments[detailId] : undefined;
  const detailContract = detailId ? contracts[detailId] : undefined;

  return (
    <div className="space-y-6">
      <div className="bg-white/80 border border-pastel-blue/40 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-pastel-text">Todos los Recruits</h2>
        </div>
        {error && (
          <div className="mb-4 p-4 rounded-xl text-sm" style={{ background: "rgba(192,38,78,0.12)", border: "1px solid rgba(192,38,78,0.3)", color: "var(--bad)" }}>
            {error}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <input
            className="field max-w-[200px]"
            type="text"
            placeholder="Buscar..."
            value={filters.search}
            onChange={(e) => setFilters({ search: e.target.value })}
          />
          <select
            className="field max-w-[160px]"
            value={filters.status}
            onChange={(e) => setFilters({ status: e.target.value })}
          >
            <option value="">Todos los status</option>
            <option value="new">new</option>
            <option value="approved">approved</option>
            <option value="rejected">rejected</option>
            <option value="in_progress">in_progress</option>
          </select>
          <select
            className="field max-w-[180px]"
            value={filters.payment}
            onChange={(e) => setFilters({ payment: e.target.value })}
            aria-label="Filtrar por estado del método de pago"
          >
            <option value="">Pago: todos</option>
            <option value="pending">Pago: pendiente u omitido</option>
            <option value="sent">Pago: enviado</option>
            <option value="locked">Pago: bloqueado</option>
          </select>
          <select
            className="field max-w-[180px]"
            value={filters.contract}
            onChange={(e) => setFilters({ contract: e.target.value })}
            aria-label="Filtrar por estado del contrato de comodato"
          >
            <option value="">Contrato: todos</option>
            <option value="unsigned">Contrato: sin firmar</option>
            <option value="signed">Contrato: firmado</option>
          </select>
          <button onClick={refetch} className="btn btn-ghost text-xs">Actualizar</button>
        </div>
        {loading && (
          <div className="flex items-center justify-center py-8">
            <div className="w-8 h-8 border-4 border-pastel-blue border-t-transparent rounded-full animate-spin" />
          </div>
        )}
        {!loading && filteredRecruits.length === 0 && (
          <p className="text-pastel-muted text-sm text-center py-8">No se encontraron recruits.</p>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-pastel-muted text-[10px] uppercase tracking-wider">
                <th className="p-2">Nombre</th>
                <th className="p-2">Email</th>
                <th className="p-2">Device</th>
                <th className="p-2">Status</th>
                <th className="p-2">Pago</th>
                <th className="p-2">Contrato</th>
                <th className="p-2">Link</th>
                <th className="p-2">Score</th>
                <th className="p-2">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filteredRecruits.map((r) => (
                <tr key={r.id} className="border-t border-pastel-blue/20 hover:bg-pastel-sky/5">
                  <td className="p-2 text-pastel-text font-medium">{r.full_name}</td>
                  <td className="p-2 text-pastel-muted">{r.email}</td>
                  <td className="p-2 text-pastel-muted">{r.phone_model}</td>
                  <td className="p-2"><span className="chip">{r.status}</span></td>
                  <td className="p-2"><PaymentBadge row={payments[r.id]} /></td>
                  <td className="p-2"><ContractBadge row={contracts[r.id]} /></td>
                  <td className="p-2">
                    {payments[r.id] ? (
                      <button
                        onClick={() => void copyLink(r.id)}
                        className="btn btn-ghost text-xs"
                        title="Copiar el enlace para que el candidato registre su Binance ID"
                      >
                        {copiedId === r.id ? "¡Copiado!" : "Copiar"}
                      </button>
                    ) : (
                      <span className="text-pastel-muted text-xs">—</span>
                    )}
                  </td>
                  <td className="p-2 text-pastel-muted">{r.score_test ?? "-"}</td>
                  <td className="p-2">
                    <div className="flex gap-2">
                      <button
                    onClick={() => {
                      setDetailId(r.id);
                      // La firma se pide al ABRIR el modal, no al pintar la
                      // tabla. Son decenas de imagenes y hacen falta solo
                      // cuando alguien mira UN recruit en detalle.
                      void resolveSignature(r.id);
                    }}
                    className="btn btn-ghost text-xs"
                  >
                    Ver
                  </button>
                      {r.status === "new" && (
                        <button onClick={() => handleApprove(r.id)} className="btn btn-primary text-xs">Aprobar</button>
                      )}
                      {(r.status === "new" || r.status === "in_progress") && (
                        <button
                          onClick={() => setRejectingId(r.id)}
                          className="btn btn-ghost text-xs"
                          style={{ borderColor: "rgba(192,38,78,0.3)", color: "var(--bad)" }}
                        >
                          Rechazar
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {rejectingId && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="glass rounded-2xl p-6 w-full max-w-md">
            <h3 className="text-lg font-bold text-pastel-text mb-4">Rechazar Recruit</h3>
            <textarea
              className="field mb-4"
              rows={3}
              placeholder="Razón del rechazo..."
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />
            <div className="flex gap-3">
              <button
                onClick={() => handleReject(rejectingId)}
                className="btn btn-primary"
                style={{ borderColor: "rgba(192,38,78,0.3)" }}
              >
                Confirmar Rechazo
              </button>
              <button
                onClick={() => { setRejectingId(null); setRejectReason(""); }}
                className="btn btn-ghost"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {detailId && detailRecruit && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="glass rounded-2xl p-6 w-full max-w-lg max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-pastel-text">Detalle del Recruit</h3>
              <button onClick={() => setDetailId(null)} className="btn btn-ghost text-xs">Cerrar</button>
            </div>
            <div className="space-y-2 text-sm">
              {/* ---- Metodo de pago: aca SI va el ID completo ---- */}
              <div
                className="p-4 rounded-xl mb-3"
                style={{
                  background: "rgba(183,156,255,0.12)",
                  border: "1px solid rgba(114,87,199,0.18)",
                }}
              >
                <p className="font-bold mb-2 text-pastel-text">Método de pago</p>

                {!detailPayment ? (
                  <p className="text-xs" style={{ color: "var(--muted)" }}>
                    Este candidato todavía no tiene registro de método de pago.
                  </p>
                ) : (
                  <>
                    <div className="flex justify-between text-xs border-b border-pastel-blue/20 pb-1 mb-1">
                      <span className="text-pastel-muted">Binance ID</span>
                      <span className="mono font-bold text-pastel-text">
                        {detailPayment.binance_id || "— (pendiente)"}
                      </span>
                    </div>
                    <div className="flex justify-between text-xs border-b border-pastel-blue/20 pb-1 mb-1">
                      <span className="text-pastel-muted">Estado</span>
                      <span className="text-pastel-text">
                        {detailPayment.status}
                        {detailPayment.skipped ? " (omitió)" : ""}
                      </span>
                    </div>
                    <div className="flex justify-between text-xs border-b border-pastel-blue/20 pb-1 mb-1">
                      <span className="text-pastel-muted">Candado</span>
                      <span className="text-pastel-text">
                        {detailPayment.locked ? "🔒 bloqueado" : "abierto (editable)"}
                      </span>
                    </div>
                    <div className="flex justify-between text-xs border-b border-pastel-blue/20 pb-1 mb-3">
                      <span className="text-pastel-muted">Envió el enlace</span>
                      <span className="text-pastel-text">
                        {detailPayment.payment_token_used_at
                          ? new Date(detailPayment.payment_token_used_at).toLocaleString("es-VE")
                          : "todavía no"}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => void copyLink(detailId!)}
                        className="btn btn-primary text-xs"
                      >
                        {copiedId === detailId ? "¡Copiado!" : "Copiar enlace"}
                      </button>

                      <button
                        onClick={() =>
                          void handleToggleLock(
                            detailId!,
                            !detailPayment.locked
                          )
                        }
                        disabled={busyId === detailId}
                        className="btn btn-ghost text-xs"
                      >
                        {detailPayment.locked ? "Desbloquear" : "Bloquear"}
                      </button>

                      <button
                        onClick={() => void handleRegenerate(detailId!)}
                        disabled={busyId === detailId}
                        className="btn btn-ghost text-xs"
                        title="Invalida el enlace ya enviado y genera uno nuevo"
                      >
                        Regenerar enlace
                      </button>
                    </div>

                    {!detailPayment.locked && detailPayment.binance_id && (
                      <p className="text-xs mt-2" style={{ color: "var(--warn)" }}>
                        Está desbloqueado: el candidato puede cambiar su Binance ID
                        con el enlace que le mandaste.
                      </p>
                    )}
                  </>
                )}
              </div>

              {/* ---- Contrato de comodato: aca va la firma y el PDF ---- */}
              {/* Va DESPUES del metodo de pago y ANTES del volcado de todos los
                  campos: es lo que el reclutador mira cuando tiene una duda
                  ("firmo esto?"), y por eso esta arriba y no al final de la
                  lista, donde quedaria debajo de veinte filas de PII. */}
              <div className="rounded-2xl p-4 mb-4 bg-pastel-sky/5 border border-pastel-blue/20">
                <p className="font-bold mb-2 text-pastel-text">Contrato de comodato</p>

                {!detailContract || !detailContract.signed_at ? (
                  <p className="text-sm text-pastel-muted">
                    Este candidato todavía no firmó el contrato de comodato.
                  </p>
                ) : (
                  <>
                    <div className="flex justify-between text-xs border-b border-pastel-blue/20 pb-1 mb-1">
                      <span className="text-pastel-muted">Firmó</span>
                      <span className="text-pastel-text">
                        {new Date(detailContract.signed_at).toLocaleString("es-VE")}
                      </span>
                    </div>
                    <div className="flex justify-between text-xs border-b border-pastel-blue/20 pb-1 mb-1">
                      <span className="text-pastel-muted">Documento</span>
                      <span className="mono text-pastel-text text-[11px]">
                        {detailContract.document_version}
                      </span>
                    </div>
                    {detailContract.ip_address && (
                      <div className="flex justify-between text-xs border-b border-pastel-blue/20 pb-1 mb-1">
                        <span className="text-pastel-muted">IP</span>
                        <span className="mono text-pastel-text">{detailContract.ip_address}</span>
                      </div>
                    )}

                    {/* La firma. La URL se pide al abrir el modal, no al pintar
                        la tabla: son dezenas de imagenes que no hacen falta
                        hasta que alguien abre UN recruit. */}
                    {signatureUrls[detailContract.recruit_id] && (
                      <div className="mt-3">
                        <p className="text-xs text-pastel-muted mb-1">Firma</p>
                        <div
                          className="rounded-xl bg-white border border-pastel-blue/20 p-2"
                          style={{ maxWidth: 320 }}
                        >
                          <img
                            src={signatureUrls[detailContract.recruit_id]}
                            alt="Firma del candidato"
                            className="w-full"
                            style={{ maxHeight: 90, objectFit: "contain" }}
                          />
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2 mt-3">
                      <button
                        onClick={() => {
                          void openContractPdf(detailContract.recruit_id).then(({ url, error }) => {
                            if (url) window.open(url, "_blank", "noopener");
                            else if (error) setError(error);
                          });
                        }}
                        disabled={!detailContract.pdf_path || busyId === detailId}
                        className="btn btn-primary text-xs"
                        title="Abre el PDF firmado. El enlace es temporal (1 hora)."
                      >
                        Ver contrato firmado (PDF)
                      </button>
                    </div>

                    {detailContract.document_sha256 && (
                      <p
                        className="text-[10px] mt-2 mono break-all"
                        style={{ color: "var(--pastel-muted, #667085)" }}
                        title="SHA-256 del texto que firmó. Cambia si algún día se edita el contrato."
                      >
                        sha256: {detailContract.document_sha256.slice(0, 24)}…
                      </p>
                    )}
                  </>
                )}
              </div>

              {Object.entries(detailRecruit).map(([key, value]) => (
                <div key={key} className="flex justify-between border-b border-pastel-blue/20 pb-1">
                  <span className="text-pastel-muted font-medium">{key}</span>
                  <span className="text-pastel-text">{value ?? "-"}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
