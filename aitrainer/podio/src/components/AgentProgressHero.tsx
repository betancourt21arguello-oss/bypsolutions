import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Cpu, Sparkles, Flame, CalendarClock, CircleDollarSign, FlaskConical, XCircle, Layers } from "lucide-react";
import { EodSemanaDia, EquipoMember, ReferralStat, AjusteManual } from "../types";
import RobotAvatar from "./RobotAvatar";
import HistorialRachas from "./HistorialRachas";
import TierBadge from "./TierBadge";
import EodResumen from "./EodResumen";
import IngresoBreakdown from "./IngresoBreakdown";
import { fetchEodSemanaFromSupabase } from "../supabase";
import { getNeonLevel, getPago, getReferralBonus, getNextUnlock, fmt } from "../utils/neon";
import { nombreVisible } from "../utils/nombre";
import { getTierMeta } from "../utils/tiers";
import { TARIFA_EXCEDENTE, TARIFA_RACHA } from "../utils/tarifas";
import { fechaCorta } from "../utils/racha";

interface AgentProgressHeroProps {
  member: EquipoMember;
  referralStats: ReferralStat[];
}

/**
 * Ficha del agente:
 *  - Ingreso del mes (horas del mes × tarifa según racha + bono referidos).
 *  - Robot con animación según estado (meta 100h / racha / reposo).
 *  - Racha semanal: 25h desde el domingo 8:01 pm hasta el domingo 8:00 pm.
 *  - Racha diaria: 5h/día de referencia, promedio y ritmo necesario.
 *  - Verdes: 4 semanas verdes del mes = meta del mes cumplida.
 *  - Desglose del pago: primeras 100h del mes y tramo extra a $3.33/h.
 */
