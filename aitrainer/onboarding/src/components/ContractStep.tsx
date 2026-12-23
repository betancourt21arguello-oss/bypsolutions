import { useCallback, useEffect, useRef, useState } from "react";
import { Eraser, PenLine, ShieldCheck } from "lucide-react";
import { buildContract, type ContractBlock, type ContractVars } from "../../../apply/headmountContract";

export interface ContractStepProps {
  vars: ContractVars;
  onSign: (signaturePng: string | null) => void;
  disabled?: boolean;
}

function Bloque({ bloque }: { bloque: ContractBlock }) {
  if (bloque.kind === "gap") return <div className="contract-gap" />;
  if (bloque.kind === "h") {
    return <p className={`contract-h ${bloque.text === "CLÁUSULAS" ? "contract-h--section" : ""}`}>{bloque.text}</p>;
  }
  if (bloque.kind === "li") {
    return <p className="contract-li"><span aria-hidden>–</span>{bloque.text}</p>;
  }
  return <p className="contract-p">{bloque.text}</p>;
}

export default function ContractStep({ vars, onSign, disabled }: ContractStepProps) {
  const [read, setRead] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [signature, setSignature] = useState<string | null>(null);
  const [hasInk, setHasInk] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const drawing = useRef(false);

  const bloques = buildContract(vars);

  const checkRead = useCallback(() => {
    const box = boxRef.current;
    if (!box) return;
    if (box.scrollTop + box.clientHeight >= box.scrollHeight - 24) setRead(true);
  }, []);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    checkRead();
    const ro = new ResizeObserver(checkRead);
    ro.observe(box);
    return () => ro.disconnect();
  }, [checkRead]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const w = canvas.clientWidth || 320;
    const h = canvas.clientHeight || 180;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#172033";
  }, []);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    if (disabled || !read) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    drawing.current = true;
    const { x, y } = pos(e);
    ctx.beginPath();
    ctx.arc(x, y, 1.1, 0, Math.PI * 2);
    ctx.fillStyle = "#172033";
    ctx.fill();
  }

  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current || disabled) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = pos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function up() {
    if (!drawing.current) return;
    drawing.current = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    setHasInk(true);
    const png = canvas.toDataURL("image/png");
    setSignature(png);
  }

  function clear() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawing.current = false;
    setHasInk(false);
    setSignature(null);
    onSign(null);
  }

  const canSign = read && accepted && !!signature && !disabled;

  return (
    <div className="contract">
      <div className="contract-top">
        <span className="contract-icon"><ShieldCheck size={18} aria-hidden /></span>
        <p>El equipo es un préstamo. Si completas las 100 horas aprobadas del mes, pasa a ser tuyo. Si no, lo devuelves a tu supervisor.</p>
      </div>

      <div ref={boxRef} className="contract-scroll" onScroll={checkRead} tabIndex={0} aria-label="Texto del contrato de comodato">
        {bloques.map((b, i) => <Bloque key={`${b.kind}-${i}`} bloque={b} />)}
        <div className="contract-signs">
          <div><span>EL COMODANTE</span><small>ByP Solutions BPO</small></div>
          <div><span>EL COMODATARIO</span><small>{vars.nombre || "—"}</small></div>
        </div>
      </div>

      {!read && (
        <p className="ob-hint contract-read-hint">Desliza hasta el final para habilitar la firma ↓</p>
      )}

      <div className={read ? "" : "contract-locked"}>
        <div className="sig-head">
          <span className="ob-label"><PenLine size={14} aria-hidden /> Tu firma</span>
          <button type="button" className="btn-ghost sig-clear" onClick={clear} disabled={disabled || !hasInk}>
            <Eraser size={13} aria-hidden /> Borrar
          </button>
        </div>
        <div className="sig-box">
          <canvas
            ref={canvasRef}
            className="sig-canvas"
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onPointerLeave={up}
            aria-label="Zona para firmar con el dedo o el mouse"
            role="img"
          />
        </div>
        {!hasInk && <p className="ob-hint">Firma arriba con el dedo o el mouse.</p>}
      </div>

      <label className="ob-check">
        <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} disabled={disabled || !read} />
        <span>He leído y acepto el contrato de comodato, incluido que el headmount es un préstamo y debo devolverlo si no completo las 100 horas aprobadas.</span>
      </label>

      <button type="button" className="btn-primary" onClick={() => onSign(signature)} disabled={!canSign}>
        {canSign ? "Firmar contrato y continuar" : "Lee el contrato y firma para continuar"}
      </button>
    </div>
  );
}
