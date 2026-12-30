"use client";

/**
 * Laboratorio /lab-3d: flujo de 2 actos con la escena 3D como capa visual.
 * Toda la interacción son botones HTML (teclado, aria-live, ≥48px).
 * Simulación local: no escribe leads, no llama a Supabase ni a Turnstile.
 */
import dynamic from "next/dynamic";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { assignPath, CICLO_PAGO, COMODATO_MIN_HORAS, HEADMOUNT_LEGENDARIO, type Camino, type HeadmountLab } from "@/lib/rules";
import { atributos, simularGanancias } from "@/lib/rpg-logic";
import { HORAS_DEL_RANGO, ruteoPostConversion, veredictoGate, type EquipoLab, type RangoHoras } from "@/lib/lab-3d-flow";
import RobotStatic from "./robot-static";
import type { SceneProps } from "./robot-scene";

// Three.js solo se descarga cuando el paso 1 monta la escena (nunca en el Hero).
const RobotScene = dynamic(() => import("./robot-scene"), {
  ssr: false,
  loading: () => <div className="h-full w-full" aria-hidden="true" />,
});

type Paso = "inicio" | "gate" | "calibracion" | "encrucijada" | "activacion" | "ficha" | "post";
type Camara = "0.5x" | "0.6x";

const COLOR: Record<Camino, string> = { VANGUARDIA: "#00E5FF", OVERCLOCK: "#F59E0B", STRIKER: "#10B981" };
const ACCESORIO: Record<Camino, SceneProps["accesorio"]> = {
  VANGUARDIA: "halo",
  OVERCLOCK: "drones",
  STRIKER: "cuchillas",
};
const NOMBRE_RANGO: Record<RangoHoras, string> = { le50: "50 h o menos", "51a100": "51 a 100 h", "101mas": "101 h o más" };
const NOMBRE_HEADMOUNT: Record<HeadmountLab, string> = {
  propio: "Propio",
  compra: "Comprar con nosotros (Equipamiento Legendario)",
  comodato: "Comodato",
};
const EQUIPOS: { value: EquipoLab; label: string }[] = [
  { value: "iphone", label: "Terminal 1 · iPhone 12 o superior" },
  { value: "samsung", label: "Terminal 2 · Samsung S21 o superior" },
  { value: "pixel", label: "Terminal 3 · Google Pixel 6 o superior" },
  { value: "ninguno", label: "No tengo un equipo compatible" },
];
const ORDEN_PASOS: Paso[] = ["inicio", "gate", "calibracion", "encrucijada", "activacion", "ficha", "post"];

type Capacidad = { listo: boolean; usar3d: boolean };
const CAP_SERVIDOR: Capacidad = { listo: false, usar3d: false };
let capCliente: Capacidad | null = null;

/** Lee WebGL, reduced-motion y gama baja una sola vez, solo en el navegador. */
function leerCapacidadCliente(): Capacidad {
  if (capCliente) return capCliente;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const gamaBaja = (nav.deviceMemory ?? 8) <= 2 || (navigator.hardwareConcurrency ?? 8) <= 2;
  const c = document.createElement("canvas");
  const webgl = Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  capCliente = { listo: true, usar3d: webgl && !reduce && !gamaBaja };
  return capCliente;
}

const sinSuscripcion = () => () => {};

function useCapacidad(): Capacidad {
  return useSyncExternalStore(sinSuscripcion, leerCapacidadCliente, () => CAP_SERVIDOR);
}

