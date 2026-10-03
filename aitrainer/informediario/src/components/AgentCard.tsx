import { META_DIARIA_HORAS, META_SEMANAL_HORAS, horaCaracas } from "../lib/fechas";
import { cn } from "../lib/cn";
import { lineaMinute } from "../lib/minute";
import { nombreVisible } from "../lib/nombre";
import type { FilaAgente } from "../types";

/**
 * Barra de progreso hacia una meta.
 *
 * Va con role="progressbar" y aria-valuenow porque el color verde/rojo es la
 * unica senal visual: un lector de pantalla tiene que poder leer el numero que
 * hay detras. Y el porcentaje se acota a 100 para pintar (Math.min) pero el
 * numero real NO se acota, asi que quien hizo 8h de 5h ve "8.0/5 h" y una barra
 * llena, no un 160% que no cabe.
 */
function Barra({
  valor,
  meta,
  etiqueta,
  tono,
}: {
  valor: number;
  meta: number;
  etiqueta: string;
  tono: "verde" | "ambar" | "rojo";
}) {
  const pct = meta > 0 ? Math.min(100, Math.round((valor / meta) * 100)) : 0;
  const color =
    tono === "verde" ? "bg-emerald-500" : tono === "ambar" ? "bg-amber-500" : "bg-rose-500";
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-[11px]">
        <span className="text-slate-500">{etiqueta}</span>
        <span className="font-semibold text-slate-700">
          {valor.toFixed(1)}
          <span className="font-normal text-slate-400">/{meta} h</span>
        </span>
      </div>
      <div
        className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200"
        role="progressbar"
        aria-valuenow={Math.round(valor * 10) / 10}
        aria-valuemin={0}
        aria-valuemax={meta}
        aria-label={`${etiqueta}: ${valor.toFixed(1)} de ${meta} horas`}
      >
        <div
          className={cn("barra-progreso h-full rounded-full", color)}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

/**
 * Tarjeta de un agente en el tablero.
 *
 * El color de fondo es el dato principal y esta TAMBIEN como texto ("Con login"
 * / "Sin login"), no solo como color: un informe de incidencias no puede
 * depender de que quien lo lea distinga verde de rojo.
 */
export default function AgentCard({
  fila,
  onJustificar,
}: {
  fila: FilaAgente;
  onJustificar: (f: FilaAgente) => void;
}) {
  const verde = fila.semaforo === "verde";
  const justificada = Boolean((fila.justificacion ?? "").trim());

  // Minute: NO es una fuente de horas del mismo reloj que el portal, asi que se
  // pinta aparte y nunca suma a las barras. Solo se muestra cuando hay fila de
  // Minute: ensenar "Sin dato" en 65 tarjetas para 6 cuentas seria ruido.
  const tieneMinute = fila.minuteMinutos !== null;
  const produjoMinute = (fila.minuteVideos ?? 0) > 0 || (fila.minuteMinutos ?? 0) > 0;

  return (
    <article
      className={cn(
        "animate-fade-in flex flex-col gap-3 rounded-xl border p-3.5 shadow-sm transition-shadow hover:shadow-md",
        verde ? "semaforo-verde border-emerald-200" : "semaforo-rojo border-rose-200"
      )}
    >
      {/* Cabecera: estado + nombre + supervisor */}
      <header className="flex items-start gap-2.5">
        <span
          aria-hidden="true"
          className={cn(
            "mt-1 h-2.5 w-2.5 shrink-0 rounded-full",
            verde ? "bg-emerald-500" : "pulso-rojo bg-rose-500"
          )}
        />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-bold leading-tight text-slate-800" title={nombreVisible(fila.nombre)}>
            {nombreVisible(fila.nombre)}
          </h3>
          <p className="truncate text-[11px] text-slate-500">
            {fila.supervisor}
            {fila.estado && fila.estado !== "activo" && (
              <span className="text-slate-400"> · {fila.estado}</span>
            )}
          </p>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide",
            verde ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
          )}
        >
          {verde ? "Con login" : "Sin login"}
        </span>
      </header>

      {/* De donde sale el verde: check-in explicito, produccion, o los dos. */}
      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
        <span
          className={cn(
            "rounded px-1.5 py-0.5 font-medium",
            fila.tieneCheckin ? "bg-sky-100 text-sky-700" : "bg-slate-100 text-slate-400"
          )}
        >
          {fila.tieneCheckin ? "✓ Check-in" : "✕ Sin check-in"}
        </span>
        <span
          className={cn(
            "rounded px-1.5 py-0.5 font-medium",
            fila.tieneHoras ? "bg-violet-100 text-violet-700" : "bg-slate-100 text-slate-400"
          )}
        >
          {fila.tieneHoras ? "✓ Produjo" : "✕ Sin horas"}
        </span>
        {fila.horaInicio && (
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">
            Entró {fila.horaInicio}
          </span>
        )}
        {fila.checkinAt && (
          <span className="text-slate-400">aviso {horaCaracas(fila.checkinAt)}</span>
        )}
      </div>

      {/* Minute: la unica senal de los marcadores "Asesor Comercial NNN", que no
          tienen login propio en el portal y por eso salen rojos. Va como badge
          y NO como barra: los minutos son de video producido entre 06:00 y
          21:00, no horas de jornada, y ponerlos junto a las metas los haria
          comparables, que es exactamente lo que no son. */}
      {tieneMinute && (
        <p
          className={cn(
            "rounded px-1.5 py-0.5 text-[10px] font-medium",
            produjoMinute ? "bg-indigo-50 text-indigo-700" : "bg-slate-100 text-slate-400"
          )}
          title={
            (produjoMinute
              ? "Minutos de video producido en Minute (06:00-21:00). No son horas de jornada."
              : "Minute no registra produccion para hoy. Puede ser una jornada sin scrapear.") +
            (fila.minuteLabel ? ` · cuenta: “${fila.minuteLabel}”` : "")
          }
        >
          {produjoMinute ? "✓ Minute " : "— Minute "}
          {lineaMinute({
            minutos: fila.minuteMinutos ?? 0,
            videos: fila.minuteVideos ?? 0,
            flagged: fila.minuteFlagged ?? 0,
            // El desglose de calidad no se guarda aplanado en la fila: el badge
            // solo ensena lo que se puede sostener con lo que hay.
            bonus: 0,
          })}
        </p>
      )}

      {/* Progreso: dia y semana. Son las dos metas del negocio. */}
      <div className="space-y-2">
        <Barra
          valor={fila.horasHoy}
          meta={META_DIARIA_HORAS}
          etiqueta="Hoy"
          tono={
            fila.horasHoy >= META_DIARIA_HORAS ? "verde" : fila.horasHoy > 0 ? "ambar" : "rojo"
          }
        />
        <Barra
          valor={fila.horasSemana}
          meta={META_SEMANAL_HORAS}
          etiqueta="Semana"
          tono={
            fila.horasSemana >= META_SEMANAL_HORAS
              ? "verde"
              : fila.horasSemana > 0
                ? "ambar"
                : "rojo"
          }
        />
      </div>

      {/* Proyeccion declarada y tareas */}
      {(fila.horasProyectadas !== null || fila.tareasProyectadas !== null) && (
        <p className="text-[11px] text-slate-500">
          {fila.horasProyectadas !== null && (
            <>
              Proyectó <b className="text-slate-700">{fila.horasProyectadas} h</b>
            </>
          )}
          {fila.horasProyectadas !== null && fila.tareasProyectadas !== null && " · "}
          {fila.tareasProyectadas !== null && (
            <>
              <b className="text-slate-700">{fila.tareasProyectadas}</b> tareas
            </>
          )}
          {fila.recolectorRaw && fila.recolectorRaw !== fila.nombre && (
            <span className="text-slate-400"> · en el grupo: “{fila.recolectorRaw}”</span>
          )}
        </p>
      )}

      {/* Justificacion ya escrita */}
      {justificada && (
        <p className="rounded-lg bg-amber-50 px-2.5 py-2 text-[11px] leading-snug text-amber-900 ring-1 ring-amber-200">
          <b>Justificado:</b> {fila.justificacion}
        </p>
      )}

      {/* Accion: solo para los rojos. Justificar a un verde no tiene sentido. */}
      {!verde && (
        <button
          type="button"
          onClick={() => onJustificar(fila)}
          className={cn(
            "w-full rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors",
            justificada
              ? "bg-slate-100 text-slate-600 hover:bg-slate-200"
              : "bg-rose-600 text-white hover:bg-rose-700"
          )}
        >
          {justificada ? "Editar justificación" : "Justificar ausencia"}
        </button>
      )}
    </article>
  );
}

