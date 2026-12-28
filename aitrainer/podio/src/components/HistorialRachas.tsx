import { motion } from "framer-motion";
import { CalendarDays, Flame, Trophy, TrendingUp, FlaskConical, BadgeCheck } from "lucide-react";
import { RachaInfo, SemanaRacha } from "../types";
import { META_SEMANAL_HORAS, fechaCorta } from "../utils/racha";

interface HistorialRachasProps {
  racha: RachaInfo | null | undefined;
  /** Cuántas semanas mostrar como detalle. El pie siempre suma el mes completo. */
  maxDetalle?: number;
}

const NOMBRE_MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/** 'YYYY-MM' → "diciembre 2026". */
function nombreMes(mes: string): string {
  const [y, m] = mes.split("-").map(Number);
  return `${NOMBRE_MESES[(m || 1) - 1]} ${y}`;
}

/**
 * RACHAS PASADAS (del mes activo).
 *
 * Cada fila es un RECORTE del mes: las semanas lun→dom intersectadas con el
 * mes calendario. Los recortes PARTICIONAN el mes (ningún día se repite ni
 * queda fuera; la primera semana puede venir recortada desde el día 1 y la
 * última muestra hasta hoy con la marca "en curso"). Por eso la suma de las
 * filas ES el total del mes a hoy, y el pie lo verifica en voz alta:
 *
 *   suma de semanas = total producido / aprobado del mes
 *
 * Antes se sumaban 8 filas dom→dom (la jornada del domingo de cierre se
 * contaba dos veces) y la semana en curso quedaba fuera: la suma no podía
 * dar el total del mes (caso Karegly, dic-2026: 85.2h mostradas vs 79.3h
 * reales aprobadas del mes).
 *
 * El número grande de cada fila son las horas APROBADAS (la meta de 25h se
 * mide sobre aprobadas, igual que el pago). Aparte van las producidas y el
 * residual sin aprobar (producidas − aprobadas: en revisión de QC +
 * rechazadas; por eso se rotula "sin aprobar" y no solo "QC").
 *
 * Si el agente no tiene filas diarias para derivar los recortes, se cae a
 * las semanas completas cerradas (comportamiento histórico) y no hay pie de
 * reconciliación mensual.
 */
export default function HistorialRachas({
  racha,
  maxDetalle = 6,
}: HistorialRachasProps) {
  if (!racha) return null;

  const buckets = racha.bucketsMes ?? [];
  const conBuckets = buckets.length > 0;
  // Respaldo histórico: semanas completas cerradas (historial[0] es la de curso).
  const [, ...cerradasLegacy] = racha.historial;
  const filas = conBuckets ? buckets : cerradasLegacy;
  const detalle = filas.slice(0, maxDetalle);

  if (filas.length === 0) {
    return (
      <div className="mt-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-3 py-2.5">
        <p className="text-[10px] font-bold text-slate-500 leading-snug">
          Todavía no hay semanas para mostrar este mes. La primera racha
          aparece cuando cierre el domingo.
        </p>
      </div>
    );
  }

  const cerradasMes = racha.semanasCerradasMes ?? 0;
  const verdesMes = filas.filter((b) => b.cumple && !b.enCurso).length;
  const pctMes =
    cerradasMes > 0 ? Math.round((verdesMes / cerradasMes) * 100) : 0;
  const sumaAprobadas = conBuckets
    ? racha.horasMesBucketsAprobadas
    : filas.reduce((acc, b) => acc + b.horas, 0);
  const sumaProducidas = conBuckets
    ? racha.horasMesBucketsProducidas
    : filas.reduce((acc, b) => acc + (b.producidas ?? b.horas), 0);
  const hayEnCurso = filas.some((b) => b.enCurso);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.1 }}
      className="mt-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-slate-500">
          <CalendarDays className="w-3.5 h-3.5" />
          Rachas pasadas
          {conBuckets && (
            <span className="text-slate-400 normal-case tracking-normal font-bold">
              · {nombreMes(racha.mesBuckets)}
            </span>
          )}
        </span>
        {racha.mejorRacha > 0 && (
          <span className="inline-flex items-center gap-1 text-[9.5px] font-black text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5">
            <Trophy className="w-3 h-3" />
            Mejor: {racha.mejorRacha} verde{racha.mejorRacha === 1 ? "" : "s"}
          </span>
        )}
      </div>

      {/* Resumen del periodo */}
      <div className="grid grid-cols-3 gap-1.5 mb-2.5">
        <Resumen
          icono={<Flame className="w-3 h-3" />}
          valor={
            conBuckets
              ? `${verdesMes}/${cerradasMes}`
              : `${racha.totalVerdes}/${racha.totalEvaluadas}`
          }
          etiqueta={conBuckets ? "verdes del mes" : "semanas verdes"}
        />
        <Resumen
          icono={<Trophy className="w-3 h-3" />}
          valor={String(racha.mejorRacha)}
          etiqueta="mejor racha"
        />
        <Resumen
          icono={<TrendingUp className="w-3 h-3" />}
          valor={`${conBuckets ? pctMes : racha.pctCumplimiento}%`}
          etiqueta={conBuckets ? "cumplimiento del mes" : "cumplimiento"}
        />
      </div>

      {/* Detalle semana por semana, de la más reciente a la más antigua */}
      <div className="flex flex-col gap-1">
        {detalle.map((s) => (
          <FilaSemana key={`${s.inicio}-${s.fin}-${s.cierreSemana ?? ""}`} semana={s} />
        ))}
      </div>

      {filas.length > detalle.length && (
        <p className="mt-1.5 text-[9px] font-mono text-slate-400 text-center">
          +{filas.length - detalle.length} semana
          {filas.length - detalle.length === 1 ? "" : "s"} anterior
          {filas.length - detalle.length === 1 ? "" : "es"} (el total de abajo las incluye)
        </p>
      )}

      {/* Reconciliación: la suma de las filas ES el total del mes. */}
      {conBuckets && (
        <div className="mt-2.5 border-t border-slate-100 pt-2">
          <p className="text-[9.5px] font-mono text-slate-600 leading-snug flex items-start gap-1">
            <BadgeCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-px" />
            <span>
              <span className="font-black text-slate-800">
                Total {nombreMes(racha.mesBuckets)}: {sumaProducidas.toFixed(1)}h producidas ·{" "}
                {sumaAprobadas.toFixed(1)}h aprobadas.
              </span>{" "}
              La suma de estas semanas es el total del mes: cada día cuenta una
              sola vez, sin duplicar el domingo de cierre.
              {hayEnCurso &&
                " La semana en curso va hasta hoy y se completa el domingo sin cambiar el total del mes."}
            </span>
          </p>
        </div>
      )}
    </motion.div>
  );
}

