// ============================================================
// Contrato de comodato (pantalla de lectura y firma)
// ============================================================

import { useCallback, useEffect, useRef, useState } from "react";
import { Eraser, PenLine, ShieldCheck } from "lucide-react";
import { buildContract, type ContractBlock, type ContractVars } from "../../../apply/headmountContract";

export interface ContractStepProps {
  vars: ContractVars;
  onSign: (signaturePng: string | null) => void;
  disabled?: boolean;
}

function Bloque({ bloque }: { bloque: ContractBlock }) {
  if (bloque.kind === "gap") return <div className="h-3" />;
  if (bloque.kind === "h") {
    const esSeccion = bloque.text === "CLÁUSULAS";
    return (
      <p className={esSeccion ? "text-sm font-bold mt-4 mb-1" : "text-[13px] font-bold mt-3 mb-0"} style={{ letterSpacing: esSeccion ? "0.06em" : undefined }}>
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

export default function ContractStep({ vars, onSign, disabled }: ContractStepProps) {
  const [signature, setSignature] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);
  const cajaRef = useRef<HTMLDivElement | null>(null);
  const bloques = buildContract(vars);

  const [tieneAlgo, setTieneAlgo] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dibujando = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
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
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const empezar = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const ctx = canvasRef.current?.getContext("2d");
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
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = posicion(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const terminar = () => {
    if (!dibujando.current) return;
    dibujando.current = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    setTieneAlgo(true);
    setSignature(canvas.toDataURL("image/png"));
  };

  const limpiar = () => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!canvasRef.current || !ctx) return;
    ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    dibujando.current = false;
    setTieneAlgo(false);
    setSignature(null);
  };

  useEffect(() => {
    const caja = cajaRef.current;
    if (!caja) return;
    const ro = new ResizeObserver(() => {});
    ro.observe(caja);
    return () => ro.disconnect();
  }, []);

  const puedeFirmar = !!(accepted && signature);

  return (
    <div className="rounded-xl border p-5" style={{ borderColor: "rgba(0,0,0,0.08)", background: "#fff" }}>
      <h2 className="text-lg font-bold mb-1">Contrato de comodato del Headmount</h2>
      <p className="text-sm mb-4 text-slate-600">
        Lee el contrato y firma para recibir tu equipo de grabación.
      </p>

      <div className="p-3 rounded-xl text-xs mb-4 flex items-start gap-2" style={{ background: "rgba(114,87,199,0.1)", border: "1px solid rgba(8,121,143,0.18)" }}>
        <ShieldCheck size={14} aria-hidden style={{ color: "#7257c7", flexShrink: 0, marginTop: 2 }} />
        <span>El equipo es un préstamo. Si completas las 100 horas aprobadas del mes, pasa a ser tuyo. Si no, lo devuelves a tu supervisor.</span>
      </div>

      <div ref={cajaRef} className="rounded-xl p-4 mb-3 max-h-[300px] overflow-y-auto" style={{ background: "#f8fafc", border: "1px solid rgba(0,0,0,0.06)" }}>
        {bloques.map((b, i) => (
          <Bloque key={`${b.kind}-${i}`} bloque={b} />
        ))}
        <div className="flex gap-6 mt-6 pt-2">
          <div className="flex-1"><div style={{ borderTop: "1px solid rgba(0,0,0,0.1)", paddingTop: 6 }}><p className="text-[11px] font-bold">EL COMODANTE</p><p className="text-[11px] text-slate-500">ByP Solutions BPO</p></div></div>
          <div className="flex-1"><div style={{ borderTop: "1px solid rgba(0,0,0,0.1)", paddingTop: 6 }}><p className="text-[11px] font-bold">EL COMODATARIO</p><p className="text-[11px] break-all text-slate-500">{vars.nombre || "—"}</p></div></div>
        </div>
      </div>

      <div className={!accepted ? "opacity-50 pointer-events-none" : ""}>
        <div className="flex items-center justify-between mb-1">
          <span className="label">Tu firma</span>
          <button type="button" onClick={limpiar} disabled={disabled || !tieneAlgo} className="btn-ghost text-xs" style={{ padding: "4px 10px" }}>
            <Eraser size={12} aria-hidden /> Borrar
          </button>
        </div>
        <div className="signature-wrap">
          <canvas ref={canvasRef} className="w-full" style={{ height: 200, touchAction: "none", display: "block" }} onPointerDown={empezar} onPointerMove={trazar} onPointerUp={terminar} onPointerCancel={terminar} onPointerLeave={terminar} aria-label="Firma" />
        </div>
        {!tieneAlgo && (
          <p className="text-xs mt-1.5 flex items-center gap-1.5 text-slate-500">
            <PenLine size={13} aria-hidden /> Firma arriba con el dedo o el mouse.
          </p>
        )}
      </div>

      <label className="flex items-start gap-3 text-sm mt-4">
        <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} disabled={disabled || !signature} className="mt-1 h-4 w-4 accent-indigo-600" />
        <span>He leído y acepto el contrato de comodato (Headmount en préstamo).</span>
      </label>

      <button type="button" onClick={() => onSign(signature)} disabled={disabled || !puedeFirmar} className="mt-3 w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
        {puedeFirmar ? "Firmar contrato y continuar" : "Lee el contrato y firma para continuar"}
      </button>
    </div>
  );
}
