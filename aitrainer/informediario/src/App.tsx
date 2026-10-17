import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchInformeRango,
  fetchMinuteDia,
  fetchPodioDaily,
  fetchPodioHoy,
  fetchRoster,
  guardarCheckins,
  guardarJustificacion,
} from "./supabase";
import {
  construirInforme,
  describirCorte,
  esPlaceholder,
  type CheckinParaGuardar,
  type ClaveCorte,
  type ContextoCorte,
} from "./lib/metricas";
import {
  claveCaracas,
  claveDiaInforme,
  fechaBonita,
  fechaCorta,
  horaCaracas,
  msParaRotarDia,
  sumarDias,
  textoHastaRotar,
  ventanaDiaInforme,
} from "./lib/fechas";
import { cn } from "./lib/cn";
import { coincideNombre, nombreVisible } from "./lib/nombre";
import AgentCard from "./components/AgentCard";
import KpiStrip from "./components/KpiStrip";
import DetalleCorteModal from "./components/DetalleCorteModal";
import PasteModal from "./components/PasteModal";
import JustifyModal from "./components/JustifyModal";
import ReportModal from "./components/ReportModal";
import type {
  AgenteRoster,
  FilaAgente,
  InformeDiaRow,
  MinuteDiaRow,
  PodioDiaRow,
  PodioHoyRow,
} from "./types";

/** Dias de historico de check-ins que se piden para la reincidencia. */
const DIAS_REINCIDENCIA = 7;
/** Dias de horas que se piden (cubren la semana de racha con holgura). */
const DIAS_HORAS = 30;

type Vista = "todos" | "verdes" | "rojos";

interface Aviso {
  tipo: "ok" | "error";
  texto: string;
}

