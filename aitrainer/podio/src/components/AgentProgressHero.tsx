import { motion } from "framer-motion";
import { Cpu, Sparkles, Flame, CalendarClock, TrendingUp, CircleDollarSign, FlaskConical, XCircle } from "lucide-react";
import { EquipoMember, ReferralStat, AjusteManual } from "../types";
import RobotAvatar from "./RobotAvatar";
import HistorialRachas from "./HistorialRachas";
import TierBadge from "./TierBadge";
import EodResumen from "./EodResumen";
import { getNeonLevel, getPago, getReferralBonus, fmt, getHorasMes } from "../utils/neon";
import { nombreVisible } from "../utils/nombre";
import { TARIFA_BASE, TARIFA_EXCEDENTE, TARIFA_RACHA, META_MENSUAL_HORAS, calcPago } from "../utils/tarifas";
import { getTierMeta } from "../utils/tiers";
import { fechaCorta } from "../utils/racha";
import { fraseRacha } from "../utils/rachaDaily";

interface AgentProgressHeroProps {
  member: EquipoMember;
  referralStats: ReferralStat[];
  onCelebrate: () => void;
}

/**
 * Ficha del agente:
 *  - Ingreso del mes (horas del mes × tarifa según racha + bono referidos).
 *  - Robot con animación según estado (meta 100h / racha / reposo).
 *  - Racha semanal: 25h desde el domingo 8:01 pm hasta el domingo 8:00 pm.
 *  - Racha diaria: 5h/día de referencia, promedio y ritmo necesario.
 *  - Verdes: 4 semanas verdes del mes = meta del mes cumplida.
 *  - Desglose del pago: primeras 100h del mes y tramo extra a $3.3344/h.
 */