export default function LabFlow() {
  const cap = useCapacidad();
  const [paso, setPaso] = useState<Paso>("inicio");

  // Paso 1 · gate
  const [equipo, setEquipo] = useState<EquipoLab | null>(null);
  const [mayor18, setMayor18] = useState<boolean | null>(null);
  const [camara, setCamara] = useState<Camara | null>(null);
  const [verificado, setVerificado] = useState(false);
  const veredicto = veredictoGate({ equipo, mayor18, camara });
  const gateOk = verificado && veredicto.estado === "ok";

  // Paso 2 · calibración
  const [rango, setRango] = useState<RangoHoras | null>(null);
  const [headmount, setHeadmount] = useState<HeadmountLab | null>(null);
  const [cocinar, setCocinar] = useState<boolean | null>(null);
  const [cuentas, setCuentas] = useState<1 | 2 | null>(null);
  const [prioridad, setPrioridad] = useState<"seguro" | "bonus" | null>(null);

  // Paso 3 · encrucijada (cálculo con assignPath de rules.ts)
  const horasRango = rango ? HORAS_DEL_RANGO[rango] : 0;
  const cuentasRuta = cuentas === 2 ? "2-3" : cuentas === 1 ? 1 : undefined;
  const comodatoOk = rango !== null && horasRango >= COMODATO_MIN_HORAS;
  const caminoSinPrioridad =
    headmount && rango && cocinar !== null
      ? assignPath({ headmount, horas: horasRango, cocinar: cocinar === true, cuentas: cuentasRuta })
      : null;
  // La pregunta de prioridad aplica a propio con 51–100 h, y solo si la ruta aún no está resuelta.
  const necesitaPrioridad = headmount === "propio" && rango === "51a100" && caminoSinPrioridad === null;
  const camino: Camino | null =
    headmount && rango && cocinar !== null
      ? assignPath({ headmount, horas: horasRango, cocinar: cocinar === true, cuentas: cuentasRuta, prioridad: prioridad ?? undefined })
      : null;
  const [horasSim, setHorasSim] = useState(0);
  const [horasBonusSim, setHorasBonusSim] = useState(0);
  const [mesAnteriorNivel2, setMesAnteriorNivel2] = useState(false);

  // Paso 4 · activación (simulada)
  const [nombre, setNombre] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [correo, setCorreo] = useState("");
  const [ciudad, setCiudad] = useState("");
  const [humano, setHumano] = useState(false);
  const activacionValida =
    nombre.trim().length > 1 && whatsapp.replace(/\D/g, "").length >= 7 && /\S+@\S+\.\S+/.test(correo) && ciudad.trim().length > 1 && humano;

  // Post-conversión (acto 2, simulado)
  const [contratoFirmado, setContratoFirmado] = useState(false);
  const [codigoValidado, setCodigoValidado] = useState(false);

  const [codigo] = useState(() => `LAB-${Math.random().toString(16).slice(2, 8).toUpperCase()}`);

  const indicePaso = ORDEN_PASOS.indexOf(paso);

  const sim =
    camino !== null
      ? simularGanancias({
          camino,
          horas: horasSim,
          horasBonus: camino === "STRIKER" ? Math.min(horasBonusSim, horasSim) : 0,
          horasMesAnterior: mesAnteriorNivel2 ? 101 : 0,
        })
      : null;

  const ruteo = headmount ? ruteoPostConversion({ headmount, codigoValidado }) : null;
  const partesEncajadas = {
    visor: paso === "post" && headmount !== null,
    brazos: paso === "post" && (contratoFirmado || codigoValidado),
    base: paso === "ficha" || (paso === "post" && ruteo !== null && (headmount === "propio" || contratoFirmado || codigoValidado)),
  };

  const sceneProps: SceneProps = {
    color: camino ? COLOR[camino] : "#7DD3FC",
    accesorio: camino ? ACCESORIO[camino] : "ninguno",
    partes: {
      nucleo: gateOk || indicePaso >= 2,
      bateria: rango !== null,
      visor: partesEncajadas.visor,
      brazos: partesEncajadas.brazos,
      base: partesEncajadas.base,
    },
    portal: paso === "gate",
    animar: cap.usar3d,
  };

  const reiniciar = () => {
    setPaso("inicio");
    setEquipo(null);
    setMayor18(null);
    setCamara(null);
    setVerificado(false);
    setRango(null);
    setHeadmount(null);
    setCocinar(null);
    setCuentas(null);
    setPrioridad(null);
    setContratoFirmado(false);
    setCodigoValidado(false);
    setHumano(false);
  };

  const mostrarEscena = paso !== "inicio";

  return (
    <main className="min-h-dvh bg-[#0B1220] text-[#E6EEF9]">
      <div className="mx-auto w-full max-w-xl px-4 pb-24 pt-4">
        <header className="flex items-center justify-between gap-3 py-2">
          <span className="text-xs uppercase tracking-widest text-cyan-300">Inicializar Unidad · lab 3D</span>
          <span className="text-xs text-slate-400">Simulación</span>
        </header>

        <div
          role="progressbar"
          aria-label="Avance del laboratorio"
          aria-valuemin={0}
          aria-valuemax={ORDEN_PASOS.length - 1}
          aria-valuenow={indicePaso}
          className="mb-4 h-1 overflow-hidden rounded bg-slate-800"
        >
          <div className="h-full bg-cyan-400 transition-all" style={{ width: `${(indicePaso / (ORDEN_PASOS.length - 1)) * 100}%` }} />
        </div>

        {mostrarEscena && (
          <div className="relative mb-4 h-72 w-full overflow-hidden rounded-2xl border border-slate-800 bg-[radial-gradient(circle_at_50%_30%,#0E2A3A,#0B1220_70%)]">
            {cap.listo && cap.usar3d ? <RobotScene {...sceneProps} /> : <RobotStatic {...sceneProps} />}
          </div>
        )}

        {paso === "inicio" && (
          <Panel titulo="Inicializar Unidad" tag="Paso 0 · Hero">
            <p className="text-base leading-relaxed text-slate-300">
              Estás a punto de calibrar tu unidad. Serio, sí. Solemne, no tanto. Cada respuesta le da piezas a tu robot.
            </p>
            <BotonPrimario onClick={() => setPaso("gate")}>INICIAR CALIBRACIÓN</BotonPrimario>
          </Panel>
        )}

        {paso === "gate" && (
          <Panel titulo="Acceso al portal" tag="Paso 1 · Gate de hardware y 18+">
            <p className="text-sm text-slate-300">Elige el terminal con el que vas a grabar. Luego confirma edad y cámara.</p>
            <fieldset className="mt-3 space-y-2">
              <legend className="mb-2 text-sm font-semibold text-slate-200">Equipo</legend>
              {EQUIPOS.map((e) => (
                <Opcion key={e.value} activa={equipo === e.value} onClick={() => { setEquipo(e.value); setVerificado(false); }}>
                  {e.label}
                </Opcion>
              ))}
            </fieldset>
            <fieldset className="mt-4 space-y-2">
              <legend className="mb-2 text-sm font-semibold text-slate-200">¿Tienes 18 años o más?</legend>
              <Opcion activa={mayor18 === true} onClick={() => { setMayor18(true); setVerificado(false); }}>Sí</Opcion>
              <Opcion activa={mayor18 === false} onClick={() => { setMayor18(false); setVerificado(false); }}>No</Opcion>
            </fieldset>
            <fieldset className="mt-4 space-y-2">
              <legend className="mb-2 text-sm font-semibold text-slate-200">Cámara</legend>
              <Opcion activa={camara === "0.5x"} onClick={() => { setCamara("0.5x"); setVerificado(false); }}>0.5x · gran angular</Opcion>
              <Opcion activa={camara === "0.6x"} onClick={() => { setCamara("0.6x"); setVerificado(false); }}>0.6x · gran angular</Opcion>
            </fieldset>
            <BotonPrimario
              disabled={veredicto.estado === "incompleto"}
              onClick={() => setVerificado(true)}
            >
              Verificar acceso
            </BotonPrimario>
            <Mensaje>
              {verificado
                ? veredicto.motivo
                : "Laboratorio: el equipo se declara, no se detecta. En producción se verifica el equipo real."}
            </Mensaje>
            {verificado && veredicto.estado === "ok" && <BotonPrimario onClick={() => setPaso("calibracion")}>Continuar</BotonPrimario>}
            {verificado && veredicto.estado === "no" && (
              <BotonSecundario onClick={reiniciar}>Salir amablemente y volver al inicio</BotonSecundario>
            )}
          </Panel>
        )}

        {paso === "calibracion" && (
          <Panel titulo="Calibración rápida" tag="Paso 2 · Sin escribir">
            <Grupo titulo="Horas al mes estimadas">
              {(Object.keys(NOMBRE_RANGO) as RangoHoras[]).map((r) => (
                <Opcion key={r} activa={rango === r} onClick={() => { setRango(r); setHorasSim(HORAS_DEL_RANGO[r]); if (HORAS_DEL_RANGO[r] < COMODATO_MIN_HORAS && headmount === "comodato") setHeadmount(null); }}>{NOMBRE_RANGO[r]}</Opcion>
              ))}
            </Grupo>
            <Grupo titulo="Equipamiento (headmount)">
              {(Object.keys(NOMBRE_HEADMOUNT) as HeadmountLab[]).map((h) =>
                h === "comodato" && !comodatoOk ? (
                  <Opcion key={h} activa={false} disabled onClick={() => {}}>
                    {NOMBRE_HEADMOUNT[h]}
                    <span className="mt-1 block text-xs text-amber-200">Disponible en Overclock desde 51 h/mes</span>
                  </Opcion>
                ) : (
                  <Opcion key={h} activa={headmount === h} onClick={() => setHeadmount(h)}>{NOMBRE_HEADMOUNT[h]}</Opcion>
                ),
              )}
            </Grupo>
            <Grupo titulo="¿Planeas grabar cocinar?">
              <Opcion activa={cocinar === true} onClick={() => setCocinar(true)}>Sí</Opcion>
              <Opcion activa={cocinar === false} onClick={() => setCocinar(false)}>No</Opcion>
            </Grupo>
            <Grupo titulo="Cuentas">
              <Opcion activa={cuentas === 1} onClick={() => setCuentas(1)}>1 cuenta</Opcion>
              <Opcion activa={cuentas === 2} onClick={() => setCuentas(2)}>2 o 3 cuentas familiares</Opcion>
            </Grupo>
            {necesitaPrioridad && (
              <Grupo titulo="Una pregunta más para tu ruta">
                <p className="text-xs text-slate-400">Con propio y 51–100 h, la ruta depende de tu prioridad.</p>
                <Opcion activa={prioridad === "seguro"} onClick={() => setPrioridad("seguro")}>Pago quincenal estable</Opcion>
                <Opcion activa={prioridad === "bonus"} onClick={() => setPrioridad("bonus")}>Misiones bonus y pago el viernes</Opcion>
              </Grupo>
            )}
            <BotonPrimario
              disabled={!rango || !headmount || cocinar === null || cuentas === null || (necesitaPrioridad && prioridad === null)}
              onClick={() => setPaso("encrucijada")}
            >
              Continuar
            </BotonPrimario>
            <Mensaje>Batería encendida: {rango ? "sí" : "pendiente de calibrar"}.</Mensaje>
          </Panel>
        )}

        {paso === "encrucijada" && camino && sim && (
          <Panel titulo={`Ruta asignada: ${camino}`} tag="Paso 3 · Encrucijada RPG">
            <p className="text-sm text-slate-300">
              Tu robot toma el color y el accesorio de su ruta. Las cifras salen de las tarifas de rules.ts.
            </p>
            <div className="mt-3 flex items-center gap-3 rounded-xl border border-slate-700 p-3">
              <span className="h-4 w-4 rounded-full" style={{ background: COLOR[camino] }} aria-hidden="true" />
              <span className="text-sm">
                {camino} · {CICLO_PAGO[camino]}
              </span>
            </div>

            <Grupo titulo="Simulador de horas">
              <label className="block text-sm text-slate-200" htmlFor="sim-horas">
                Horas aprobadas al mes: <strong>{horasSim}</strong>
              </label>
              <input
                id="sim-horas"
                type="range"
                min={0}
                max={200}
                value={horasSim}
                onChange={(e) => setHorasSim(Number(e.target.value))}
                className="h-12 w-full accent-cyan-400"
              />
              {camino === "STRIKER" && (
                <>
                  <label className="mt-2 block text-sm text-slate-200" htmlFor="sim-bonus">
                    De esas horas, bonus: <strong>{Math.min(horasBonusSim, horasSim)}</strong>
                  </label>
                  <input
                    id="sim-bonus"
                    type="range"
                    min={0}
                    max={Math.max(horasSim, 1)}
                    value={Math.min(horasBonusSim, horasSim)}
                    onChange={(e) => setHorasBonusSim(Number(e.target.value))}
                    className="h-12 w-full accent-emerald-400"
                  />
                </>
              )}
              {camino === "OVERCLOCK" && (
                <Opcion activa={mesAnteriorNivel2} onClick={() => setMesAnteriorNivel2(!mesAnteriorNivel2)}>
                  El mes anterior tuve 101 h o más (nivel 2)
                </Opcion>
              )}
              <p className="mt-3 text-2xl font-bold tabular-nums text-cyan-200">
                ≈ ${sim.total.toFixed(2)} USD
              </p>
              <p className="text-xs text-slate-400">Estimación con tarifas de rules.ts. No es una promesa de ingresos.</p>
            </Grupo>

            {camino === "STRIKER" && (
              <Grupo titulo="Vista previa de Bóveda">
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <span className="rounded-lg border border-amber-400/40 p-2 text-amber-200">EN VALIDACIÓN</span>
                  <span className="rounded-lg border border-emerald-400/40 p-2 text-emerald-200">DISPONIBLE</span>
                </div>
                <p className="text-xs text-slate-400">Solo lo aprobado pasa a DISPONIBLE. Bono +5% solo con un retiro de $100 o más en el mes.</p>
              </Grupo>
            )}

            {headmount === "compra" && (
              <div className="mt-4 rounded-xl border border-amber-400/40 bg-amber-400/5 p-3 text-sm text-amber-100">
                <strong>Equipamiento Legendario:</strong> bono único +${HEADMOUNT_LEGENDARIO.bonoUsd} USD al lograr por primera vez{" "}
                {HEADMOUNT_LEGENDARIO.horasMinimasMes} h aprobadas en un mismo mes calendario. Una sola vez por código, no transferible.
                <span className="block text-xs text-amber-200/70">En el laboratorio no se cobra nada.</span>
              </div>
            )}

            <details className="mt-4 rounded-xl border border-slate-700 p-3 text-sm">
              <summary className="cursor-pointer min-h-12 py-2 font-semibold">Misiones bonus</summary>
              <p className="mt-2 text-slate-300">
                Las misiones bonus pagan una tarifa más alta en STRIKER. Se revisan por categoría.
              </p>
            </details>

            <BotonPrimario onClick={() => setPaso("activacion")}>Continuar a activación</BotonPrimario>
          </Panel>
        )}

        {paso === "activacion" && (
          <Panel titulo="Activación de unidad" tag="Paso 4 · Cuatro campos">
            <div className="space-y-3">
              <Campo id="lab-nombre" label="Nombre" value={nombre} onChange={setNombre} autoComplete="name" />
              <Campo id="lab-wa" label="WhatsApp" value={whatsapp} onChange={setWhatsapp} inputMode="tel" autoComplete="tel" />
              <Campo id="lab-mail" label="Correo" value={correo} onChange={setCorreo} inputMode="email" autoComplete="email" />
              <Campo id="lab-ciudad" label="Ciudad en Venezuela" value={ciudad} onChange={setCiudad} />
            </div>
            <label className="mt-4 flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-slate-700 p-3 text-sm">
              <input type="checkbox" checked={humano} onChange={(e) => setHumano(e.target.checked)} className="h-5 w-5 accent-cyan-400" />
              Soy una persona (verificación simulada; en producción es Turnstile)
            </label>
            <BotonPrimario disabled={!activacionValida} onClick={() => setPaso("ficha")}>
              Activar unidad
            </BotonPrimario>
            <Mensaje>Simulación: los datos no se guardan ni se envían.</Mensaje>
          </Panel>
        )}

        {paso === "ficha" && camino && (
          <Panel titulo="Ficha de Unidad" tag="Paso 5 · Sello de activación">
            <p className="font-mono text-sm text-cyan-200">{codigo}</p>
            <p className="mt-1 text-sm text-slate-300">Ruta: {camino} · {horasSim} h al mes</p>
            <div className="mt-4 space-y-3">
              {(() => {
                const a = atributos(camino, horasSim, camino === "STRIKER" ? Math.min(horasBonusSim, horasSim) : 0);
                return (
                  <>
                    <Barra etiqueta="Estabilidad" valor={a.estabilidad} />
                    <Barra etiqueta="Potencial por hora" valor={a.potencial} />
                    <Barra etiqueta="Liquidez" valor={a.liquidez} />
                  </>
                );
              })()}
            </div>
            <BotonPrimario onClick={() => setPaso("post")}>Continuar a la post-conversión</BotonPrimario>
          </Panel>
        )}

        {paso === "post" && headmount && ruteo && (
          <Panel titulo="Post-conversión" tag="Acto 2 · Vista previa simulada">
            <Grupo titulo="Equipamiento">
              <p className="text-sm text-slate-200">Headmount: {NOMBRE_HEADMOUNT[headmount]}. El visor frontal encaja.</p>
            </Grupo>
            {headmount === "comodato" && (
              <Grupo titulo="Contrato 10a">
                <BotonSecundario onClick={() => setContratoFirmado(true)} disabled={contratoFirmado}>
                  {contratoFirmado ? "Contrato firmado (simulado)" : "Firmar contrato (simulado)"}
                </BotonSecundario>
              </Grupo>
            )}
            {headmount === "compra" && (
              <Grupo titulo="Código del paquete 10b / 10c">
                <BotonSecundario onClick={() => setCodigoValidado(true)} disabled={codigoValidado}>
                  {codigoValidado ? "Código validado (simulado)" : "Validar código (simulado)"}
                </BotonSecundario>
              </Grupo>
            )}
            <Grupo titulo="Ruteo final">
              <p className="text-sm text-slate-200">
                Destino: <strong>{ruteo.destino === "zero-touch" ? "zero-touch" : "pool"}</strong>
              </p>
              <p className="text-xs text-slate-400">{ruteo.motivo}</p>
            </Grupo>
            <BotonSecundario onClick={reiniciar}>Empezar de nuevo</BotonSecundario>
          </Panel>
        )}

        <p className="sr-only" aria-live="polite">
          {paso === "gate" && verificado ? veredicto.motivo : ""}
          {paso === "post" && ruteo ? `Destino ${ruteo.destino}.` : ""}
        </p>
      </div>
    </main>
  );
}

