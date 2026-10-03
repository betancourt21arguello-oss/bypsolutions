import { META_DIARIA_HORAS, META_SEMANAL_HORAS } from "../lib/fechas";
import type { ClaveCorte } from "../lib/metricas";
import { cn } from "../lib/cn";
import type { Kpis } from "../types";

/**
 * Una tarjeta de la franja.
 *
 * Cuando trae `corte` se convierte en un <button> de verdad (no un div con
 * onClick): asi entra al tabulador, se abre con Enter y el lector de pantalla
 * lo anuncia. Sin eso, el unico modo de llegar a la lista de quienes llegaron
 * a la meta seria adivinar donde hacer clic.
 */
function Tile({
  etiqueta,
  valor,
  detalle,
  tono = "neutro",
  barra,
  corte,
  onAbrirCorte,
  activo = false,
}: {
  etiqueta: string;
  valor: string;
  detalle?: string;
  tono?: "neutro" | "verde" | "rojo" | "ambar";
  barra?: number;
  corte?: ClaveCorte;
  onAbrirCorte?: (c: ClaveCorte) => void;
  /** Este corte es el que esta filtrando el tablero ahora mismo. */
  activo?: boolean;
}) {
  const colorValor =
    tono === "verde"
      ? "text-emerald-600"
      : tono === "rojo"
        ? "text-rose-600"
        : tono === "ambar"
          ? "text-amber-600"
          : "text-slate-800";
  const colorBarra =
    barra === undefined
      ? "bg-slate-300"
      : barra >= 80
        ? "bg-emerald-500"
        : barra >= 40
          ? "bg-amber-500"
          : "bg-rose-500";

  const interior = (
    <>
      {/* Chevron: la unica senal de que la tarjeta se abre. Se queda siempre
          visible (no solo en :hover) porque el objetivo se usa en una tablet
          compartida, donde el puntero casi nunca esta encima. */}
      {corte && onAbrirCorte && (
        <span
          aria-hidden="true"
          className={cn(
            "absolute right-1.5 top-1.5 text-[11px] leading-none transition-colors",
            activo ? "text-sky-600" : "text-slate-300 group-hover:text-sky-500"
          )}
        >
          ▸
        </span>
      )}
      <p className="truncate text-[11px] text-slate-500">{etiqueta}</p>
      <p className={cn("mt-0.5 text-2xl font-bold leading-none", colorValor)}>{valor}</p>
      {detalle && <p className="mt-1 truncate text-[10px] text-slate-400">{detalle}</p>}
      {barra !== undefined && (
        <div
          className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          aria-valuenow={Math.round(barra)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${etiqueta}: ${Math.round(barra)}%`}
        >
          <div
            className={cn("barra-progreso h-full rounded-full", colorBarra)}
            style={{ width: `${Math.max(2, Math.min(100, barra))}%` }}
          />
        </div>
      )}
    </>
  );

  const base =
    "relative rounded-xl border border-slate-200 bg-white p-3 shadow-sm text-left";

  if (corte && onAbrirCorte) {
    return (
      <button
        type="button"
        onClick={() => onAbrirCorte(corte)}
        title={`${etiqueta}: ver quiénes`}
        aria-label={`${etiqueta}, ${valor}. Ver quiénes son`}
        aria-pressed={activo}
        className={cn(
          base,
          "group cursor-pointer transition-all hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-md",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-1",
          // El corte aplicado se queda marcado: si no, al filtrar por "meta 5h"
          // no hay forma de saber desde la franja por que la cuadricula esta
          // recortada.
          activo
            ? "border-sky-400 bg-sky-50/60 ring-1 ring-sky-200"
            : "hover:bg-white"
        )}
      >
        {interior}
      </button>
    );
  }

  return <div className={base}>{interior}</div>;
}

const n1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1);
const pct = (p: number, t: number) => (t > 0 ? Math.round((p / t) * 100) : 0);

/**
 * La franja de arriba: los 6 numeros que hay que ver sin desplazar.
 *
 * El orden es deliberado y sigue la pregunta del supervisor al abrir el
 * informe: primero CUANTOS se connecteron, despue CUANTO prometieron vs
 * cuanto hicieron, y al final el frente semanal de 25h (la meta que realmente
 * genera la conversacion con el agente).
 */
export default function KpiStrip({
  kpis,
  onAbrirCorte,
  corteActivo = null,
}: {
  kpis: Kpis;
  /** Si viene, las tarjetas se vuelven pulsables. Si falta, son informacion. */
  onAbrirCorte?: (c: ClaveCorte) => void;
  /** Corte que esta filtrando el tablero: la tarjeta se queda resaltada. */
  corteActivo?: ClaveCorte | null;
}) {
  return (
    <section
      aria-label="Resumen del día"
      className={cn(
        "grid grid-cols-2 gap-2.5 sm:grid-cols-3",
        // Una columna mas cuando Minute responde: con 7 tarjetas en 6 columnas
        // la ultima caeria sola a una fila nueva y pareceria de otra franja.
        kpis.minuteOk ? "lg:grid-cols-7" : "lg:grid-cols-6"
      )}
    >
      <Tile
        etiqueta="En el informe"
        valor={String(kpis.total)}
        detalle={`de ${kpis.rosterTotal} en la base`}
        corte="todos"
        onAbrirCorte={onAbrirCorte}
        activo={corteActivo === "todos"}
      />
      <Tile
        etiqueta="Con login"
        valor={String(kpis.verdes)}
        detalle={`${pct(kpis.verdes, kpis.total)}% del equipo`}
        tono="verde"
        barra={pct(kpis.verdes, kpis.total)}
        corte="conLogin"
        onAbrirCorte={onAbrirCorte}
        activo={corteActivo === "conLogin"}
      />
      <Tile
        etiqueta="Sin login"
        valor={String(kpis.rojos)}
        detalle={
          kpis.rojosSinJustificar > 0
            ? `${kpis.rojosSinJustificar} sin justificar`
            : "todas justificadas"
        }
        tono="rojo"
        barra={pct(kpis.rojos, kpis.total)}
        corte="sinLogin"
        onAbrirCorte={onAbrirCorte}
        activo={corteActivo === "sinLogin"}
      />
      <Tile
        etiqueta="Proyectado / hecho"
        valor={`${n1(kpis.horasHechas)} h`}
        detalle={`proyectaron ${n1(kpis.horasProyectadas)} h · ${kpis.pctCumplimiento}%`}
        tono={kpis.pctCumplimiento >= 100 ? "verde" : kpis.pctCumplimiento >= 80 ? "ambar" : "rojo"}
        corte="conCheckin"
        onAbrirCorte={onAbrirCorte}
        activo={corteActivo === "conCheckin"}
      />
      <Tile
        etiqueta={`Meta ${META_DIARIA_HORAS}h hoy`}
        valor={`${kpis.cumplenMetaDiaria}`}
        detalle={`faltan ${n1(kpis.brechaDiaria)} h`}
        tono={kpis.cumplenMetaDiaria >= kpis.total * 0.6 ? "verde" : "ambar"}
        corte="metaDiaria"
        onAbrirCorte={onAbrirCorte}
        activo={corteActivo === "metaDiaria"}
      />
      <Tile
        etiqueta={`Meta ${META_SEMANAL_HORAS}h semana`}
        valor={String(kpis.enRiesgoSemanal)}
        detalle={
          kpis.enRiesgoSemanal === 0
            ? `faltan ${n1(kpis.deficitSemanal)} h en total`
            : `${n1(kpis.deficitSemanal)} h de déficit`
        }
        tono={kpis.enRiesgoSemanal === 0 ? "verde" : "rojo"}
        corte="riesgo"
        onAbrirCorte={onAbrirCorte}
        activo={corteActivo === "riesgo"}
      />
      {/* Minute va al final y con su propio tono por dos razones: es la unica
          metrica que NO sale del portal (sale de otra plataforma, via scrape) y
          sus minutos NO son horas de jornada. Ponerla entre las metas la haria
          parecer comparable a "Meta 5h hoy".
          El detalle lleva la cobertura a proposito: "4 con actividad" sin la
          base ("de 6 cuentas") invita a leer 4/71, que no es lo que dice. */}
      {kpis.minuteOk && (
        <Tile
          etiqueta="Minutos Minute"
          valor={`${n1(kpis.minuteMinutos / 60)} h`}
          detalle={
            `${kpis.minuteConActividad} de ${kpis.minuteCuentas} cuentas` +
            (kpis.minuteFlagged > 0 ? ` · ${kpis.minuteFlagged} marcados` : "")
          }
          tono="neutro"
          corte="conMinute"
          onAbrirCorte={onAbrirCorte}
          activo={corteActivo === "conMinute"}
        />
      )}
    </section>
  );
}