export default function AgentProgressHero({
  member,
  referralStats,
  onCelebrate,
}: AgentProgressHeroProps) {
  const racha = member.racha ?? null;
  const pago = getPago(member);
  const pagoOverride = member.pagoOverride ?? null;
  const horas = pago.horas;
  const enRacha = racha?.enRacha ?? false;
  const tier = member.tier ?? 1;
  const meta = getTierMeta(tier);
  const metaHoras = meta.metaHoras;

  // AJUSTE MANUAL del mes (horas). El dinero ya esta dentro de `pago` porque
  // getPago() suma las horas del ajuste antes de calcPago(). Aqui separamos la
  // parte del ajuste para mostrarla como desglose propio.
  const ajusteManual: AjusteManual | null = member.ajusteManual ?? null;
  const ajusteHoras = ajusteManual?.ajuste_manual_monto ?? 0;
  const ajusteDinero =
    ajusteManual && ajusteHoras > 0
      ? ajusteHoras * pago.tarifaBase
      : 0;
  const lvl = getNeonLevel(horas, enRacha, tier);
  const refInfo = getReferralBonus(member.nombre, referralStats);
  const ingresoTotal = pago.pagoTotal + refInfo.bonus;
  const pctMes = Math.min(100, (horas / metaHoras) * 100);
  // QC de la semana en curso: lo que ya está producido pero sin aprobar.
  const qcSemana = racha?.qc.horasSemana ?? 0;

  // RACHA PENDIENTE: la semana llega a 25h sumando el QC, pero las horas
  // aprobadas todavia no llegan. Se pinta ambar en vez de verde para que el
  // agente sepa que su racha existe pero espera la aprobacion.
  const pendiente = racha?.rachaPendienteAprobacion ?? false;
  // `enRacha` sola es la semana anterior consolidada; el estadoSemana ya
  // incluye la proyeccion con QC, asi que se usa ese para el badge.
  const rachaVisible = enRacha || racha?.estadoSemana === "racha";

  const estadoBadge =
    tier === 2
      ? lvl.badge
      : rachaVisible
      ? pendiente
        ? "bg-gradient-to-r from-amber-400 to-yellow-500 text-white"
        : "bg-gradient-to-r from-emerald-500 to-teal-500 text-white"
      : racha?.estadoSemana === "sin-datos"
      ? "bg-slate-200 text-slate-600"
      : "bg-rose-100 text-rose-700 border border-rose-200";

  const tarifaReal = pago.tarifaBase;
  const estadoTexto =
    tier === 2
      ? `${lvl.name} · $${tarifaReal.toFixed(2)}/h`
      : rachaVisible
      ? pendiente
        ? `RACHA PENDIENTE DE QC · $${tarifaReal.toFixed(2)}/h`
        : `RACHA ACTIVA · $${tarifaReal.toFixed(2)}/h`
      : racha?.estadoSemana === "sin-datos"
      ? "RACHA EN EVALUACIÓN"
      : `SIN RACHA · $${tarifaReal.toFixed(2)}/h`;

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45 }}
      className="relative overflow-hidden rounded-3xl bg-white border border-blue-100 p-5 shadow-[0_8px_30px_-12px_rgba(2,132,199,0.12)]"
    >
      {/* Resplandor pastel ambiental */}
      <div
        className="pointer-events-none absolute -top-20 -right-20 w-56 h-56 rounded-full blur-3xl opacity-35"
        style={{ backgroundColor: lvl.hex }}
      />

      {/* Top: Ingreso Total */}
      <div className="relative z-10 flex items-center justify-end gap-3 mb-3">
        <button
          onClick={onCelebrate}
          className="flex items-center gap-1.5 rounded-full bg-slate-900 text-white px-3.5 py-2 text-xs font-black transition-transform hover:scale-105 active:scale-95 shadow-sm"
          title="Toca para celebrar"
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          <span>{fmt(ingresoTotal)}</span>
          <span className="font-semibold text-slate-300 text-[10px]">
            (${pago.tarifaBase.toFixed(2)}/h)
          </span>
        </button>
      </div>

      {/* Centro: RobotAvatar + Saludo */}
      <div className="relative z-10 flex items-center gap-4 py-1">
        <RobotAvatar
          horas={horas}
          enRacha={enRacha}
          semanasEnRacha={racha?.semanasEnRacha ?? 0}
          tier={tier}
          size={118}
        />

        <div className="flex-1 min-w-0">
          <h2 className="text-xl font-black tracking-tight text-slate-900 leading-tight">
            Hola, {nombreVisible(member.nombre).split(" ")[0]} 🤖
          </h2>
          <p className="text-[11px] text-slate-500 mt-0.5 truncate">
            Célula {member.supervisor || "Comunidad ByP"} · Androide IA
          </p>

          <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
            <span
              className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[10px] font-black tracking-widest uppercase ${lvl.badge}`}
            >
              <Cpu className="w-3 h-3" /> {lvl.name}
            </span>
            <TierBadge tier={member.tier} size="md" headmountPropio={member.headmount_propio} />
            {refInfo.count > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                +{refInfo.count} ref (${refInfo.bonus})
              </span>
            )}
          </div>
          {/* Horas aprobadas de la API (semana en curso / semana pasada) — solo Tier 2. */}
          {tier === 2 && member.ttapi && (
            <div className="flex items-center gap-3 mt-1.5 text-[10px] font-mono font-bold">
              <span className="text-emerald-700">
                Esta semana: {member.ttapi.semanaEnCurso.toFixed(1)}h aprobadas
              </span>
              <span className="text-slate-500">·</span>
              <span className="text-slate-600">
                Semana pasada: {member.ttapi.semanaPasada.toFixed(1)}h aprobadas
                {member.horasTier1 && member.horasTier1 > 0 && (
                  <>
                    <span className="text-slate-500"> · </span>
                    <span className="text-blue-600">
                      {member.horasTier1.toFixed(1)}h Tier 1 ($2/h)
                    </span>
                  </>
                )}
              </span>
            </div>
          )}
          <p className={`text-[11px] mt-1.5 font-bold ${lvl.text}`}>{lvl.tag}</p>
        </div>
      </div>

      {/* ================= RACHA SEMANAL ================= */}
      <div
        className={`relative z-10 mt-4 rounded-2xl border bg-gradient-to-b from-emerald-50/70 to-white p-3.5 ${
          enRacha ? "racha-glow border-emerald-300" : "border-emerald-100"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Flame className={`w-4 h-4 ${enRacha ? "text-emerald-600" : "text-slate-400"}`} />
            <span className="text-[11px] font-black uppercase tracking-widest text-slate-600">
              Racha semanal
            </span>
          </div>
          <span className={`text-[9.5px] font-black px-2.5 py-1 rounded-full uppercase ${estadoBadge}`}>
            {estadoTexto}
          </span>
        </div>

        {/* Verdes del mes (4 = meta del mes) */}
        <div className="flex items-center justify-between mt-2.5 gap-2">
          <div className="flex items-center gap-1.5">
            {Array.from({ length: racha?.verdesMeta ?? 4 }).map((_, i) => {
              const lleno = i < (racha?.verdes ?? 0);
              return (
                <motion.span
                  key={i}
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.05 * i }}
                  className={`w-6 h-6 rounded-full border-2 flex items-center justify-center text-[11px] font-black ${
                    lleno
                      ? "bg-gradient-to-br from-emerald-400 to-teal-500 border-emerald-500 text-white shadow-sm shadow-emerald-200"
                      : "bg-white border-slate-200 text-slate-300"
                  }`}
                  title={lleno ? "Semana con 25h cumplidas" : "Semana pendiente"}
                >
                  {lleno ? "✓" : i + 1}
                </motion.span>
              );
            })}
            <span className="ml-1 text-[10px] font-bold text-slate-500">
              {racha?.verdes ?? 0}/{racha?.verdesMeta ?? 4} verdes del mes
            </span>
          </div>
          {(racha?.verdes ?? 0) >= (racha?.verdesMeta ?? 4) && (
            <span className="text-[9.5px] font-black text-emerald-700 bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-full whitespace-nowrap">
              META DEL MES CUMPLIDA
            </span>
          )}
        </div>

        {/* Progreso 0 → 25h, con el desglose aprobado / en QC */}
        <div className="mt-3">
          <div className="flex justify-between text-[10px] font-mono font-bold text-slate-500 mb-1">
            {/* La meta de 25h se mide sobre lo APROBADO: el agente cumple con las
            horas que tiene aprobadas (lo que termina cobrando), igual que el
            pago. La producción diaria se muestra en el desglose de días abajo. */}
        <span title="Horas aprobadas esta semana. La meta de 25h se mide sobre estas.">
          {(racha?.horasSemana ?? 0).toFixed(1)}h aprobadas esta semana
        </span>
            {racha?.horasSemanaAprobadas != null &&
              Math.abs(racha.horasSemanaAprobadas - racha.horasSemana) > 0.05 && (
                <span className="text-amber-600">
                  {racha.horasSemanaAprobadas.toFixed(1)}h aprobadas
                </span>
              )}
            <span className={enRacha ? "text-emerald-600" : "text-slate-500"}>
              {racha && racha.faltanSemana > 0
                ? `${racha.faltanSemana.toFixed(1)}h para 25h`
                : "25h alcanzadas ✓"}
            </span>
          </div>
          {/* La barra necesita `relative`: el tramo ámbar de QC es `absolute`
              y, sin un ancestro posicionado, se ancla al contenedor de la
              tarjeta completa en vez de a la barra. Eso lo hacía ocupar media
              ficha (de ahí el bloque amarillo de la captura). */}
          <div className="relative h-2.5 rounded-full bg-white border border-emerald-100 overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${racha?.pctSemana ?? 0}%` }}
              transition={{ duration: 1.1, ease: "easeOut" }}
              // Con la racha pendiente de QC la barra aprobada se pinta ambar:
              // la meta se alcanza, pero no con horas ya aprobadas.
              className={
                pendiente
                  ? "h-full rounded-full bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-400"
                  : "h-full rounded-full bg-gradient-to-r from-emerald-400 via-teal-400 to-green-500"
              }
            />
            {/* Tramo ámbar: lo que ya está en QC y contaría si se aprueba. Se
                apila sobre la barra aprobada para que se vea lo cerca que está
                la meta SIN mentir sobre lo ya aprobado. */}
            {qcSemana > 0 && (
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(100 - (racha?.pctSemana ?? 0), (qcSemana / 25) * 100)}%` }}
                transition={{ duration: 1.1, ease: "easeOut" }}
                className="absolute inset-y-0 left-0 top-0 bg-amber-300/70 border-l-2 border-amber-500"
                style={{ left: `${racha?.pctSemana ?? 0}%` }}
                title={`${qcSemana.toFixed(1)}h esperando aprobación de QC`}
              />
            )}
          </div>

          {/* Aviso de racha pendiente: la meta ya se alcanza sumando el QC, pero
              las horas aprobadas todavia no llegan. Sin este bloque el badge
              ambar y la barra amarilla no explican POR QUE sigue en ambar, que
              es justo lo que el agente necesita saber. */}
          {pendiente && (
            <p className="mt-1.5 text-[9.5px] font-bold text-amber-900 bg-amber-50 border border-amber-300 rounded-lg px-2 py-1 leading-snug">
              Ya produjiste{" "}
              <span className="font-mono font-black">
                {(racha?.horasSemana ?? 0).toFixed(1)}h
              </span>
              , así que la semana cuenta. Te faltan{" "}
              <span className="font-mono font-black">
                {((racha?.horasSemanaAprobadas ?? 0) < 25
                  ? 25 - (racha?.horasSemanaAprobadas ?? 0)
                  : 0
                ).toFixed(1)}
                h
              </span>{" "}
              en aprobación de QC: cuando QC las acepte queda todo cobrado.
            </p>
          )}

          {/* Desglose QC: la razón por la que muchas semanas "no dan las 25h" */}
          {qcSemana > 0 && (
            <p className="mt-1.5 text-[9.5px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 leading-snug flex items-start gap-1.5">
              <FlaskConical className="w-3 h-3 shrink-0 mt-px" />
              <span>
                {qcSemana.toFixed(1)}h en QC, a la espera de aprobación. Con lo
                aprobado quedarías en{" "}
                <span className="font-mono font-black">
                  {((racha?.horasSemanaAprobadas ?? 0) + qcSemana).toFixed(1)}h
                </span>{" "}
                {racha?.cumpleProyectado
                  ? pendiente
                    ? "(racha en curso: se confirma al aprobar)"
                    : "(la meta se alcanzaría al aprobar)"
                  : ""}
                {racha?.qc.desactualizado && racha.qc.ultimaFecha
                  ? ` · último reporte: ${racha.qc.ultimaFecha}`
                  : ""}
              </span>
            </p>
          )}

          {/* Horas rechazadas (no_aprobadas) del MES EN CURSO por agente.
              Solo se muestra para Tier 1. Tier 2 usa el bar de la API de TTAI.
              El valor viene de daily_podio del mes corriente, no del acumulado
              general de equipo_empowerlink. */}
          {tier !== 2 && (racha?.horasRechazadas ?? 0) > 0 && (
            <p className="mt-1.5 text-[9.5px] font-bold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1 leading-snug flex items-start gap-1.5">
              <XCircle className="w-3 h-3 shrink-0 mt-px" />
              <span>
                {(racha?.horasRechazadas ?? 0).toFixed(1)}h rechazadas
                {" (no aprobadas) del mes en curso"}
              </span>
            </p>
          )}

          {/* Feedback de calidad (aviso_cliente) de empowerlink_calidad. */}
          {racha?.calidad?.aviso_cliente && (
            <p className="mt-1.5 text-[9.5px] font-bold text-slate-800 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 leading-snug flex items-start gap-1.5">
              <FlaskConical className="w-3 h-3 shrink-0 mt-px" />
              <span>
                Feedback de calidad:{" "}
                <span className="font-mono font-black italic">
                  "{racha.calidad.aviso_cliente}"
                </span>
                {racha.calidad.categoria && (
                  <span className="text-xs text-slate-500">
                    · {racha.calidad.categoria}
                  </span>
                )}
                {racha.calidad.aviso_expira && (
                  <span className="text-xs text-slate-500">
                    · expira {racha.calidad.aviso_expira}
                  </span>
                )}
              </span>
            </p>
          )}
        </div>

        {/* Racha diaria: un bloque por día de la semana (meta 5h/día).
            Son 8 columnas porque la semana va de domingo a domingo (20:01 →
            20:00), no de lunes a domingo. Cada bloque muestra las horas REALES del
            día: un 0 con `sinDatos` (el exportador no corrió) se distingue de un
            0 real, y un ámbar bajo el número señala las horas que están en QC. */}
        <div className="grid grid-cols-8 gap-1 mt-3">
          {(racha?.dias ?? []).map((d) => {
            const lleno = d.horas >= (racha?.metaDiaria ?? 5);
            const conQc = (d.qc ?? 0) > 0;
            return (
              <div key={d.fecha} className="flex flex-col items-center gap-1">
                <span
                  className={`text-[9px] font-black uppercase ${
                    d.esHoy ? "text-slate-900" : "text-slate-400"
                  }`}
                >
                  {fechaCorta(d.fecha).split(" ")[0]}
                </span>
                <span
                  className={`relative w-full h-8 rounded-lg border flex flex-col items-center justify-center text-[9px] font-mono font-black ${
                    d.esFuturo
                      ? "bg-slate-50 border-slate-100 text-slate-300"
                      : d.sinDatos
                      ? "bg-slate-100 border-dashed border-slate-300 text-slate-400"
                      : lleno
                      ? "bg-emerald-500 border-emerald-600 text-white"
                      : d.horas > 0
                      ? "bg-amber-100 border-amber-300 text-amber-800"
                      : "bg-slate-100 border-slate-200 text-slate-400"
                  }`}
                  title={
                    d.esFuturo
                      ? `${fechaCorta(d.fecha)}: todavía no llega`
                      : d.sinDatos
                      ? `${fechaCorta(d.fecha)}: el exportador no capturó este día`
                      : `${fechaCorta(d.fecha)}: ${d.horas.toFixed(1)}h aprobadas${
                          conQc ? ` + ${(d.qc ?? 0).toFixed(1)}h en QC` : ""
                        }`
                  }
                >
                  {d.esFuturo ? "·" : d.sinDatos ? "–" : d.horas.toFixed(1)}
                  {conQc && (
                    <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-amber-400 border border-amber-600" />
                  )}
                </span>
              </div>
            );
          })}
        </div>

        {/* Rachas pasadas: el historial de semanas cerradas. Antes este dato se
            calculaba pero no se mostraba en ninguna vista. */}
        <HistorialRachas racha={racha} />

        {/* Frase + ritmo */}
        <div className="mt-3 space-y-1.5">
          <p className="text-[11px] font-bold text-slate-700 leading-snug">{fraseRacha(racha, member.tier)}</p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-mono font-bold text-slate-500">
            <span className="inline-flex items-center gap-1">
              <CalendarClock className="w-3 h-3" />
              {racha?.cierraTexto ?? "Cierra el domingo a las 8:00 pm"}
            </span>
            <span>
              Hoy: {(racha?.horasHoy ?? 0).toFixed(1)}h /{" "}
              {(racha?.objetivoHoy ?? racha?.metaDiaria ?? 5).toFixed(1)}h
            </span>
            <span>Promedio: {(racha?.promedioDiario ?? 0).toFixed(1)}h/día</span>
            {(racha?.rachaDias ?? 0) > 0 && (
              <span className="text-emerald-700">
                Racha: {racha?.rachaDias} día{racha?.rachaDias === 1 ? "" : "s"} seguidos
              </span>
            )}
          </div>
          {racha?.requiereFinDeSemana && (
            <p className="text-[10.5px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1.5 leading-snug">
              Vas por debajo de 5h/día: necesitas {racha.ritmoNecesario.toFixed(1)}h por día
              restante (quedan {racha.diasRestantes} día{racha.diasRestantes === 1 ? "" : "s"}) —
              considera trabajar sábado o domingo para mantener la racha.
            </p>
          )}
        </div>

        {ajusteManual && (
          <p className="mt-1.5 text-[9.5px] font-bold text-blue-800 bg-blue-50 border border-blue-200 rounded-lg px-2 py-1 leading-snug flex items-start gap-1.5">
            <CircleDollarSign className="w-3 h-3 shrink-0 mt-px" />
            <span>
              Ajuste manual: <span className="font-mono font-black">+{ajusteHoras.toFixed(1)}h</span> ·{" "}
              <span className="font-mono font-black italic">{ajusteManual.ajuste_manual_concepto}</span>
            </span>
          </p>
        )}

        {/* ================= EoD RESUMEN ================= */}
        <div className="relative z-10 mt-4 pt-3 border-t border-slate-100">
          <EodResumen member={member} />
        </div>
      </div>


      {/* ================= META DEL MES (100h) ================= */}
      <div className="relative z-10 mt-4 pt-3 border-t border-slate-100">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
            {tier === 2 ? `Nivel máximo Tier 2 · ${metaHoras}h` : `Meta del mes · ${metaHoras}h`}
          </span>
          <span className={`text-[11px] font-mono font-black ${lvl.text}`}>
            {horas.toFixed(1)}/{metaHoras}h ⚡
          </span>
        </div>

        <div className="relative h-4 rounded-full bg-slate-100 border border-slate-200 overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${pctMes}%` }}
            transition={{ duration: 1.4, ease: "easeOut" }}
            className={`relative h-full rounded-full bg-gradient-to-r ${lvl.barGradient}`}
          >
            <div className="absolute inset-0 overflow-hidden rounded-full">
              <div className="laser-sweep" />
            </div>
          </motion.div>
          <div className="absolute top-0 bottom-0 w-0.5 bg-white/90" style={{ left: "100%" }} />
        </div>

        <div className="flex flex-wrap justify-between mt-1.5 gap-x-2 text-[9.5px] font-mono font-bold">
          <span className="text-slate-400">0h</span>
          <span className="text-slate-500">
            {pago.metaAlcanzada
              ? "Meta alcanzada: robot iluminado 🔆"
              : `${(metaHoras - horas).toFixed(1)}h para ${tier === 2 ? "el nivel máximo" : "encender la meta"}`}
          </span>
          <span className={pago.metaAlcanzada ? "text-amber-600" : "text-slate-400"}>
            {tier === 2
              ? `$${pago.tarifaBase.toFixed(2)}/h`
              : `+$${TARIFA_EXCEDENTE.toFixed(4)}/h extra`}
          </span>
        </div>

        {/* Desglose del pago */}
        <div className="grid grid-cols-3 gap-2 mt-3">
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-2.5 text-center">
            <span className="flex items-center justify-center gap-1 text-[8.5px] font-black uppercase tracking-wider text-slate-400">
              <CircleDollarSign className="w-3 h-3" /> {tier === 2 ? "Horas del mes" : `Primeras ${META_MENSUAL_HORAS}h`}
            </span>
            <span className="block text-sm font-black font-mono text-slate-900 mt-1">
              {fmt(pago.pagoBase)}
            </span>
            <span className="text-[9px] text-slate-500 font-mono">
              {pago.horasBase.toFixed(1)}h × ${pago.tarifaBase.toFixed(2)}
            </span>
          </div>

          <div
            className={`rounded-2xl border p-2.5 text-center ${
              tier !== 2 && pago.horasExcedente > 0
                ? "bg-gradient-to-br from-amber-50 to-orange-50 border-amber-200"
                : "bg-slate-50 border-slate-200"
            }`}
          >
            <span
              className={`flex items-center justify-center gap-1 text-[8.5px] font-black uppercase tracking-wider ${
                tier !== 2 && pago.horasExcedente > 0 ? "text-amber-700" : "text-slate-400"
              }`}
            >
              <TrendingUp className="w-3 h-3" /> {tier === 2 ? "Tarifa Tier 2" : "Horas extra"}
            </span>
            <span
              className={`block text-sm font-black font-mono mt-1 ${
                tier !== 2 && pago.horasExcedente > 0 ? "text-amber-800" : "text-slate-800"
              }`}
            >
              {tier === 2 ? `$${pago.tarifaBase.toFixed(2)}/h` : fmt(pago.pagoExcedente)}
            </span>
            <span
              className={`text-[9px] font-mono ${
                tier !== 2 && pago.horasExcedente > 0 ? "text-amber-600" : "text-slate-400"
              }`}
            >
              {tier === 2
                ? pagoOverride
                  ? `${pago.horasBase.toFixed(1)}h × $${pago.tarifaBase.toFixed(2)} + resto × $${pago.tarifaExcedente.toFixed(2)}`
                  : "1–50 / 51–80 / 81+ h"
                : `${pago.horasExcedente.toFixed(1)}h × $${TARIFA_EXCEDENTE.toFixed(4)}`}
            </span>
          </div>

          <div className="rounded-2xl bg-white border border-blue-200 p-2.5 text-center shadow-xs">
            <span className="block text-[8.5px] font-black uppercase tracking-wider text-blue-600">
              Total del mes
            </span>
            <span className="block text-sm font-black font-mono text-slate-900 mt-1">
              {fmt(pago.pagoTotal)}
            </span>
            <span className="text-[9px] text-slate-500 font-mono">
              {horas.toFixed(1)}h del mes
            </span>
          </div>
          {ajusteManual && (
            <div className="rounded-2xl border border-blue-200 bg-blue-50 p-2.5 text-center shadow-xs">
              <span className="block text-[8.5px] font-black uppercase tracking-wider text-blue-700">
                Ajuste manual
              </span>
              <span className="block text-sm font-black font-mono text-slate-900 mt-1">
                {fmt(ajusteDinero)}
              </span>
              <span className="text-[9px] text-slate-500 font-mono">
                +{ajusteHoras.toFixed(1)}h a tarifa vigente
              </span>
            </div>
          )}
          {pago.horasTier1 > 0 && (
            <div className="rounded-2xl border border-blue-200 bg-blue-50 p-2.5 text-center shadow-xs">
              <span className="block text-[8.5px] font-black uppercase tracking-wider text-blue-700">
                Horas Tier 1
              </span>
              <span className="block text-sm font-black font-mono text-slate-900 mt-1">
                {fmt(pago.pagoTier1)}
              </span>
              <span className="text-[9px] text-slate-500 font-mono">
                {pago.horasTier1.toFixed(1)}h × $2.00
              </span>
            </div>
          )}
        </div>

        <p className="mt-2 text-[9.5px] text-slate-400 font-medium leading-snug">
          {tier === 2 ? (
            pagoOverride ? (
              <>
                Pago especial de este mes: {pago.horasBase.toFixed(1)}h a $
                {pago.tarifaBase.toFixed(2)}/h y {pago.horasExcedente.toFixed(1)}h a $
                {pago.tarifaExcedente.toFixed(2)}/h. {pagoOverride.concepto}.
              </>
            ) : (
              <>
                Tarifas Tier 2 (tarifa única según el total de horas del mes): $2.50/h de 1 a
                50h · $3.00/h de 51 a 80h · $3.50/h desde 81h. No es progresivo: al cambiar
                de tramo se recalcula todo el mes.
              </>
            )
          ) : (
            <>
              Tarifas vigentes: ${TARIFA_BASE.toFixed(2)}/h hasta las 100h del mes · $
              {TARIFA_RACHA.toFixed(2)}/h al alcanzar las 100h · $
              {TARIFA_EXCEDENTE.toFixed(4)}/h por cada hora por encima de 100h. La
              racha semanal de 25h es reconocimiento: mantiene la semana en verde y
              el robot encendido, pero no cambia la tarifa.
            </>
          )}
        </p>
      </div>
    </motion.div>
  );
}

