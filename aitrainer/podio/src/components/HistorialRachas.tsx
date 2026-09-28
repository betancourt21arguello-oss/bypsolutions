import { motion } from "framer-motion";
import { CalendarDays, Flame, Trophy, TrendingUp, FlaskConical } from "lucide-react";
import { RachaInfo, SemanaRacha } from "../types";
import { META_SEMANAL_HORAS, fechaCorta } from "../utils/racha";

interface HistorialRachasProps {
  racha: RachaInfo | null | undefined;
  /** Cuántas semanas mostrar como detalle. El resto se resume en el contador. */
  maxDetalle?: number;
}

/**
 * RACHAS PASADAS.
 *
 * Antes este dato se calculaba (`RachaInfo.semanasCerradas`) pero ninguna vista
 * lo mostraba: el podio solo pintaba la semana en curso y el contador de
 * verdes del mes. Con la foto semanal oficial (podio_semanal) ahora se puede
 * mostrar la trayectoria completa.
 *
 * Cada fila es una semana CERRADA de 8 días (domingo 20:01 → domingo 20:00) con
 * las horas que el agente produjo, y por separado lo aprobado y lo que sigue
 * en QC, que es lo que explica por qué una semana verde puede tener menos
 * horas cobradas todavía.
 */
export default function HistorialRachas({
  racha,
  maxDetalle = 6,
}: HistorialRachasProps) {
  if (!racha) return null;

  // `historial[0]` es la semana EN CURSO: no es un cierre, así que se salta y
  // las pastadas empiezan en la siguiente.
  const [, ...cerradas] = racha.historial;
  const detalle = cerradas.slice(0, maxDetalle);

  if (cerradas.length === 0) {
    return (
      <div className="mt-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-3 py-2.5">
        <p className="text-[10px] font-bold text-slate-500 leading-snug">
          Todavía no hay semanas cerradas para mostrar. La primera racha
          aparece cuando cierre el domingo.
        </p>
      </div>
    );
  }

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
          valor={`${racha.totalVerdes}/${racha.totalEvaluadas}`}
          etiqueta="semanas verdes"
        />
        <Resumen
          icono={<Trophy className="w-3 h-3" />}
          valor={String(racha.mejorRacha)}
          etiqueta="mejor racha"
        />
        <Resumen
          icono={<TrendingUp className="w-3 h-3" />}
          valor={`${racha.pctCumplimiento}%`}
          etiqueta="cumplimiento"
        />
      </div>

      {/* Detalle semana por semana, de la más reciente a la más antigua */}
      <div className="flex flex-col gap-1">
        {detalle.map((s) => (
          <FilaSemana key={`${s.inicio}-${s.fin}`} semana={s} />
        ))}
      </div>

      {cerradas.length > detalle.length && (
        <p className="mt-1.5 text-[9px] font-mono text-slate-400 text-center">
          +{cerradas.length - detalle.length} semana
          {cerradas.length - detalle.length === 1 ? "" : "s"} anterior
          {cerradas.length - detalle.length === 1 ? "" : "es"}
        </p>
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
  const cumple = semana.evaluable && semana.cumple;
  // El QC pendiente se guarda como `null` cuando no hay dato: se muestra como
  // "sin dato" en vez de 0, para no afirmar que no hay nada esperando.
  const qc = semana.qc ?? 0;
  const sinQc = semana.qc == null;

  return (
    <div
      className={`flex items-center gap-2 rounded-xl border px-2 py-1.5 ${
        !semana.evaluable
          ? "bg-slate-50 border-slate-200 border-dashed"
          : cumple
          ? "bg-emerald-50/70 border-emerald-200"
          : "bg-rose-50/60 border-rose-200"
      }`}
    >
      <span
        className={`shrink-0 w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-black text-white ${
          !semana.evaluable ? "bg-slate-300" : cumple ? "bg-emerald-500" : "bg-rose-400"
        }`}
        aria-hidden
      >
        {!semana.evaluable ? "?" : cumple ? "✓" : "✕"}
      </span>

      <span className="shrink-0 w-[74px]">
        <span className="block text-[9.5px] font-black text-slate-700 leading-tight">
          {fechaCorta(semana.fin)}
        </span>
        <span className="block text-[8px] font-mono text-slate-400 leading-tight">
          desde {fechaCorta(semana.inicio).split(" ")[1]}
        </span>
      </span>

      <span className="shrink-0 text-right">
        <span
          className={`block text-[11px] font-black font-mono leading-tight ${
            cumple ? "text-emerald-700" : "text-rose-700"
          }`}
        >
          {semana.horas.toFixed(1)}h
        </span>
        <span className="block text-[8px] font-mono text-slate-400 leading-tight">
          de {meta}h
        </span>
      </span>

      <span className="flex-1 text-right text-[8.5px] font-mono leading-tight">
        {!semana.evaluable ? (
          <span className="text-slate-400">sin datos</span>
        ) : (
          <>
            {semana.horasAprobadas != null && (
              <span className="block text-slate-500">
                {semana.horasAprobadas.toFixed(1)}h aprob.
              </span>
            )}
            {qc > 0 && (
              <span className="block text-amber-600 font-bold inline-flex items-center gap-0.5">
                <FlaskConical className="w-2.5 h-2.5" />
                {qc.toFixed(1)}h QC
              </span>
            )}
            {qc === 0 && sinQc && (
              <span className="block text-slate-300">sin dato QC</span>
            )}
          </>
        )}
      </span>
    </div>
  );
}
