// ============================================================
// Paso 6: contrato de comodato del Headmount
// ------------------------------------------------------------
// El candidato LEE el contrato, FIRMA y solo entonces puede seguir al paso del
// metodo de pago. No hay forma de saltarselo desde el wizard: `firmar()` exige
// las tres cosas (leido, dibujado, aceptado) y sin ellas devuelve el motivo.
//
// LO QUE HACE ESTE PASO, EN ORDEN
//
//   1. Muestra el contrato entero con los datos del candidato ya puestos, en
//      una caja con scroll. Se lee ahi y no en un PDF aparte para que nadie
//      pueda firmar algo que no vio en la pantalla quefirmo.
//   2. Exige la casilla de "lo he leido". Es una formalidad, pero es la que
//      separa el consentimiento de una casilla suelta en un formulario.
//   3. Pide la firma en un canvas y NO avanza con el canvas vacio.
//   4. Al firmar, genera el PDF con la firma dentro, lo descarga, lo sube a
//      Storage y registra la fila.
//
// EL CANVAS
// ------------------------------------------------------------
// Es un `<canvas>` a pelo, sin libreria. Hay dos motivos:
//   - el bundle es UN solo archivo que se descarga entero en un celular, y
//     una libreria de firma son ~30 KB que aqui no aportan nada;
//   - lo que hace falta es.linea por punto, y eso son veinte lineas.
//
// Usa `pointer` events y no `touch`/`mouse`: con el dedo, el lapiz y el mouse
// por separado hay tres caminos que se desincronizan (el clasico "dibuje dos
// veces"). `pointer` cubre los tres con un solo manejador, que es lo que
// importa en un formulario que se llena desde un iPhone.
// ============================================================

import { useCallback, useEffect, useRef, useState } from "react";
import { Eraser, FileDown, PenLine, ShieldCheck } from "lucide-react";
import {
  CONTRACT_VERSION,
  buildContract,
  type ContractBlock,
  type ContractVars,
} from "./headmountContract";

export interface ContractStepProps {
  /** Los datos con los que se arma el texto (nombre, cedula, fechas...). */
  vars: ContractVars;
  /** Dice si ya se leyo hasta el final. */
  read: boolean;
  onReadChange: (v: boolean) => void;
  accepted: boolean;
  onAcceptedChange: (v: boolean) => void;
  /** Firma en PNG o `null` si todavia no dibujo nada. */
  signature: string | null;
  onSignatureChange: (png: string | null) => void;
  disabled?: boolean;
}

