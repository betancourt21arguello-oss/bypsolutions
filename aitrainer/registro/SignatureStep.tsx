// ============================================================
// Paso de firma reutilizable (comodato y acuerdo)
// ------------------------------------------------------------
// Basado en `aitrainer/apply/ContractStep.tsx`, pero parametrizado: recibe los
// bloques del documento, el titulo, la intro y los rotulos de las dos firmas.
// Asi el mismo componente sirve para el contrato de comodato (solo Tier 2,
// cuando NO tiene headmount propio) y para el Acuerdo de Participacion.
//
// El canvas es el mismo de apply: pointer events, devicePixelRatio y
// touch-action none. No se cambia porque es lo que funciona en iPhone.
// ============================================================

import { useCallback, useEffect, useRef, useState } from "react";
import { Eraser, PenLine, ShieldCheck } from "lucide-react";
import type { ContractBlock } from "../apply/headmountContract";

export interface SignatureStepProps {
  title: string;
  intro: string;
  blocks: ContractBlock[];
  /** Texto de la casilla de aceptacion. */
  acceptLabel: string;
  /** Aviso opcional bajo el titulo (por ejemplo, "el equipo es prestado"). */
  notice?: string;
  /** Rotulo de la firma de la izquierda (la empresa / comodante). */
  leftRole: string;
  leftName: string;
  /** Lineas extra bajo el nombre de la izquierda (documento, fecha, etc.). */
  leftDetails?: string[];
  /** Rotulo de la firma de la derecha (el candidato). */
  rightRole: string;
  rightName: string;
  /** Lineas extra bajo el nombre de la derecha (cargo, fecha, etc.). */
  rightDetails?: string[];
  read: boolean;
  onReadChange: (v: boolean) => void;
  accepted: boolean;
  onAcceptedChange: (v: boolean) => void;
  signature: string | null;
  onSignatureChange: (png: string | null) => void;
  disabled?: boolean;
}

function Bloque({ bloque }: { bloque: ContractBlock }) {
  if (bloque.kind === "gap") return <div className="h-3" />;
  if (bloque.kind === "h") {
    const esSeccion = bloque.text === "CLÁUSULAS" || bloque.text === "Firmas de Conformidad";
    return (
      <p
        className={esSeccion ? "text-sm font-bold mt-4 mb-1" : "text-[13px] font-bold mt-3 mb-0.5"}
        style={esSeccion ? { letterSpacing: "0.06em" } : undefined}
      >
        {bloque.text}
      </p>
    );
  }
  if (bloque.kind === "li") {
    return (
      <p className="text-[12.5px] leading-[1.65] mb-1 pl-4 relative">
        <span aria-hidden className="absolute left-0">–</span>
        {bloque.text}
      </p>
    );
  }
  return (
    <p className="text-[12.5px] leading-[1.65] mb-2" style={{ textAlign: "justify" }}>
      {bloque.text}
    </p>
  );
}

function SignaturePad({
  onChange,
  disabled,
}: {
  onChange: (png: string | null) => void;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const dibujando = useRef(false);
  const [tieneAlgo, setTieneAlgo] = useState(false);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const ancho = canvas.clientWidth || 320;
    const alto = canvas.clientHeight || 200;
    canvas.width = Math.round(ancho * dpr);
    canvas.height = Math.round(alto * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#172033";
  }, []);

  const posicion = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = ref.current;
    if (!canvas) return { x: 0, y: 0 };
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const empezar = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    dibujando.current = true;
    const { x, y } = posicion(e);
    ctx.beginPath();
    ctx.arc(x, y, 1.1, 0, Math.PI * 2);
    ctx.fillStyle = "#172033";
    ctx.fill();
  };

  const trazar = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dibujando.current || disabled) return;
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = posicion(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const terminar = () => {
    if (!dibujando.current) return;
    dibujando.current = false;
    const canvas = ref.current;
    if (!canvas) return;
    setTieneAlgo(true);
    onChange(canvas.toDataURL("image/png"));
  };

  const limpiar = () => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    dibujando.current = false;
    setTieneAlgo(false);
    onChange(null);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="label">Tu firma</span>
        <button
          type="button"
          onClick={limpiar}
          disabled={disabled || !tieneAlgo}
          className="btn btn-ghost text-xs"
          style={{ padding: "4px 10px" }}
        >
          <Eraser size={12} aria-hidden /> Borrar
        </button>
      </div>

      <div className="signature-wrap">
        <canvas
          ref={ref}
          className="w-full"
          style={{ height: 200, touchAction: "none", display: "block" }}
          onPointerDown={empezar}
          onPointerMove={trazar}
          onPointerUp={terminar}
          onPointerCancel={terminar}
          onPointerLeave={terminar}
          aria-label="Zona para dibujar tu firma con el dedo o el mouse"
          role="img"
        />
      </div>

      {!tieneAlgo && (
        <p className="text-xs mt-1.5 flex items-center gap-1.5" style={{ color: "var(--muted)" }}>
          <PenLine size={13} aria-hidden />
          Firma arriba con el dedo o el mouse.
        </p>
      )}
    </div>
  );
}

