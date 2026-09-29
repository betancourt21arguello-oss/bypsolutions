import { META_DIARIA_HORAS, META_SEMANAL_HORAS } from "../lib/fechas";
import { cn } from "../lib/cn";
import type { Kpis } from "../types";

function Tile({
  etiqueta,
  valor,
  detalle,
  tono = "neutro",
  barra,
}: {
  etiqueta: string;
  valor: string;
  detalle?: string;
  tono?: "neutro" | "verde" | "rojo" | "ambar";
  barra?: number;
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

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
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
    </div>
  );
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
export default function KpiStrip({ kpis }: { kpis: Kpis }) {
  return (
    <section aria-label="Resumen del día" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
      <Tile
        etiqueta="En el informe"
        valor={String(kpis.total)}
        detalle={`de ${kpis.rosterTotal} en la base`}
      />
      <Tile
        etiqueta="Con login"
        valor={String(kpis.verdes)}
        detalle={`${pct(kpis.verdes, kpis.total)}% del equipo`}
        tono="verde"
        barra={pct(kpis.verdes, kpis.total)}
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
      />
      <Tile
        etiqueta="Proyectado / hecho"
        valor={`${n1(kpis.horasHechas)} h`}
        detalle={`proyectaron ${n1(kpis.horasProyectadas)} h · ${kpis.pctCumplimiento}%`}
        tono={kpis.pctCumplimiento >= 100 ? "verde" : kpis.pctCumplimiento >= 80 ? "ambar" : "rojo"}
      />
      <Tile
        etiqueta={`Meta ${META_DIARIA_HORAS}h hoy`}
        valor={`${kpis.cumplenMetaDiaria}`}
        detalle={`faltan ${n1(kpis.brechaDiaria)} h`}
        tono={kpis.cumplenMetaDiaria >= kpis.total * 0.6 ? "verde" : "ambar"}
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
      />
    </section>
  );
}