/** Como se ve cada bloque del contrato en pantalla. */
function Bloque({ bloque }: { bloque: ContractBlock }) {
  if (bloque.kind === "gap") return <div className="h-3" />;
  if (bloque.kind === "h") {
    const esSeccion = bloque.text === "CLÁUSULAS";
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
    // Los incisos se marcan con la misma letra que usa el PDF, para que quien
    // los lea en la pantalla los ubique de inmediato en el documento.
    return (
      <p className="text-[12.5px] leading-[1.65] mb-1 pl-4 relative">
        <span aria-hidden className="absolute left-0">
          –
        </span>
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

/**
 * El canvas de la firma.
 *
 * Las medidas del buffer se fijan por `devicePixelRatio`: sin eso, en un
 * celular con pantalla de 3x la firma sale de la mitad de ancho y con el trazo
 * mas fino de lo que se ve. Es el detalle que mas se nota de esta pieza.
 */
function SignaturePad({
  onChange,
  disabled,
}: {
  onChange: (png: string | null) => void;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  /** Trazo en curso. Vive en un ref, no en estado: se toca en cada `pointermove`. */
  const dibujando = useRef(false);
  const [tieneAlgo, setTieneAlgo] = useState(false);

  // Un toque mientras se dibuja con el dedo genera scroll si el canvas no lo
  // neutraliza. `touch-action: none` (que esta en apply.css) es lo correcto
  // para esto y no un parche de JS.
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
    // `setPointerCapture` sigue el trazo aunque el dedo se salga del canvas.
    // Sin esto, un trazo rapido deja de dibujarse a mitad.
    e.currentTarget.setPointerCapture(e.pointerId);
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    dibujando.current = true;
    const { x, y } = posicion(e);
    // Un punto suelto (un toque) cuenta como firma, pero con un circulo: si no,
    // no se ve nada y el candidato firma en blanco sin darse cuenta.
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

/**
 * El paso completo: leer, aceptar, firmar.
 *
 * Todo el estado vive en el padre (`App.tsx`), no aqui. La razon es que el
 * padre necesita la firma para cuando le toca guardarla, y si viviera en este
 * componente habria que volver a subirla por props o guardarla en un modulo
 * global. Con el estado arriba, "firmar" es solo un boton.
 */
export default function ContractStep(props: ContractStepProps) {
  const {
    vars,
    read,
    onReadChange,
    accepted,
    onAcceptedChange,
    signature,
    onSignatureChange,
    disabled,
  } = props;

  const cajaRef = useRef<HTMLDivElement | null>(null);
  const bloques = buildContract(vars);

  // "He leido" se marca SOLO cuando la caja llego al final de verdad, no con un
  // boton al lado. Con un boton, marcar "leido" es un clic y no significa nada;
  // scrolleando hasta el final es, en la practica, la lectura. Y si el texto
  // cabe entero sin scrollear, se marca sola: en un celular enorme no hay nada
  // que scrollear y pedirlo seria un bucle infinito.
  const marcarLeido = useCallback(() => {
    const caja = cajaRef.current;
    if (!caja) return;
    const llegoAlFinal =
      caja.scrollTop + caja.clientHeight >= caja.scrollHeight - 24;
    if (llegoAlFinal) onReadChange(true);
  }, [onReadChange]);

  // Al montar, y tambien si cambia el alto del texto (cambio de orientacion,
  // barra del navegador que se oculta): si todo cabe, esta leido.
  useEffect(() => {
    const caja = cajaRef.current;
    if (!caja) return;
    marcarLeido();
    const ro = new ResizeObserver(() => marcarLeido());
    ro.observe(caja);
    return () => ro.disconnect();
  }, [marcarLeido, bloques.length]);

  return (
    <div className="glass rounded-2xl p-5 fade-in">
      <h2 className="text-lg font-bold mb-1">Contrato de comodato del Headmount</h2>
      <p className="text-sm mb-4" style={{ color: "var(--muted)" }}>
        Lee el contrato y firma para recibir tu equipo de grabación. Es el
        documento que te autoriza a usar el Headmount durante el mes de
        trabajo.
      </p>

      {/* --- Aviso de por que se firma ------------------------------- */}
      <div
        className="p-3 rounded-xl text-xs mb-4 flex items-start gap-2"
        style={{
          background: "rgba(154,215,229,0.18)",
          border: "1px solid rgba(8,121,143,0.18)",
        }}
      >
        <ShieldCheck size={14} aria-hidden style={{ color: "var(--good)", flexShrink: 0, marginTop: 2 }} />
        <span>
          El equipo es prestado, no recogido. Si completas las 100 horas
          aprobadas del mes, pasa a ser tuyo. Si no, lo devuelves a tu
          supervisor.
        </span>
      </div>

      {/* --- El contrato -------------------------------------------- */}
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
        {bloques.map((b, i) => (
          <Bloque key={`${b.kind}-${i}`} bloque={b} />
        ))}

        {/* Las dos firmas, como en el PDF: el COMODANTE firma en el papel. */}
        <div className="flex gap-6 mt-6 pt-2">
          <div className="flex-1">
            <div style={{ borderTop: "1px solid var(--line-2)", paddingTop: 6 }}>
              <p className="text-[11px] font-bold">EL COMODANTE</p>
              <p className="text-[11px]" style={{ color: "var(--muted)" }}>
                ByP Solutions BPO
              </p>
            </div>
          </div>
          <div className="flex-1">
            <div style={{ borderTop: "1px solid var(--line-2)", paddingTop: 6 }}>
              <p className="text-[11px] font-bold">EL COMODATARIO</p>
              <p className="text-[11px] break-all" style={{ color: "var(--muted)" }}>
                {vars.nombre || "—"}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* La pista de "segui leyendo" desaparece cuando ya llego al final. */}
      {!read && (
        <p className="text-xs text-center mb-3" style={{ color: "var(--muted)" }}>
          Sigue leyendo hasta el final para habilitar la firma ↓
        </p>
      )}

      {/* --- Firma --------------------------------------------------- */}
      <div className={read ? "" : "opacity-50 pointer-events-none"}>
        <SignaturePad onChange={onSignatureChange} disabled={disabled || !read} />
      </div>

      {/* --- Checkbox de aceptacion ----------------------------------- */}
      <label className="flex items-start gap-3 text-sm mt-4">
        <input
          type="checkbox"
          checked={accepted}
          onChange={(e) => onAcceptedChange(e.target.checked)}
          disabled={disabled || !read || !signature}
          className="mt-1 h-4 w-4 accent-[#7257c7]"
        />
        <span>
          He leído el contrato de comodato y acepto sus condiciones,{" "}
          <strong>incluido que el Headmount es un préstamo</strong> y que debo
          devolverlo si no completo las 100 horas aprobadas.
        </span>
      </label>

      {/* --- Lo que va a pasar al firmar ------------------------------ */}
      {accepted && signature && (
        <div
          className="p-3 rounded-xl text-xs mt-4 flex items-start gap-2"
          style={{
            background: "rgba(22,163,107,0.1)",
            border: "1px solid rgba(22,163,107,0.24)",
          }}
        >
          <FileDown size={14} aria-hidden style={{ color: "var(--good)", flexShrink: 0, marginTop: 2 }} />
          <span>
            Al continuar te descargas una copia del contrato ya firmada, para
            que la guardes.
          </span>
        </div>
      )}

      <p className="text-[10px] mt-3 text-center" style={{ color: "var(--muted)" }}>
        Versión {CONTRACT_VERSION}
      </p>

      {/* El PDF en blanco. Se ofrece porque hay gente que quiere leerlo con
          calma fuera de la pantalla (imprimirlo, guardarlo, mandarselo a
          alguien). Es un archivo real en el servidor, no un PDF generado: por
          eso el nombre es fijo y se puede enlazar desde un correo. */}
      <a
        href="/aitrainer/apply/contrato-comodato-headmount.pdf"
        target="_blank"
        rel="noreferrer"
        className="btn btn-ghost w-full justify-center text-xs mt-3"
        style={{ textDecoration: "none" }}
      >
        <FileDown size={13} aria-hidden /> Abrir el contrato en PDF
      </a>
    </div>
  );
}