export default function SignatureStep(props: SignatureStepProps) {
  const {
    title,
    intro,
    blocks,
    acceptLabel,
    notice,
    leftRole,
    leftName,
    leftDetails,
    rightRole,
    rightName,
    rightDetails,
    read,
    onReadChange,
    accepted,
    onAcceptedChange,
    signature,
    onSignatureChange,
    disabled,
  } = props;

  const cajaRef = useRef<HTMLDivElement | null>(null);

  const marcarLeido = useCallback(() => {
    const caja = cajaRef.current;
    if (!caja) return;
    const llegoAlFinal = caja.scrollTop + caja.clientHeight >= caja.scrollHeight - 24;
    if (llegoAlFinal) onReadChange(true);
  }, [onReadChange]);

  useEffect(() => {
    const caja = cajaRef.current;
    if (!caja) return;
    marcarLeido();
    const ro = new ResizeObserver(() => marcarLeido());
    ro.observe(caja);
    return () => ro.disconnect();
  }, [marcarLeido, blocks.length]);

  return (
    <div className="glass rounded-2xl p-5 fade-in">
      <h2 className="text-lg font-bold mb-1">{title}</h2>
      <p className="text-sm mb-4" style={{ color: "var(--muted)" }}>
        {intro}
      </p>

      {notice && (
        <div
          className="p-3 rounded-xl text-xs mb-4 flex items-start gap-2"
          style={{
            background: "rgba(154,215,229,0.18)",
            border: "1px solid rgba(8,121,143,0.18)",
          }}
        >
          <ShieldCheck size={14} aria-hidden style={{ color: "var(--good)", flexShrink: 0, marginTop: 2 }} />
          <span>{notice}</span>
        </div>
      )}

      <div
        ref={cajaRef}
        onScroll={marcarLeido}
        className="rounded-xl p-4 mb-2"
        style={{
          maxHeight: 300,
          overflowY: "auto",
          background: "rgba(255,255,255,0.85)",
          border: "1px solid var(--line)",
        }}
      >
        {blocks.map((b, i) => (
          <Bloque key={`${b.kind}-${i}`} bloque={b} />
        ))}

        <div className="flex gap-6 mt-6 pt-2">
          <div className="flex-1">
            <div className="h-10" aria-hidden />
            <div style={{ borderTop: "1px solid var(--line-2)", paddingTop: 6 }}>
              <p className="text-[11px] font-bold">{leftRole}</p>
              <p className="text-[11px]" style={{ color: "var(--muted)" }}>{leftName}</p>
              {leftDetails?.map((detalle, i) => (
                <p key={`left-${i}`} className="text-[11px]" style={{ color: "var(--muted)" }}>
                  {detalle}
                </p>
              ))}
            </div>
          </div>
          <div className="flex-1">
            <div className="h-10" aria-hidden />
            <div style={{ borderTop: "1px solid var(--line-2)", paddingTop: 6 }}>
              <p className="text-[11px] font-bold">{rightRole}</p>
              <p className="text-[11px] break-all" style={{ color: "var(--muted)" }}>
                {rightName || "—"}
              </p>
              {rightDetails?.map((detalle, i) => (
                <p key={`right-${i}`} className="text-[11px] break-all" style={{ color: "var(--muted)" }}>
                  {detalle}
                </p>
              ))}
            </div>
          </div>
        </div>
      </div>

      {!read && (
        <p className="text-xs text-center mb-3" style={{ color: "var(--muted)" }}>
          Sigue leyendo hasta el final para habilitar la firma ↓
        </p>
      )}

      <div className={read ? "" : "opacity-50 pointer-events-none"}>
        <SignaturePad onChange={onSignatureChange} disabled={disabled || !read} />
      </div>

      <label className="flex items-start gap-3 text-sm mt-4">
        <input
          type="checkbox"
          checked={accepted}
          onChange={(e) => onAcceptedChange(e.target.checked)}
          disabled={disabled || !read || !signature}
          className="mt-1 h-4 w-4 accent-[#7257c7]"
        />
        <span>{acceptLabel}</span>
      </label>

      {accepted && signature && (
        <div
          className="p-3 rounded-xl text-xs mt-4 flex items-start gap-2"
          style={{
            background: "rgba(22,163,107,0.1)",
            border: "1px solid rgba(22,163,107,0.24)",
          }}
        >
          <ShieldCheck size={14} aria-hidden style={{ color: "var(--good)", flexShrink: 0, marginTop: 2 }} />
          <span>
            Tu firma queda registrada con este documento. Si necesitas una copia,
            escríbele a tu reclutador.
          </span>
        </div>
      )}
    </div>
  );
}