export default function AgentProgressHero({
  member,
  referralStats,
}: AgentProgressHeroProps) {
  const racha = member.racha ?? null;
  const pago = getPago(member);
  const pagoOverride = member.pagoOverride ?? null;
  const horas = pago.horas;
  const enRacha = racha?.enRacha ?? false;
  const tier = member.tier ?? 1;
  const rango = member.tierRango ?? "base";
  const meta = getTierMeta(tier);
  const metaHoras = meta.metaHoras;

  // AJUSTE MANUAL del mes (horas). El dinero ya esta dentro de `pago` porque
  // getPago() suma las horas del ajuste antes de calcPago(). Aqui separamos la
  // parte del ajuste para mostrarla como desglose propio.
  const ajusteManual: AjusteManual | null = member.ajusteManual ?? null;
  const ajusteHoras = ajusteManual?.ajuste_manual_monto ?? 0;
  const ajusteDolares = ajusteManual?.ajuste_manual_dolares ?? 0;
  const lvl = getNeonLevel(horas, enRacha, tier);
  const refInfo = getReferralBonus(member.nombre, referralStats);
  const ingresoTotal = pago.pagoTotal + refInfo.bonus;
  // Próximo desbloqueo de TARIFA (fuente única: getNextUnlock). La barra de
  // este bloque avanza hacia el SIGUIENTE tramo (51/81/101 h en Tier 2, las
  // 100h en Tier 1), no hacia la meta final: el agente ve de un vistazo cuánto
  // le falta para la tarifa que le toca después.
  const unlock = getNextUnlock(horas, enRacha, tier, undefined, pagoOverride);
  const barHoras = unlock.nextAt ?? metaHoras;
  const pctNext = Math.min(100, (horas / barHoras) * 100);
  // QC de la semana en curso: lo que ya está producido pero sin aprobar.
  const qcSemana = racha?.qc.horasSemana ?? 0;

  // Horas reportadas en el EoD, por fecha, para la semana en curso. Sirven para
  // rellenar en azul los dias que EmpowerLink todavia NO capturo (sinDatos):
  // el agente ya cerro su jornada y sabemos cuantas horas giro, pero el QC del
  // scraper aun no publica aprobadas/ en revision. Cuando el dato real llega,
  // el dia deja de ser `sinDatos` y la cifra azul se reemplaza por la real.
  const emailsKey = [member.email, ...(member.emails ?? [])]
    .filter((e): e is string => typeof e === "string" && e.trim().length > 0)
    .map((e) => e.trim().toLowerCase())
    .join("|");
  const semanaDesde = racha?.dias?.[0]?.fecha ?? null;
  const semanaHasta = racha?.dias?.[racha.dias.length - 1]?.fecha ?? null;
  const [eodSemana, setEodSemana] = useState<Record<string, EodSemanaDia>>({});
  const [showBreakdown, setShowBreakdown] = useState(false);

  useEffect(() => {
    if (!semanaDesde || !semanaHasta) {
      setEodSemana({});
      return;
    }
    let cancel = false;
    const emails = emailsKey ? emailsKey.split("|") : [];
    fetchEodSemanaFromSupabase(member.nombre, emails, semanaDesde, semanaHasta)
      .then((dias) => {
        if (cancel) return;
        const mapa: Record<string, EodSemanaDia> = {};
        for (const d of dias) mapa[d.fecha] = d;
        setEodSemana(mapa);
      })
      .catch(() => {
        if (!cancel) setEodSemana({});
      });
    return () => {
      cancel = true;
    };
  }, [member.nombre, emailsKey, semanaDesde, semanaHasta]);

  // RACHA PENDIENTE: la semana llega a 25h sumando el QC, pero las horas
  // aprobadas todavia no llegan. Se pinta ambar en vez de verde para que el
  // agente sepa que su racha existe pero espera la aprobacion.
  const pendiente = racha?.rachaPendienteAprobacion ?? false;

  // Horas del EoD de la semana que EmpowerLink todavía no captura. No cuentan
  // para la meta (no están aprobadas), pero explican la diferencia entre la
  // rejilla (aprobadas + provisional) y el encabezado (solo aprobadas).
  const pendienteSemana = (racha?.dias ?? []).reduce((acc, d) => {
    if (d.esFuturo) return acc;
    const eod = eodSemana[d.fecha]?.validas ?? 0;
    return acc + Math.max(0, eod - (d.producidasT1 ?? d.horas));
  }, 0);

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
          onClick={() => setShowBreakdown(true)}
          className="flex items-center gap-1.5 rounded-full bg-slate-900 text-white px-3.5 py-2 text-xs font-black transition-transform hover:scale-105 active:scale-95 shadow-sm"
          title="Ver el desglose del ingreso"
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
            <TierBadge tier={member.tier} rango={member.tierRango} size="md" headmountPropio={member.headmount_propio} />
            {refInfo.count > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                +{refInfo.count} ref (${refInfo.bonus})
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ================= DETALLE DE HORAS POR FUENTE ================= */}
      {member.horasFuentes && (() => {
        const f = member.horasFuentes;
        const mostrarTier2Api = Math.abs(f.tier2Api) > 0.0001;
        const totalFuentes =
          f.empowerlink + f.ttai.aprobadas + f.fieldmotion.aprobadas + f.tier2Api;
        const hayInfoExtra =
          f.ttai.pendientes > 0.0001 ||
          f.ttai.rechazadas > 0.0001 ||
          f.fieldmotion.pendientes > 0.0001 ||
          f.fieldmotion.rechazadas > 0.0001;
        return (
          <div className="relative z-10 mt-3.5 rounded-2xl border border-slate-200/90 bg-slate-50/70 p-3">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-slate-600">
                <Layers className="w-3.5 h-3.5 text-blue-600" />
                Horas aprobadas del mes
              </span>
              <span className="text-[11px] font-mono font-black text-slate-900 tabular-nums">
                {totalFuentes.toFixed(1)} h
              </span>
            </div>
            <div
              className={`grid gap-1.5 ${
                mostrarTier2Api ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"
              }`}
            >
              <div className="rounded-xl bg-white border border-slate-200/80 px-2.5 py-2 text-center">
                <p className="text-[8.5px] font-black uppercase tracking-wide text-blue-600">
                  EmpowerLink
                </p>
                <p className="text-[14px] font-black font-mono text-slate-900 tabular-nums mt-0.5">
                  {f.empowerlink.toFixed(1)}
                  <span className="text-[9px] text-slate-400 ml-0.5">h</span>
                </p>
              </div>
              <div className="rounded-xl bg-white border border-slate-200/80 px-2.5 py-2 text-center">
                <p className="text-[8.5px] font-black uppercase tracking-wide text-violet-600">
                  TTAI
                </p>
                <p className="text-[14px] font-black font-mono text-slate-900 tabular-nums mt-0.5">
                  {f.ttai.aprobadas.toFixed(1)}
                  <span className="text-[9px] text-slate-400 ml-0.5">h</span>
                </p>
                {(f.ttai.pendientes > 0.0001 || f.ttai.rechazadas > 0.0001) && (
                  <p className="text-[8px] font-bold font-mono mt-0.5 leading-tight space-x-1">
                    {f.ttai.pendientes > 0.0001 && (
                      <span className="text-amber-600">
                        +{f.ttai.pendientes.toFixed(1)}h pend.
                      </span>
                    )}
                    {f.ttai.rechazadas > 0.0001 && (
                      <span className="text-rose-500">
                        {f.ttai.rechazadas.toFixed(1)}h rech.
                      </span>
                    )}
                  </p>
                )}
              </div>
              <div className="rounded-xl bg-white border border-slate-200/80 px-2.5 py-2 text-center">
                <p className="text-[8.5px] font-black uppercase tracking-wide text-teal-600">
                  FieldMotion
                </p>
                <p className="text-[14px] font-black font-mono text-slate-900 tabular-nums mt-0.5">
                  {f.fieldmotion.aprobadas.toFixed(1)}
                  <span className="text-[9px] text-slate-400 ml-0.5">h</span>
                </p>
                {(f.fieldmotion.pendientes > 0.0001 || f.fieldmotion.rechazadas > 0.0001) && (
                  <p className="text-[8px] font-bold font-mono mt-0.5 leading-tight space-x-1">
                    {f.fieldmotion.pendientes > 0.0001 && (
                      <span className="text-amber-600">
                        +{f.fieldmotion.pendientes.toFixed(1)}h pend.
                      </span>
                    )}
                    {f.fieldmotion.rechazadas > 0.0001 && (
                      <span className="text-rose-500">
                        {f.fieldmotion.rechazadas.toFixed(1)}h rech.
                      </span>
                    )}
                  </p>
                )}
              </div>
              {mostrarTier2Api && (
                <div className="rounded-xl bg-white border border-slate-200/80 px-2.5 py-2 text-center">
                  <p className="text-[8.5px] font-black uppercase tracking-wide text-indigo-600">
                    TTAI Tier 2
                  </p>
                  <p className="text-[14px] font-black font-mono text-slate-900 tabular-nums mt-0.5">
                    {f.tier2Api.toFixed(1)}
                    <span className="text-[9px] text-slate-400 ml-0.5">h</span>
                  </p>
                </div>
              )}
            </div>
            {hayInfoExtra && (
              <p className="mt-1.5 text-[8.5px] text-slate-400 font-medium text-center leading-snug">
                Solo suman las horas aprobadas. Pendientes y rechazadas son solo informativas.
              </p>
            )}
          </div>
        );
      })()}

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
            {pendienteSemana > 0.05 && (
              <span
                className="text-sky-600"
                title="Horas declaradas en el EoD que EmpowerLink aún no captura. Se pintan en azul en la rejilla; no cuentan para la meta hasta que se aprueben."
              >
                +{pendienteSemana.toFixed(1)}h EoD
              </span>
            )}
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
            0 real, y un ámbar bajo el número señala las horas que están en QC.
            Si el día sigue sin captura de EmpowerLink pero el agente YA cerró su
            jornada, se pinta en AZUL lo que reportó en el EoD sin rechazos. */}
        <div className="grid grid-cols-8 gap-1 mt-3">
          {(racha?.dias ?? []).map((d) => {
            // Cada día se muestra en APROBADAS. El EoD solo aporta la
            // DIFERENCIA entre lo que declaró el agente y lo que EmpowerLink ya
            // captura del Tier 1: sumar el EoD completo duplicaría las horas
            // que ya están aprobadas. Si EmpowerLink va adelante, manda
            // EmpowerLink y el día no se pinta en azul.
            const eodDia = !d.esFuturo ? eodSemana[d.fecha] : undefined;
            const horasEod = eodDia?.validas ?? 0;
            const producidasT1 = d.producidasT1 ?? d.horas;
            const pendiente = !d.esFuturo ? Math.max(0, horasEod - producidasT1) : 0;
            const provisional = pendiente > 0.05;
            const aprobadasTotales = d.aprobadas ?? d.horas;
            const horasVisibles = aprobadasTotales + pendiente;
            const lleno = horasVisibles >= (racha?.metaDiaria ?? 5);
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
                      : provisional
                      ? "bg-sky-100 border-sky-300 text-sky-800"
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
                      : provisional
                      ? `${fechaCorta(d.fecha)}: ${aprobadasTotales.toFixed(1)}h aprobadas + ${pendiente.toFixed(1)}h declaradas en el EoD que EmpowerLink aún no captura`
                      : d.sinDatos
                      ? `${fechaCorta(d.fecha)}: el exportador no capturó este día`
                      : `${fechaCorta(d.fecha)}: ${aprobadasTotales.toFixed(1)}h aprobadas${
                          conQc ? ` + ${(d.qc ?? 0).toFixed(1)}h en QC` : ""
                        }`
                  }
                >
                  {d.esFuturo
                    ? "·"
                    : provisional
                    ? horasVisibles.toFixed(1)
                    : d.sinDatos
                    ? "–"
                    : aprobadasTotales.toFixed(1)}
                  {conQc && (
                    <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-amber-400 border border-amber-600" />
                  )}
                </span>
              </div>
            );
          })}
        </div>
        {(racha?.dias ?? []).some(
          (d) =>
            !d.esFuturo &&
            (eodSemana[d.fecha]?.validas ?? 0) > (d.producidasT1 ?? d.horas) + 0.05
        ) && (
          <p className="mt-1.5 text-[8.5px] text-slate-400 font-medium leading-snug">
            Azul = horas declaradas en el EoD que EmpowerLink (Tier 1) aún no
            captura. Cuando el QC las publica, el día pasa a verde/ámbar con el
            dato real.
          </p>
        )}

        {/* ================= EoD RESUMEN ================= */}
        <div className="relative z-10 mt-4 pt-3 border-t border-slate-100">
          <EodResumen member={member} />
        </div>

        {/* Rachas pasadas: el historial de semanas cerradas. Antes este dato se
            calculaba pero no se mostraba en ninguna vista. */}
        <HistorialRachas racha={racha} />

        {/* Ritmo de la semana */}
        <div className="mt-3 space-y-1.5">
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

        {ajusteManual && (ajusteHoras > 0 || ajusteDolares > 0) && (
          <p className="mt-1.5 text-[9.5px] font-bold text-blue-800 bg-blue-50 border border-blue-200 rounded-lg px-2 py-1 leading-snug flex items-start gap-1.5">
            <CircleDollarSign className="w-3 h-3 shrink-0 mt-px" />
            <span>
              Ajuste manual:{ajusteDolares > 0 ? (
                <span className="font-mono font-black"> +{fmt(ajusteDolares)}</span>
              ) : (
                <span className="font-mono font-black"> +{ajusteHoras.toFixed(1)}h</span>
              )} ·{" "}
              <span className="font-mono font-black italic">{ajusteManual.ajuste_manual_concepto}</span>
            </span>
          </p>
        )}
      </div>


      {/* ================= SIGUIENTE TARIFA (desbloqueo) ================= */}
      <div className="relative z-10 mt-4 pt-3 border-t border-slate-100">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
            {tier === 0
              ? "Tier 0 · tarifa plana"
              : unlock.nextAt
              ? `Siguiente tarifa · ${unlock.nextAt}h`
              : pagoOverride && tier === 2
              ? "Pago especial del mes"
              : tier === 2
              ? rango === "elite"
                ? `Tier 2 Elite · conserva con ${metaHoras}h`
                : rango === "pro"
                ? `Tier 2 Pro · conserva con ${metaHoras}h`
                : `Nivel máximo Tier 2 · ${metaHoras}h`
              : `Meta del mes · ${metaHoras}h`}
          </span>
          <span className={`text-[11px] font-mono font-black ${lvl.text}`}>
            {tier === 0
              ? `${horas.toFixed(1)}h`
              : `${horas.toFixed(1)}/${barHoras}h ⚡`}
          </span>
        </div>

        <div className="relative h-4 rounded-full bg-slate-100 border border-slate-200 overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${pctNext}%` }}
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
          <span className={unlock.nextAt ? "text-slate-500" : "text-emerald-600"}>
            {tier === 0
              ? "Sin tramos"
              : unlock.nextAt && unlock.nextRate != null
              ? `Faltan ${unlock.faltan.toFixed(1)}h → $${unlock.nextRate.toFixed(2)}/h`
              : pagoOverride && tier === 2
              ? "Sin más tramos ✓"
              : tier === 2
              ? "Nivel máximo ✓"
              : "Meta alcanzada ✓"}
          </span>
          <span className={unlock.nextAt ? "text-slate-400" : "text-amber-600"}>
            ${pago.tarifaBase.toFixed(2)}/h
          </span>
        </div>

        {/* Solo el contexto que aporta: pago especial, cláusulas Pro/Elite, el
            +$3.33/h de Tier 1 y la leyenda "la racha no cambia la tarifa".
            La lista completa de tramos ya vive en NextUnlockModule. */}
        {(tier !== 2 || pagoOverride || unlock.nextAt == null || rango === "pro" || rango === "elite") && (
          <p className="mt-2 text-[9.5px] text-slate-400 font-medium leading-snug">
            {tier === 2 ? (
              pagoOverride ? (
                <>
                  Pago especial de este mes: {pago.horasBase.toFixed(1)}h a $
                  {pago.tarifaBase.toFixed(2)}/h y {pago.horasExcedente.toFixed(1)}h a $
                  {pago.tarifaExcedente.toFixed(2)}/h. {pagoOverride.concepto}.
                </>
              ) : unlock.nextAt == null ? (
                <>
                  Nivel máximo: ${pago.tarifaBase.toFixed(2)}/h en todas las horas del mes.
                  {rango === "pro" && " Con 115h cierras como Tier 2 Elite."}
                </>
              ) : rango === "pro" ? (
                "Tier 2 Pro: cierra el mes con 101h para conservar el rango."
              ) : (
                "Tier 2 Elite: conserva cerrando el mes con 101h o más."
              )
            ) : tier === 0 ? (
              <>Todas las horas del mes a ${pago.tarifaBase.toFixed(2)}/h, sin tramos.</>
            ) : unlock.nextAt != null ? (
              <>
                A las 100h (meta mínima): ${TARIFA_RACHA.toFixed(2)}/h y $
                {TARIFA_EXCEDENTE.toFixed(2)}/h por cada hora adicional. La racha
                semanal no cambia la tarifa.
              </>
            ) : (
              <>
                Meta alcanzada: ${TARIFA_RACHA.toFixed(2)}/h y $
                {TARIFA_EXCEDENTE.toFixed(2)}/h por cada hora adicional.
              </>
            )}
          </p>
        )}
      </div>

      {showBreakdown && (
        <IngresoBreakdown
          open={showBreakdown}
          onClose={() => setShowBreakdown(false)}
          pago={pago}
          ingresoTotal={ingresoTotal}
          refInfo={refInfo}
          ajusteManual={ajusteManual}
          tier={tier}
          nombre={member.nombre}
          horasFuentes={member.horasFuentes ?? null}
        />
      )}
    </motion.div>
  );
}

