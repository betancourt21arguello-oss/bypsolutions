import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchInformeRango,
  fetchMinuteDia,
  fetchMinuteLoginDia,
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
  MinuteLoginRow,
  PodioDiaRow,
  PodioHoyRow,
} from "./types";

const DIAS_REINCIDENCIA = 7;
const DIAS_HORAS = 30;

type Vista = "todos" | "verdes" | "rojos";

interface Aviso {
  tipo: "ok" | "error";
  texto: string;
}

export default function App() {
  const [fecha, setFecha] = useState(() => claveDiaInforme(new Date()));

  const [roster, setRoster] = useState<AgenteRoster[]>([]);
  const [podioHoy, setPodioHoy] = useState<PodioHoyRow[]>([]);
  const [informeHoy, setInformeHoy] = useState<InformeDiaRow[]>([]);
  const [daily, setDaily] = useState<PodioDiaRow[]>([]);
  const [informe7d, setInforme7d] = useState<InformeDiaRow[]>([]);
  const [minute, setMinute] = useState<MinuteDiaRow[]>([]);
  const [minuteOk, setMinuteOk] = useState(false);
  const [minuteLogin, setMinuteLogin] = useState<MinuteLoginRow[]>([]);
  const [minuteLoginOk, setMinuteLoginOk] = useState(false);

  const [cargando, setCargando] = useState(true);
  const [errorFatal, setErrorFatal] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [guardando, setGuardando] = useState(false);

  const [busqueda, setBusqueda] = useState("");
  const [supervisor, setSupervisor] = useState("todos");
  const [vista, setVista] = useState<Vista>("todos");
  const [soloReales, setSoloReales] = useState(false);

  const [corteAbierto, setCorteAbierto] = useState<ClaveCorte | null>(null);
  const [corteActivo, setCorteActivo] = useState<ClaveCorte | null>(null);

  const refCuadricula = useRef<HTMLDivElement | null>(null);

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
      const [r, ph, ih, dl, i7, mn, ml] = await Promise.all([
        fetchRoster(),
        fetchPodioHoy(),
        fetchInformeRango(fecha, fecha),
        fetchPodioDaily(DIAS_HORAS),
        fetchInformeRango(sumarDias(fecha, -DIAS_REINCIDENCIA), fecha),
        fetchMinuteDia(fecha),
        fetchMinuteLoginDia(fecha),
      ]);
      setRoster(r);
      setPodioHoy(ph);
      setInformeHoy(ih);
      setDaily(dl);
      setInforme7d(i7);
      setMinute(mn.filas);
      setMinuteOk(mn.ok);
      setMinuteLogin(ml.filas);
      setMinuteLoginOk(ml.ok);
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

  const recargarParte = useCallback(async () => {
    const [ih, i7, mn, ml] = await Promise.all([
      fetchInformeRango(fecha, fecha),
      fetchInformeRango(sumarDias(fecha, -DIAS_REINCIDENCIA), fecha),
      fetchMinuteDia(fecha),
      fetchMinuteLoginDia(fecha),
    ]);
    setInformeHoy(ih);
    setInforme7d(i7);
    setMinute(mn.filas);
    setMinuteOk(mn.ok);
    setMinuteLogin(ml.filas);
    setMinuteLoginOk(ml.ok);
  }, [fecha]);

  const informe = useMemo(
    () => {
      const fechaCalendario = claveCaracas(new Date());
      return construirInforme({
        fecha,
        fechaCalendario,
        roster,
        podioHoy,
        informeHoy,
        daily,
        informe7d,
        minute,
        minuteOk,
        minuteLogin,
        minuteLoginOk,
      });
    },
    [fecha, roster, podioHoy, informeHoy, daily, informe7d, minute, minuteOk, minuteLogin, minuteLoginOk]
  );

  const supervisores = useMemo(
    () => [...new Set(informe.filas.map((f) => f.supervisor))].sort((a, b) => a.localeCompare(b, "es")),
    [informe.filas]
  );

  const ctxCorte = useMemo<ContextoCorte>(
    () => ({ diasRestantes: informe.diasRestantes }),
    [informe.diasRestantes]
  );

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
      if (q && !coincideNombre(q, f.nombre) && `${f.supervisor}`.toLowerCase().includes(q) === false)
        return false;
      return true;
    });
  }, [informe.filas, vista, supervisor, soloReales, busqueda, corteActivo, ctxCorte]);

  const aplicarCorteEnTablero = (c: ClaveCorte) => {
    setCorteActivo(c);
    setCorteAbierto(null);
    requestAnimationFrame(() => {
      refCuadricula.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const ocultos = useMemo(
    () => informe.filas.filter((f) => esPlaceholder(f.nombre)).length,
    [informe.filas]
  );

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
  const ventana = ventanaDiaInforme(fecha);
  const msAlCorte = msParaRotarDia(new Date());
  const cercaDelCorte = msAlCorte < 45 * 60_000;

  return (
    <div className="min-h-screen">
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
              {fechaBonita(fecha)}). El portal de Tier 1 todavía no ha subido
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

        <KpiStrip
          kpis={k}
          onAbrirCorte={setCorteAbierto}
          corteActivo={corteActivo}
        />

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
          Fuentes: Tier 1 · podio_hoy · v_daily_podio · informe_diario — datos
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
