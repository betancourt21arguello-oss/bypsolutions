"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Option, PrimaryButton, StepShell } from "@/components/quiz/steps";
import {
  COMODATO_VERSION,
  HORAS_PARA_CONSERVAR_HEADMOUNT,
  contratoComodato,
  generarContratoFirmado,
  type ContratoFirmado,
} from "@/lib/comodato-contract";

function SignaturePad({ onChange }: { onChange: (firma: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointer = useRef<number | null>(null);
  const last = useRef<[number, number]>([0, 0]);
  const hasStroke = useRef(false);

  function point(e: PointerEvent<HTMLCanvasElement>): [number, number] {
    const canvas = e.currentTarget;
    const rect = canvas.getBoundingClientRect();
    return [
      (e.clientX - rect.left) * canvas.width / rect.width,
      (e.clientY - rect.top) * canvas.height / rect.height,
    ];
  }

  function finish(e: PointerEvent<HTMLCanvasElement>) {
    if (pointer.current !== e.pointerId) return;
    pointer.current = null;
    if (hasStroke.current) onChange(e.currentTarget.toDataURL("image/png"));
  }

  return (
    <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
      <p className="font-semibold text-slate-900">Firma de EL COMODATARIO</p>
      <p id="firma-comodato-ayuda" className="mt-1 text-sm text-slate-600">Dibuja tu firma con el dedo, el mouse o un lápiz táctil.</p>
      <canvas
        ref={canvasRef}
        width={700}
        height={230}
        aria-label="Recuadro para dibujar la firma"
        aria-describedby="firma-comodato-ayuda"
        className="mt-3 h-auto w-full touch-none rounded-xl border border-slate-300 bg-slate-50"
        onPointerDown={(e) => {
          if (e.button !== 0 || pointer.current !== null) return;
          pointer.current = e.pointerId;
          last.current = point(e);
          e.currentTarget.setPointerCapture(e.pointerId);
          onChange("");
        }}
        onPointerMove={(e) => {
          if (pointer.current !== e.pointerId) return;
          const ctx = e.currentTarget.getContext("2d");
          if (!ctx) return;
          const next = point(e);
          if (next[0] === last.current[0] && next[1] === last.current[1]) return;
          ctx.strokeStyle = "#0f172a";
          ctx.lineWidth = 4;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(...last.current);
          ctx.lineTo(...next);
          ctx.stroke();
          last.current = next;
          hasStroke.current = true;
        }}
        onPointerUp={finish}
        onPointerCancel={finish}
        onLostPointerCapture={finish}
      />
      <button
        type="button"
        className="mt-2 text-sm font-semibold text-sky-800 underline"
        onClick={() => {
          const canvas = canvasRef.current;
          if (canvas) canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
          pointer.current = null;
          hasStroke.current = false;
          onChange("");
        }}
      >
        Limpiar firma
      </button>
    </div>
  );
}

export function ComodatoStep({
  nombre, cedula, onAccept, onBuy, onOwn,
}: {
  nombre: string;
  cedula: string;
  onAccept: (contrato: ContratoFirmado) => void;
  onBuy: () => void;
  onOwn: () => void;
}) {
  const [domicilio, setDomicilio] = useState("");
  const [consent, setConsent] = useState(false);
  const [firma, setFirma] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [signed, setSigned] = useState<(ContratoFirmado & { url: string }) | null>(null);
  const signedUrl = signed?.url;
  useEffect(() => () => { if (signedUrl) URL.revokeObjectURL(signedUrl); }, [signedUrl]);

  const direccion = domicilio.trim().replace(/\s+/g, " ");
  const datosCompletos = nombre.trim().length >= 3 && /^[VE]-\d{6,8}$/.test(cedula) && direccion.length >= 8;
  const persona = { nombre: nombre.trim(), cedula, domicilio: direccion || "[domicilio por completar]" };
  const bloques = contratoComodato(persona);

  async function firmar() {
    if (!datosCompletos || !consent || !firma || busy) return;
    setBusy(true);
    setError("");
    try {
      const png = Uint8Array.from(atob(firma.split(",")[1]), (char) => char.charCodeAt(0));
      const { blob, ...contrato } = await generarContratoFirmado(persona, bloques, png, new Date());
      setSigned({ ...contrato, url: URL.createObjectURL(blob) });
      setFirma("");
    } catch {
      setError("No pudimos generar el PDF firmado. Revisa tus datos e inténtalo nuevamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <StepShell title="Contrato de comodato" subtitle="Revisa tus datos y el contrato antes de dibujar tu firma.">
      {signed ? (
        <div className="space-y-4">
          <p role="status" className="rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900">
            Tu firma se incorporó al PDF. Descarga tu copia antes de continuar.
          </p>
          <a href={signed.url} download="contrato-de-comodato.pdf" className="block rounded-2xl border border-sky-300 p-4 text-center font-semibold text-sky-800">
            Descargar contrato firmado (PDF)
          </a>
          <PrimaryButton onClick={() => onAccept({ hash: signed.hash, firmadoAt: signed.firmadoAt })}>Continuar con mi registro →</PrimaryButton>
          <button type="button" className="text-sm font-semibold text-sky-800 underline" onClick={() => { setSigned(null); setConsent(false); }}>
            Revisar datos y volver a firmar
          </button>
        </div>
      ) : (
        <>
          <dl className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
            <div><dt className="text-sm text-slate-600">Nombre del comodatario</dt><dd className="font-semibold">{nombre || "No disponible"}</dd></div>
            <div><dt className="text-sm text-slate-600">Cédula de identidad</dt><dd className="font-semibold">{cedula}</dd></div>
          </dl>
          <fieldset disabled={busy} className="mt-4">
            <label className="block font-semibold text-slate-900" htmlFor="domicilio-comodato">Domicilio del comodatario</label>
            <input
              id="domicilio-comodato"
              value={domicilio}
              maxLength={180}
              autoComplete="street-address"
              placeholder="Calle, sector, municipio y estado"
              onChange={(e) => { setDomicilio(e.target.value); setConsent(false); setFirma(""); setError(""); }}
              className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3"
            />
            <article aria-label="Texto del contrato de comodato" tabIndex={0} className="mt-4 max-h-80 space-y-2 overflow-auto rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-800">
              {bloques.map((bloque, i) => bloque.kind === "gap" ? null : bloque.kind === "h" ? (
                <h3 key={i} className="pt-1 font-bold">{bloque.text}</h3>
              ) : <p key={i}>{bloque.text}</p>)}
              <p className="text-xs text-slate-600">{COMODATO_VERSION}</p>
            </article>
            <p className="mt-4 rounded-xl bg-sky-50 p-3 text-sm text-slate-800">
              El comodato empieza cuando recibes el equipo. Para quedarte con él debes completar {HORAS_PARA_CONSERVAR_HEADMOUNT} horas aprobadas de grabación. Si dejas el programa antes, debes devolverlo.
            </p>
            <label className="mt-4 flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm font-semibold">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-sky-600" />
              Confirmo que soy mayor de edad, que mis datos son correctos y que leí y acepto el contrato.
            </label>
            <SignaturePad key={direccion} onChange={setFirma} />
          </fieldset>
          <div className="mt-5 space-y-3">
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <PrimaryButton onClick={() => void firmar()} disabled={!datosCompletos || !consent || !firma || busy}>
              {busy ? "Generando contrato…" : "Firmar y generar contrato"}
            </PrimaryButton>
            {!busy && <>
              <Option onClick={onBuy}>🛒 Prefiero comprar el headmount</Option>
              <Option onClick={onOwn}>😎 Ya tengo mi headmount propio</Option>
            </>}
          </div>
        </>
      )}
    </StepShell>
  );
}
