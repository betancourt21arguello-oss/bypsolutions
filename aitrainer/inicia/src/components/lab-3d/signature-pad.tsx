"use client";

/** Pad táctil de firma en canvas 2D. No se sube a ningún servidor. */
import { useRef, useState, type PointerEvent } from "react";
import { validarTrazosFirma, type TrazoFirma } from "@/lib/firma-contrato";

const ANCHO = 480;
const ALTO = 150;

export default function SignaturePad({
  onChange,
  value,
}: {
  onChange: (dataUrl: string | null) => void;
  value: string | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const trazosRef = useRef<TrazoFirma[]>([]);
  const activoRef = useRef(false);
  const [trazosCuenta, setTrazosCuenta] = useState(0);

  const punto = (e: PointerEvent<HTMLCanvasElement>): readonly [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * ANCHO;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * ALTO;
    return [Math.round(x), Math.round(y)];
  };

  const dibujar = (trazo: TrazoFirma) => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, ANCHO, ALTO);
    ctx.strokeStyle = "#3f74a8";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const segmento of trazosRef.current) {
      if (segmento.length === 0) continue;
      ctx.beginPath();
      ctx.moveTo(segmento[0][0], segmento[0][1]);
      for (let i = 1; i < segmento.length; i++) {
        ctx.lineTo(segmento[i][0], segmento[i][1]);
      }
      ctx.stroke();
    }
    if (trazo.length > 1) {
      ctx.beginPath();
      ctx.moveTo(trazo[0][0], trazo[0][1]);
      for (let i = 1; i < trazo.length; i++) ctx.lineTo(trazo[i][0], trazo[i][1]);
      ctx.stroke();
    }
  };

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    activoRef.current = true;
    const primerTrazo: TrazoFirma = [punto(e)];
    trazosRef.current = [...trazosRef.current, primerTrazo];
    setTrazosCuenta(trazosRef.current.length);
    onChange(null);
  };

  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!activoRef.current) return;
    const indice = trazosRef.current.length - 1;
    const p = punto(e);
    const anterior = trazosRef.current[indice]?.[trazosRef.current[indice].length - 1];
    if (anterior && Math.hypot(p[0] - anterior[0], p[1] - anterior[1]) < 1.5) return;
    trazosRef.current = trazosRef.current.map((segmento, i) =>
      i === indice ? [...segmento, p] : segmento,
    );
    const actual = trazosRef.current[indice];
    setTrazosCuenta(trazosRef.current.length);
    dibujar(actual);
  };

  const onPointerUp = () => {
    if (!activoRef.current) return;
    activoRef.current = false;
    if (validarTrazosFirma(trazosRef.current) && canvasRef.current) {
      onChange(canvasRef.current.toDataURL("image/png"));
    }
  };

  const limpiar = () => {
    trazosRef.current = [];
    activoRef.current = false;
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx) ctx.clearRect(0, 0, ANCHO, ALTO);
    setTrazosCuenta(0);
    onChange(null);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="firma-canvas" className="text-[0.85rem] font-medium text-[var(--tinta-suave)]">
          Dibuja tu firma con el dedo o el mouse
        </label>
        <span className="shrink-0 text-[0.72rem] text-[var(--tinta-tenue)]">
          {value ? "Firma capturada ✓" : "Pendiente"}
        </span>
      </div>
      <div className="relative overflow-hidden rounded-xl border border-[var(--borde)] bg-[#f7fbff]">
        <canvas
          id="firma-canvas"
          ref={canvasRef}
          width={ANCHO}
          height={ALTO}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className="block h-[150px] w-full touch-none cursor-crosshair"
          aria-label="Área para dibujar la firma del contrato"
        />
        {!value && trazosCuenta === 0 && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-[0.82rem] text-[var(--tinta-tenue)]">
            Firma aquí
          </span>
        )}
        {!value && trazosCuenta > 0 && (
          <span className="pointer-events-none absolute bottom-2 right-3 text-[0.7rem] text-[var(--tinta-tenue)]">
            Continúa dibujando para completar tu firma
          </span>
        )}
        <div className="pointer-events-none absolute bottom-6 left-7 right-7 border-b border-dashed border-[var(--borde)]" />
      </div>
      <button
        type="button"
        onClick={limpiar}
        className="min-h-[44px] w-full rounded-xl border border-[var(--borde)] bg-white px-3 text-[0.82rem] font-medium text-[var(--tinta-suave)]"
      >
        Borrar firma
      </button>
    </div>
  );
}