function Resumen({
  icono,
  valor,
  etiqueta,
}: {
  icono: React.ReactNode;
  valor: string;
  etiqueta: string;
}) {
  return (
    <div className="rounded-xl bg-slate-50 border border-slate-200 px-2 py-1.5 text-center">
      <span className="flex items-center justify-center gap-1 text-slate-400">
        {icono}
      </span>
      <span className="block text-[13px] font-black font-mono text-slate-900 leading-tight">
        {valor}
      </span>
      <span className="block text-[8px] font-bold uppercase tracking-wide text-slate-400 leading-tight">
        {etiqueta}
      </span>
    </div>
  );
}

function FilaSemana({ semana }: { semana: SemanaRacha }) {
  const meta = META_SEMANAL_HORAS;
  const cumple = semana.evaluable && semana.cumple && !semana.enCurso;
  // Residual sin aprobar (producidas − aprobadas): en revisión de QC o
  // rechazadas. `null` = sin dato, distinguido de un 0 real.
  const sinAprobar = semana.qc ?? 0;
  const sinDatoResidual = semana.qc == null;
  const producidas = semana.producidas ?? semana.horas;
  const difiereCompleta =
    semana.horasSemanaCompleta != null &&
    Math.abs(semana.horasSemanaCompleta - semana.horas) > 0.05;
  const titulo = difiereCompleta
    ? `Semana completa lun→dom cierra el ${fechaCorta(semana.cierreSemana ?? semana.fin)} con ${(
        semana.horasSemanaCompleta as number
      ).toFixed(1)}h aprobadas; aquí se muestra solo la parte que cae en este mes`
    : undefined;

  return (
    <div
      className={`flex items-center gap-2 rounded-xl border px-2 py-1.5 ${
        !semana.evaluable
          ? "bg-slate-50 border-slate-200 border-dashed"
          : semana.enCurso
          ? "bg-sky-50/70 border-sky-200"
          : cumple
          ? "bg-emerald-50/70 border-emerald-200"
          : "bg-rose-50/60 border-rose-200"
      }`}
      title={titulo}
    >
      <span
        className={`shrink-0 w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-black text-white ${
          !semana.evaluable
            ? "bg-slate-300"
            : semana.enCurso
            ? "bg-sky-500"
            : cumple
            ? "bg-emerald-500"
            : "bg-rose-400"
        }`}
        aria-hidden
      >
        {!semana.evaluable ? "?" : semana.enCurso ? "●" : cumple ? "✓" : "✕"}
      </span>

      <span className="shrink-0 w-[74px]">
        <span className="block text-[9.5px] font-black text-slate-700 leading-tight">
          {fechaCorta(semana.fin)}
        </span>
        <span className="block text-[8px] font-mono text-slate-400 leading-tight">
          desde {semana.inicio.slice(8)}/
          {semana.inicio.slice(5, 7)}
        </span>
      </span>

      <span className="shrink-0 text-right">
        <span
          className={`block text-[11px] font-black font-mono leading-tight ${
            semana.enCurso
              ? "text-sky-700"
              : cumple
              ? "text-emerald-700"
              : "text-rose-700"
          }`}
        >
          {semana.horas.toFixed(1)}h
        </span>
        <span className="block text-[8px] font-mono text-slate-400 leading-tight">
          {semana.enCurso ? "en curso" : `de ${meta}h`}
        </span>
      </span>

      <span className="flex-1 text-right">
        {!semana.evaluable ? (
          <span className="block text-[8.5px] font-mono text-slate-400 leading-tight">
            sin datos
          </span>
        ) : (
          <>
            <span className="block text-[8.5px] font-mono text-slate-500 leading-tight">
              {producidas.toFixed(1)}h producidas
            </span>
            {sinAprobar > 0.05 && (
              <span className="text-amber-600 font-bold inline-flex items-center gap-0.5 text-[8.5px] font-mono leading-tight">
                <FlaskConical className="w-2.5 h-2.5" />
                {sinAprobar.toFixed(1)}h sin aprobar
              </span>
            )}
            {sinAprobar <= 0.05 && sinDatoResidual && (
              <span className="block text-[8.5px] font-mono text-slate-300 leading-tight">
                sin dato
              </span>
            )}
          </>
        )}
      </span>
    </div>
  );
}