export default function App() {
  /**
   * Clave del dia que se esta reportando.
   *
   * NO es la fecha de calendario: despues de las 8:01 pm el dia siguiente ya
   * arranco, asi que el informe pasa a mirar manana aunque el reloj siga en
   * hoy. Es lo que pide el negocio para que el check-in pegado a las 8:30 pm
   * caiga en el dia nuevo y no en el que ya cerro.
   *
   * Es estado y no una constante de modulo porque tiene que ROTAR SOLO: el
   * portal se deja abierto en una tablet durante el turno entero, y al llegar
   * las 8:01 pm tiene que cambiar de dia sin que nadie recargue (ver el
   * temporizador mas abajo).
   */
  const [fecha, setFecha] = useState(() => claveDiaInforme(new Date()));

  const [roster, setRoster] = useState<AgenteRoster[]>([]);
  const [podioHoy, setPodioHoy] = useState<PodioHoyRow[]>([]);
  const [informeHoy, setInformeHoy] = useState<InformeDiaRow[]>([]);
  const [daily, setDaily] = useState<PodioDiaRow[]>([]);
  const [informe7d, setInforme7d] = useState<InformeDiaRow[]>([]);
  /**
   * Actividad de Minute del dia, por POSICION de "Asesor Comercial NNN".
   *
   * Es la unica fuente que no sale del portal: la RPC get_minute_dia() la lee de
   * minute_scrapper (migracion ...062). Va en su propio estado y NO se mezcla con
   * las horas porque son dos relojes distintos. `[]` significa "no se pudo leer"
   * y no "nadie produjo": el motor lo distingue con su propio indicador.
   */
  const [minute, setMinute] = useState<MinuteDiaRow[]>([]);
  /** ¿Respondio la RPC de Minute? Un `[]` puede ser un cero o una caida. */
  const [minuteOk, setMinuteOk] = useState(false);

  const [cargando, setCargando] = useState(true);
  const [errorFatal, setErrorFatal] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [guardando, setGuardando] = useState(false);

  // Filtros y vista
  const [busqueda, setBusqueda] = useState("");
  const [supervisor, setSupervisor] = useState("todos");
  const [vista, setVista] = useState<Vista>("todos");
  /**
   * Las filas "Asesor Comercial 001..015" son marcadores de posicion, no
   * agentes: dejan el tablero con ~15 rojos permanentes que tapan a los reales.
   * Apagado por defecto para no alterar la regla del negocio; con un clic se
   * limpian (ver esPlaceholder en lib/metricas).
   */
  const [soloReales, setSoloReales] = useState(false);

  /**
   * Drill-down de los KPI: que grupo de la franja se esta mirando.
   *
   * `corteAbierto` es el modal de "¿quienes son?"; `corteActivo` es el mismo
   * grupo aplicado como filtro de la cuadricula. Son dos pasos a proposito:
   * ver la lista y dejar el tablero recortado son decisiones distintas, y
   * aplicar el filtro solo con un clic robaria la vista completa que el
   * supervisor acaba de abrir.
   */
  const [corteAbierto, setCorteAbierto] = useState<ClaveCorte | null>(null);
  const [corteActivo, setCorteActivo] = useState<ClaveCorte | null>(null);

  /**
   * Al aplicar un corte hay que bajar a la cuadricula: el filtro vive mas
   * arriba y, si no se hace scroll, el tablero recortado queda fuera de
   * pantalla y parece que no paso nada.
   */
  const refCuadricula = useRef<HTMLDivElement | null>(null);

  // Modales
  const [abrirPaste, setAbrirPaste] = useState(false);
  const [objetivoJustificar, setObjetivoJustificar] = useState<FilaAgente | null>(null);
  const [abrirReporte, setAbrirReporte] = useState(false);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 4500);
    return () => clearTimeout(t);
  }, [aviso]);

  const cargar = useCallback(async () => {
    setCargando(true);
    setErrorFatal(null);
    try {
      // El roster es lo UNICO que si es imprescindible: sin el no hay
      // informe. El resto degrada a vacio con un aviso en consola.
      const [r, ph, ih, dl, i7, mn] = await Promise.all([
        fetchRoster(),
        fetchPodioHoy(),
        fetchInformeRango(fecha, fecha),
        fetchPodioDaily(DIAS_HORAS),
        fetchInformeRango(sumarDias(fecha, -DIAS_REINCIDENCIA), fecha),
        fetchMinuteDia(fecha),
      ]);
      setRoster(r);
      setPodioHoy(ph);
      setInformeHoy(ih);
      setDaily(dl);
      setInforme7d(i7);
      // Minute va en dos piezas: las filas y si la RPC contesto. Guardar solo las
      // filas pierde la diferencia entre "nadie produjo" y "no se pudo leer".
      setMinute(mn.filas);
      setMinuteOk(mn.ok);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setErrorFatal(
        `${msg}\n\nSi el error es "function get_informe_roster does not exist", falta aplicar la migración: ` +
          `node scripts/apply-migration.mjs supabase/migrations/20240101000057_informe_diario_portal.sql`
      );
    } finally {
      setCargando(false);
    }
  }, [fecha]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  /**
   * Renovacion diaria: el informe rota solo al dia siguiente a las 8:01 pm.
   *
   * Se programa con setTimeout al instante exacto en vez de con un setInterval
   * de un minuto, porque un interval se acumula con la latencia de cada vuelta
   * y en una tablet que lleva horas abierta se va desviendo. Aparte, un chequeo
   * de respaldo por si la laptop estuvo dormida y el timeout se quedo
   * congelado en segundo plano (cosa que si pasa al suspender el equipo).
   *
   * Al rotar se limpian los filtros: un corte de "meta 5 h" del dia anterior
   * sobre el dia nuevo daria una cuadricula vacia sin explicacion, y el filtro
   * de supervisor es el unico dato que el supervisor deberia tener queritable
   * de un dia a otro.
   */
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;

    const programar = () => {
      if (t) clearTimeout(t);
      t = setTimeout(rotar, Math.max(1000, msParaRotarDia(new Date()) + 500));
    };

    const rotar = () => {
      const nueva = claveDiaInforme(new Date());
      if (nueva !== fecha) {
        setFecha(nueva);
        setCorteActivo(null);
        setCorteAbierto(null);
        setObjetivoJustificar(null);
        setAviso({ tipo: "ok", texto: `Comenzó el día del ${fechaBonita(nueva)}.` });
      }
      programar();
    };

    programar();

    // Respaldo: si la pestana estuvo dormida, el timeout no se dispara solo.
    const alVolver = () => {
      if (document.visibilityState === "visible") rotar();
    };
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("focus", alVolver);

    return () => {
      if (t) clearTimeout(t);
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("focus", alVolver);
    };
  }, [fecha]);

  /** Recarga solo el parte guardado: justification y check-in, sin re-buscar
   *  el padron completo, para que guardar se sienta instantaneo. */
  const recargarParte = useCallback(async () => {
    const [ih, i7, mn] = await Promise.all([
      fetchInformeRango(fecha, fecha),
      fetchInformeRango(sumarDias(fecha, -DIAS_REINCIDENCIA), fecha),
      fetchMinuteDia(fecha),
    ]);
    setInformeHoy(ih);
    setInforme7d(i7);
    // Minute se relee aqui tambien: si se guarda un check-in y el scrape acaba de
    // pasar, este es el momento en que el supervisor espera ver el dato nuevo.
    setMinute(mn.filas);
    setMinuteOk(mn.ok);
  }, [fecha]);

  const informe = useMemo(
    () => {
      const fechaCalendario = claveCaracas(new Date());
      return construirInforme({ fecha, fechaCalendario, roster, podioHoy, informeHoy, daily, informe7d, minute, minuteOk });
    },
    [fecha, roster, podioHoy, informeHoy, daily, informe7d, minute, minuteOk]
  );

  const supervisores = useMemo(
    () => [...new Set(informe.filas.map((f) => f.supervisor))].sort((a, b) => a.localeCompare(b, "es")),
    [informe.filas]
  );

  /**
   * Contexto de los cortes: la ventana semanal se resuelve UNA vez y se reparte
   * a los tres consumidores (modal, chip y cuadricula).
   */
  const ctxCorte = useMemo<ContextoCorte>(
    () => ({ diasRestantes: informe.diasRestantes }),
    [informe.diasRestantes]
  );

  /** Cuantos hay en cada corte activo, para el chip de la barra de filtros. */
  const nCorteActivo = useMemo(() => {
    if (!corteActivo) return 0;
    return informe.filas.filter(describirCorte(corteActivo, ctxCorte).coincide).length;
  }, [corteActivo, ctxCorte, informe.filas]);

  const filasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const corte = corteActivo ? describirCorte(corteActivo, ctxCorte).coincide : null;
    return informe.filas.filter((f) => {
      if (vista === "verdes" && f.semaforo !== "verde") return false;
      if (vista === "rojos" && f.semaforo !== "rojo") return false;
      if (corte && !corte(f)) return false;
      if (supervisor !== "todos" && f.supervisor !== supervisor) return false;
      if (soloReales && esPlaceholder(f.nombre)) return false;
      if (q && !coincideNombre(q, f.nombre) && !`${f.supervisor}`.toLowerCase().includes(q))
        return false;
      return true;
    });
  }, [informe.filas, vista, supervisor, soloReales, busqueda, corteActivo, ctxCorte]);

  /** Aplica el corte al tablero, cierra el modal y baja a ver la cuadricula. */
  const aplicarCorteEnTablero = (c: ClaveCorte) => {
    setCorteActivo(c);
    setCorteAbierto(null);
    requestAnimationFrame(() => {
      refCuadricula.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  /** Cuantos marcadores de posicion hay ocultos ahora mismo. */
  const ocultos = useMemo(
    () => informe.filas.filter((f) => esPlaceholder(f.nombre)).length,
    [informe.filas]
  );

  /** Guardar los check-in pegados y volver a pintar el tablero. */
  const alGuardarCheckins = async (items: CheckinParaGuardar[]) => {
    setGuardando(true);
    try {
      const res = await guardarCheckins(fecha, items);
      await recargarParte();
      setAbrirPaste(false);
      const descartados = res.ignorados?.length ?? 0;
      setAviso({
        tipo: "ok",
        texto: descartados
          ? `Guardados ${res.guardados} check-in. ${descartados} no se guardaron: ${res.ignorados
              .map((i) => `${nombreVisible(i.entrada)} (${i.motivo})`)
              .join(", ")}.`
          : `Guardados ${res.guardados} check-in.`,
      });
    } catch (e) {
      setAviso({ tipo: "error", texto: `No se pudo guardar: ${e}` });
    } finally {
      setGuardando(false);
    }
  };

  /** Guardar (o borrar, con texto vacio) la justificacion de un rojo. */
  const alGuardarJustificacion = async (agente: string, texto: string) => {
    setGuardando(true);
    try {
      await guardarJustificacion(fecha, agente, texto);
      await recargarParte();
      setObjetivoJustificar(null);
      setAviso({
        tipo: "ok",
        texto: texto
          ? `Justificación guardada para ${nombreVisible(agente)}.`
          : `Justificación de ${nombreVisible(agente)} borrada.`,
      });
    } catch (e) {
      setAviso({ tipo: "error", texto: `No se pudo guardar: ${e}` });
    } finally {
      setGuardando(false);
    }
  };

  // --- Pantallas de carga / error -----------------------------------------
  if (cargando) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-sky-200 border-t-sky-600" />
          <p className="mt-4 text-sm text-slate-500">Cargando el informe de hoy…</p>
        </div>
      </div>
    );
  }

  if (errorFatal) {
    return (
      <div className="mx-auto max-w-2xl p-6">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6">
          <h1 className="text-lg font-bold text-rose-800">No se pudo cargar el informe</h1>
          <pre className="mt-3 whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-rose-700">
            {errorFatal}
          </pre>
          <button
            type="button"
            onClick={cargar}
            className="mt-4 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }


  const k = informe.kpis;

  // El dia del informe NO es el dia de calendario: corre del anterior 20:01 al
  // actual 20:00. Decirlo en la cabecera es lo que evita la confusion de leer
  // "2 de octubre" y suponer que son las horas de la madrugada del 2.
  const ventana = ventanaDiaInforme(fecha);

  // Cuando falta poco para el corte, el supervisor tiene que verlo. Pegar el
  // check-in despues de las 8:01 pm cae en el dia NUEVO, y si no se dice, un
  // parte cae en la fecha equivocada sin que nadie entienda por que.
  const msAlCorte = msParaRotarDia(new Date());
  const cercaDelCorte = msAlCorte < 45 * 60_000;

  return (
    <div className="min-h-screen">
      {/* ---------------- Cabecera ---------------- */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <h1 className="text-base font-bold text-slate-800 sm:text-lg">
              Informe diario de rendimiento
            </h1>
            <p className="text-[11px] text-slate-500">
              {fechaBonita(fecha)} · {ventana.texto} · {k.total} agentes en el informe
              {k.rosterTotal !== k.total && ` (de ${k.rosterTotal})`}
            </p>
            {/* Cuenta regresiva al corte. Solo aparece cerca del cierre: un reloj
                permanente arriba distrae de lo que si importa, que es el numero. */}
            {cercaDelCorte && (
              <p className="mt-0.5 text-[10px] font-medium text-amber-600">
                El día cierra a las 8:00 pm ({textoHastaRotar(msAlCorte)}); después
                de las 8:01 pm los check-ins van al día siguiente.
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAbrirPaste(true)}
              className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-100"
            >
              📋 Pegar check-ins
            </button>
            <button
              type="button"
              onClick={() => setAbrirReporte(true)}
              disabled={k.total === 0}
              className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-900 disabled:opacity-40"
            >
              📊 Generar informe
            </button>
            <button
              type="button"
              onClick={cargar}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50"
              aria-label="Actualizar datos"
            >
              ⟳
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-4 px-4 py-4">
        {/* Sin captura de horas del dia, el tablero entero queda en cero. Sin este
            aviso, 76 tarjetas rojas se leen como "el equipo no trabaja hoy", que
            es justo lo que NO se sabe: lo que no hay son las horas. */}
        {!informe.captura.hay && (
          <div
            role="status"
            className="rounded-2xl border border-amber-300 bg-amber-50 p-4 ring-1 ring-amber-200"
          >
            <h2 className="text-sm font-bold text-amber-900">
              Todavía no hay horas registradas de este día
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-amber-900">
              Este informe cubre <strong>{ventana.texto}</strong> (día operativo:{" "}
              {fechaBonita(fecha)}). El portal de EmpowerLink todavía no ha subido
              las horas de ese día
              {informe.captura.ultimaDisponible && (
                <>
                  ; lo último disponible es del{" "}
                  <strong>{fechaCorta(informe.captura.ultimaDisponible)}</strong>
                </>
              )}
              . <strong>No se están mostrando las de ese otro día</strong>, porque no
              son las de hoy.
            </p>
            <p className="mt-1 text-xs text-amber-800">
              Mientras tanto, el semáforo solo refleja los <strong>check-ins del
              grupo</strong>: quien no mandó ninguno no aparece en rojo por falta
              de horas, sino porque no hay dato. Los {k.rojosSinConfirmar} “sin
              login” son <strong>sin dato</strong>, no ausencias confirmadas.
            </p>
          </div>
        )}

        {aviso && (
          <div
            role="status"
            className={cn(
              "animate-fade-in rounded-xl px-4 py-2.5 text-xs font-medium",
              aviso.tipo === "ok"
                ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
                : "bg-rose-50 text-rose-800 ring-1 ring-rose-200"
            )}
          >
            {aviso.texto}
          </div>
        )}

        {/* Las tarjetas abren el listado de quienes son ese numero. El "meta 5h
            hoy" es el que mas se usa: es la pregunta del cierre del dia. */}
        <KpiStrip
          kpis={k}
          onAbrirCorte={setCorteAbierto}
          corteActivo={corteActivo}
        />

        {/* Explicacion del criterio. Sin esto, un supervisor no sabe por que
            alguien sin check-in aparece en verde (si produjo horas) ni por que
            85 agentes no estan en el tablero. */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[11px] text-slate-500">
          <span className="font-semibold text-slate-600">Criterio:</span>
          <span>
            <span className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-500 align-middle" />
            Verde = hizo login (mandó check-in <i>o</i> el portal le registró horas)
          </span>
          <span>
            <span className="mr-1 inline-block h-2 w-2 rounded-full bg-rose-500 align-middle" />
            Rojo = sin registro; hay que justificar
          </span>
          <span className="text-slate-400">
            Fuera del tablero: {k.excluidosSinHeadmount} sin headmount, {k.excluidosInactivo}{" "}
            inactivos, {k.excluidosDebeEntregar} deben entregar headmount.
          </span>
        </div>


        {/* ---------------- Filtros ---------------- */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold">
            {(
              [
                ["todos", `Todos ${k.total}`],
                ["verdes", `Con login ${k.verdes}`],
                ["rojos", `Sin login ${k.rojos}`],
              ] as const
            ).map(([v, etiqueta]) => (
              <button
                key={v}
                type="button"
                onClick={() => setVista(v)}
                className={cn(
                  "rounded-md px-3 py-1.5 transition-colors",
                  vista === v ? "bg-white text-slate-800 shadow-sm" : "text-slate-500"
                )}
              >
                {etiqueta}
              </button>
            ))}
          </div>

          <select
            value={supervisor}
            onChange={(e) => setSupervisor(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            aria-label="Filtrar por supervisor"
          >
            <option value="todos">Todos los supervisores</option>
            {supervisores.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar agente…"
            className="min-w-40 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:max-w-64"
            aria-label="Buscar agente"
          />

          {corteActivo && (
          <span className="flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-800">
            {describirCorte(corteActivo, ctxCorte).titulo} · {nCorteActivo}
            <button
              type="button"
              onClick={() => setCorteActivo(null)}
              aria-label="Quitar el filtro de la tarjeta de métrica"
              className="rounded px-1 text-sky-500 transition-colors hover:bg-sky-100 hover:text-sky-800"
            >
              ✕
            </button>
          </span>
        )}

          <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] text-slate-600">
            <input
              type="checkbox"
              checked={soloReales}
              onChange={(e) => setSoloReales(e.target.checked)}
              className="accent-slate-700"
            />
            Solo agentes reales
            {/* La etiqueta decia "(N marcadores ocultos)" siempre, tambien con el
                interruptor APAGADO, cuando no habia nada oculto: contaba lo que
                se ocultaria, no lo que estaba oculto. Ahora dice cual de las dos
                cosas es. */}
            <span className="text-slate-400">
              {soloReales
                ? `(${ocultos} ocultos ahora)`
                : `(${ocultos} marcadores en el tablero)`}
            </span>
          </label>

          <span className="text-[11px] text-slate-400">
            {filasFiltradas.length} visibles
          </span>
        </div>

        {/* ---------------- Cuadricula ---------------- */}
        <div ref={refCuadricula} className="scroll-mt-24">
        {filasFiltradas.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <p className="text-sm font-semibold text-slate-600">
              No hay agentes con estos filtros
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Prueba limpiando la búsqueda o volviendo a “Todos”.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filasFiltradas.map((f) => (
              <AgentCard key={f.nombre} fila={f} onJustificar={setObjetivoJustificar} />
            ))}
          </div>
        )}
        </div>

        <footer className="pt-2 text-center text-[10px] text-slate-400">
          Fuentes: equipo_empowerlink · podio_hoy · v_daily_podio · informe_diario — datos
          leídos {horaCaracas(new Date().toISOString())} —{" "}
          <span className="underline decoration-dotted">aitrainer/informediario</span>
        </footer>
      </main>

      <PasteModal
        abierto={abrirPaste}
        onCerrar={() => setAbrirPaste(false)}
        roster={roster}
        fechaInforme={fecha}
        guardando={guardando}
        onGuardar={alGuardarCheckins}
      />

      <JustifyModal
        fila={objetivoJustificar}
        fechaInforme={fecha}
        guardando={guardando}
        onCerrar={() => setObjetivoJustificar(null)}
        onGuardar={alGuardarJustificacion}
      />

      <ReportModal abierto={abrirReporte} onCerrar={() => setAbrirReporte(false)} datos={informe} />

      {/* El listado de "quienes son" sale del MISMO informe que ya esta en
          memoria, asi que abrirlo no vuelve a pegarle a la base. */}
      <DetalleCorteModal
        corte={corteAbierto}
        filas={informe.filas}
        ctx={ctxCorte}
        fecha={fecha}
        onCerrar={() => setCorteAbierto(null)}
        onFiltrar={aplicarCorteEnTablero}
      />
    </div>
  );
}