/* ----------------------------- piezas de UI ----------------------------- */

function Panel({ titulo, tag, children }: { titulo: string; tag: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-800 bg-[#0F1A2E] p-5" aria-labelledby="titulo-paso">
      <p className="text-[11px] uppercase tracking-widest text-cyan-300">{tag}</p>
      <h1 id="titulo-paso" className="mb-3 mt-1 text-2xl font-extrabold leading-tight">
        {titulo}
      </h1>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-sm font-semibold text-slate-200">{titulo}</legend>
      {children}
    </fieldset>
  );
}

function Opcion({
  activa,
  onClick,
  disabled,
  children,
}: {
  activa: boolean;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={activa}
      disabled={disabled}
      onClick={onClick}
      className={`block min-h-12 w-full rounded-xl border px-4 py-3 text-left text-[15px] transition disabled:cursor-not-allowed disabled:opacity-50 ${
        activa ? "border-cyan-400 bg-cyan-400/10 text-white" : "border-slate-700 bg-[#0B1220] text-slate-200 hover:border-slate-500"
      }`}
    >
      {children}
    </button>
  );
}

function BotonPrimario({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="min-h-12 w-full rounded-xl bg-cyan-400 px-4 py-3 font-extrabold text-[#04111F] transition disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function BotonSecundario({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="min-h-12 w-full rounded-xl border border-slate-600 px-4 py-3 font-semibold text-slate-100 transition disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function Mensaje({ children }: { children: ReactNode }) {
  return (
    <p role="status" aria-live="polite" className="text-sm text-slate-300">
      {children}
    </p>
  );
}

function Campo(props: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  inputMode?: "tel" | "email";
  autoComplete?: string;
}) {
  return (
    <label className="block text-sm text-slate-200" htmlFor={props.id}>
      {props.label}
      <input
        id={props.id}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        inputMode={props.inputMode}
        autoComplete={props.autoComplete}
        className="mt-1 min-h-12 w-full rounded-xl border border-slate-700 bg-[#0B1220] px-3 py-2 text-base text-white outline-none focus:border-cyan-400"
      />
    </label>
  );
}

function Barra({ etiqueta, valor }: { etiqueta: string; valor: number }) {
  return (
    <div>
      <div className="flex justify-between text-xs text-slate-300">
        <span>{etiqueta}</span>
        <span className="tabular-nums">{valor}</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded bg-slate-800" role="meter" aria-label={etiqueta} aria-valuemin={0} aria-valuemax={100} aria-valuenow={valor}>
        <div className="h-full bg-gradient-to-r from-cyan-400 to-violet-400" style={{ width: `${valor}%` }} />
      </div>
    </div>
  );
}
