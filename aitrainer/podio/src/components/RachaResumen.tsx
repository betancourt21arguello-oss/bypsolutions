import { motion } from "framer-motion";
import { Flame, Timer, CheckCircle2, AlertTriangle, Users, FlaskConical, XCircle } from "lucide-react";
import { EquipoMember } from "../types";
import { META_SEMANAL_HORAS, VERDES_META_MES, fechaCorta } from "../utils/racha";
import { nombreCorto } from "../utils/neon";
import TierBadge from "./TierBadge";

interface RachaResumenProps {
  members: EquipoMember[];
}

/**
 * Panorama de la racha semanal de toda la comunidad:
 *  - Cuándo cierra la semana (domingo 8:00 pm hora Venezuela).
 *  - Cuántos agentes ya aseguraron las 25h, cuántos están a punto y cuántos
 *    todavía pueden cerrar la racha.
 *  - Cuántos llevan 4 verdes (meta del mes).
 */
export default function RachaResumen({ members }: RachaResumenProps) {
  const withRacha = members.filter((m) => m.racha?.enRacha);
  const evaluando = members.filter((m) => m.racha?.estadoSemana === "sin-datos");
  const aPunto = members
    .filter((m) => {
      const r = m.racha;
      return (
        !!r && !r.enRacha && r.estadoSemana !== "sin-datos" && r.faltanSemana > 0 && r.faltanSemana <= 5
      );
    })
    .sort((a, b) => (a.racha?.faltanSemana ?? 0) - (b.racha?.faltanSemana ?? 0));
  const enJuego = members.filter((m) => {
    const r = m.racha;
    return !!r && !r.enRacha && r.estadoSemana !== "sin-datos" && r.faltanSemana > 5;
  });

  const verdesMes = members.filter((m) => (m.racha?.verdes ?? 0) >= VERDES_META_MES).length;
  // Suma de horas APROBADAS de la semana: es la base de la meta de 25h y del
  // anillo de avance del equipo. La racha se mide sobre aprobadas (lo que se
  // cobra), no sobre producción.
  const horasSemana = members.reduce((s, m) => s + (m.racha?.horasSemana ?? 0), 0);
  // Anillo radial: avance promedio del equipo hacia las 25h de la semana.
  const pctEquipo = Math.round(
    members.reduce((s, m) => s + (m.racha?.pctSemana ?? 0), 0) / Math.max(1, members.length)
  );

  // Residual sin aprobar: horas ya producidas que siguen sin aprobar (en
  // revisión de QC o rechazadas). Con la meta de 25h y el
  // equipo real, buena parte de la "falta" es QC esperando, no falta de
  // trabajo: mostrarlo por separado es la diferencia entre un tablero que se
  // ve enteramente rojo y uno que explica qué falta de verdad.
  const qcSemanaEquipo = members.reduce((s, m) => s + (m.racha?.qc.horasSemana ?? 0), 0);
  // Agentes cuya racha de la semana en curso depende de que QC apruebe: la meta
  // se alcanza sumando el QC, pero las horas aprobadas no llegan. Se cuentan
  // aparte porque NO son racha consolidada y conviene no mezclarlos en el
  // "en racha" del equipo.
  const conProyectado = members.filter((m) => m.racha?.cumpleProyectado && !m.racha?.enRacha);
  const pendientesQc = members.filter((m) => m.racha?.rachaPendienteAprobacion);
  const conQc = members.filter((m) => (m.racha?.qc.horasSemana ?? 0) > 0);
  // La mediana diaria del equipo: el umbral alcanzable de referencia. La meta
  // contractual sigue siendo 25h, pero este es el número con el que sí se puede
  // comparar a alguien sin que el tablero quede 100% rojo.
  //
  // Se calcula sobre el ÚLTIMO DÍA CON PRODUCCIÓN, no sobre hoy: el día en
  // curso viene provisional y con 0h para todo el equipo, así que tomar "hoy"
  // daría siempre 0 y la referencia nunca se mostraría.
  const medianaEquipoDia = (() => {
    const fechas = new Set<string>();
    for (const m of members) {
      for (const d of m.racha?.dias ?? []) if (!d.esFuturo && !d.sinDatos) fechas.add(d.fecha);
    }
    const candidatas = [...fechas].sort().reverse();
    for (const fecha of candidatas) {
      const delDia = members
        .map((m) => m.racha?.dias.find((d) => d.fecha === fecha))
        .filter((d): d is NonNullable<typeof d> => !!d && !d.sinDatos)
        .map((d) => d.horas)
        .filter((h) => h > 0)
        .sort((a, b) => a - b);
      if (delDia.length) {
        const mid = Math.floor(delDia.length / 2);
        return delDia.length % 2 ? delDia[mid] : (delDia[mid - 1] + delDia[mid]) / 2;
      }
    }
    return null;
  })();

  const primera = members[0]?.racha ?? null;
  const cierraMs = primera?.semana.cierraMs ?? 0;
  const restante = Math.max(0, cierraMs - Date.now());
  const dias = Math.floor(restante / 86_400_000);
  const horas = Math.floor((restante % 86_400_000) / 3_600_000);
  const cierreTxt = primera
    ? `${fechaCorta(primera.semana.fin)} · 8:00 pm (Venezuela)`
    : "domingo · 8:00 pm (Venezuela)";

  if (members.length === 0) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.45 }}
      className="relative overflow-hidden rounded-3xl border border-emerald-100 bg-gradient-to-br from-emerald-50/80 via-white to-teal-50/60 p-5 shadow-[0_8px_30px_-14px_rgba(16,185,129,0.25)]"
    >
      <div className="pointer-events-none absolute -top-16 -right-16 w-48 h-48 rounded-full bg-emerald-200/30 blur-3xl" />

      <div className="relative flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2.5 rounded-2xl bg-white border border-emerald-200 text-emerald-600 shadow-xs">
            <Flame className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-black text-slate-900">Racha semanal · reto de 25h</h3>
            <p className="text-[11px] text-slate-500 font-medium">
              Cierra el {cierreTxt} · 4 verdes = meta del mes (100h)
            </p>
          </div>
        </div>
        <span className="shrink-0 inline-flex items-center gap-2">
          {/* Anillo radial de avance promedio hacia las 25h */}
          <span
            className="relative w-12 h-12 rounded-full grid place-items-center shadow-xs"
            style={{
              background: `conic-gradient(#10b981 ${pctEquipo * 3.6}deg, #e2e8f0 0deg)`,
            }}
            title={`Avance promedio del equipo hacia las 25h: ${pctEquipo}%`}
          >
            <span className="absolute inset-[5px] rounded-full bg-white flex items-center justify-center">
              <span className="text-[10px] font-black font-mono text-emerald-700">{pctEquipo}%</span>
            </span>
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-800 bg-white border border-emerald-200 rounded-full px-2.5 py-1.5 shadow-xs">
            <Timer className="w-3.5 h-3.5" />
            {dias > 0 ? `${dias}d ` : ""}
            {horas}h
          </span>
        </span>
      </div>

      {/* KPIs */}
      <div className="relative grid grid-cols-3 gap-2 mt-4">
        <div className="rounded-2xl bg-white border border-emerald-200 p-3 text-center shadow-xs">
          <span className="flex items-center justify-center gap-1 text-[8.5px] font-black uppercase tracking-wider text-emerald-600">
            <CheckCircle2 className="w-3 h-3" /> En racha
          </span>
          <span className="block text-lg font-black font-mono text-emerald-700 mt-0.5">
            {withRacha.length}
          </span>
          <span className="text-[9px] text-slate-500 font-mono">25h esta semana</span>
        </div>

        <div className="rounded-2xl bg-white border border-amber-200 p-3 text-center shadow-xs">
          <span className="flex items-center justify-center gap-1 text-[8.5px] font-black uppercase tracking-wider text-amber-600">
            <AlertTriangle className="w-3 h-3" /> A punto
          </span>
          <span className="block text-lg font-black font-mono text-amber-700 mt-0.5">
            {aPunto.length}
          </span>
          <span className="text-[9px] text-slate-500 font-mono">les faltan ≤5h</span>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-3 text-center shadow-xs">
          <span className="flex items-center justify-center gap-1 text-[8.5px] font-black uppercase tracking-wider text-slate-500">
            <Users className="w-3 h-3" /> En juego
          </span>
          <span className="block text-lg font-black font-mono text-slate-700 mt-0.5">
            {enJuego.length}
          </span>
              <span className="text-[9px] text-slate-500 font-mono">
                {horasSemana.toFixed(0)}h aprobadas esta semana
              </span>
        </div>
        {pendientesQc.length > 0 && (
          <div
            className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-center shadow-xs"
            title="Llegarían a 25h aprobadas si se aprueba lo que tienen sin aprobar"
          >
            <span className="flex items-center justify-center gap-1 text-[8.5px] font-black uppercase tracking-wider text-amber-700">
              <FlaskConical className="w-3 h-3" /> Sin aprobar
            </span>
            <span className="block text-lg font-black font-mono text-amber-800 mt-0.5">
              {pendientesQc.length}
            </span>
            <span className="text-[9px] text-amber-700 font-mono">cerraría en verde al aprobar</span>
          </div>
        )}
        {/* Total de horas rechazadas del equipo DEL MES EN CURSO.
            Cada agente solo ve lo que le han rechazado este mes (no el
            acumulado general de equipo_empowerlink). */}
        {(() => {
          const rechazadasEquipo = members.reduce(
            (s, m) => s + (m.racha?.horasRechazadas ?? 0),
            0
          );
          if (rechazadasEquipo <= 0) return null;
          return (
            <div
              className="rounded-2xl bg-rose-50 border border-rose-200 p-3 text-center shadow-xs"
              title="Horas rechazadas / no aprobadas del equipo este mes"
            >
              <span className="flex items-center justify-center gap-1 text-[8.5px] font-black uppercase tracking-wider text-rose-700">
                <XCircle className="w-3 h-3" /> Rechazadas
              </span>
              <span className="block text-lg font-black font-mono text-rose-800 mt-0.5">
                {rechazadasEquipo.toFixed(1)}h
              </span>
              <span className="text-[9px] text-rose-700 font-mono">rechazadas este mes</span>
            </div>
          );
        })()}
        {/* Agentes con aviso de calidad (feedback del cliente). */}
        {(() => {
          const conAviso = members.filter(
            (m) => m.racha?.calidad?.aviso_cliente
          );
          if (conAviso.length === 0) return null;
          return (
            <div
              className="rounded-2xl bg-slate-50 border border-slate-200 p-3 text-center shadow-xs"
              title="Agentes con feedback de cliente pendiente (empowerlink_calidad)"
            >
              <span className="flex items-center justify-center gap-1 text-[8.5px] font-black uppercase tracking-wider text-slate-700">
                <FlaskConical className="w-3 h-3" /> Calidad
              </span>
              <span className="block text-lg font-black font-mono text-slate-800 mt-0.5">
                {conAviso.length}
              </span>
              <span className="text-[9px] text-slate-700 font-mono">con aviso cliente</span>
            </div>
          );
        })()}
      </div>

      {/* QC de la semana: lo que ya se produjo y falta por aprobar. Es el dato
          que explica por qué el equipo está lejos de 25h sin que eso signifique
          que no trabajaron. */}
      {conQc.length > 0 && (
        <div className="relative mt-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-amber-700">
              <FlaskConical className="w-3.5 h-3.5" />
              Sin aprobar esta semana
            </span>
            <span className="text-sm font-black font-mono text-amber-800">
              {qcSemanaEquipo.toFixed(1)}h
            </span>
          </div>
          <p className="mt-1 text-[9.5px] font-medium text-amber-800/80 leading-snug">
            {conQc.length} agente{conQc.length === 1 ? "" : "s"} con horas producidas
            aún sin aprobar (en revisión de QC o rechazadas)
            {medianaEquipoDia !== null && medianaEquipoDia > 0
              ? ` · referencia del equipo hoy: ${medianaEquipoDia.toFixed(1)}h/día`
              : ""}
            .
          </p>
          {conProyectado.length > 0 && (
            <p className="mt-1.5 text-[9.5px] font-bold text-emerald-700 leading-snug">
              {conProyectado.length} cerrarían la semana en verde al aprobarse ese residual:{" "}
              <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
                {conProyectado.slice(0, 6).map((m) => (
                  <span key={m.nombre} className="inline-flex items-center gap-1 whitespace-nowrap">
                    {nombreCorto(m.nombre)}
                    <TierBadge tier={m.tier} rango={m.tierRango} headmountPropio={m.headmount_propio} />
                  </span>
                ))}
                {conProyectado.length > 6 ? ` +${conProyectado.length - 6}` : ""}
              </span>
            </p>
          )}
        </div>
      )}

      {/* A punto de cerrar la racha */}
      {aPunto.length > 0 && (
        <div className="relative mt-3.5">
          <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
            A punto de cerrar la racha ({META_SEMANAL_HORAS}h)
          </span>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {aPunto.slice(0, 8).map((m) => (
              <span
                key={m.nombre}
                className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-full px-2 py-1"
              >
                {nombreCorto(m.nombre)}
                <TierBadge tier={m.tier} rango={m.tierRango} headmountPropio={m.headmount_propio} />
                <span className="font-mono text-amber-600">
                  −{(m.racha?.faltanSemana ?? 0).toFixed(1)}h
                </span>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="relative mt-3.5 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono font-bold text-slate-500">
        <span>
          {verdesMes} agente{verdesMes === 1 ? "" : "s"} con las {VERDES_META_MES} semanas verdes del
          mes
        </span>
        {evaluando.length > 0 && (
          <span className="text-slate-400">{evaluando.length} en evaluación (sin historial)</span>
        )}
      </div>

      {/* Rachas del equipo, semana por semana. Resume el historial que ahora
          calcula la foto semanal oficial (podio_semanal), para que el equipo
          vea de un vistazo cómo viene la racha sin entrar a cada ficha. */}
      {(() => {
        // Se cuentan las semanas CERRADAS en común entre todos los agentes con
        // historial, de la más reciente a la más antigua.
        const porSemana = new Map<string, { verdes: number; evaluados: number }>();
        for (const m of members) {
          const hist = m.racha?.historial;
          if (!hist) continue;
          for (let i = 1; i < hist.length; i++) {
            const s = hist[i];
            if (!s.evaluable) continue;
            const clave = s.fin;
            const actual = porSemana.get(clave) ?? { verdes: 0, evaluados: 0 };
            actual.evaluados += 1;
            if (s.cumple) actual.verdes += 1;
            porSemana.set(clave, actual);
          }
        }
        const semanas = [...porSemana.entries()]
          .sort((a, b) => b[0].localeCompare(a[0]))
          .slice(0, 6);
        if (semanas.length === 0) return null;
        return (
          <div className="relative mt-2.5">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
              Rachas del equipo
            </span>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {semanas.map(([fin, { verdes, evaluados }]) => (
                <span
                  key={fin}
                  title={`Semana cerrada el ${fechaCorta(fin)}: ${verdes} de ${evaluados} agentes con 25h`}
                  className={`inline-flex items-center gap-1.5 text-[10px] font-bold rounded-full border px-2 py-1 ${
                    verdes > 0
                      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                      : "bg-slate-50 border-slate-200 text-slate-500"
                  }`}
                >
                  <span className="font-mono text-[9px] text-slate-500">
                    {fechaCorta(fin)}
                  </span>
                  <span
                    className={`font-mono font-black ${
                      verdes > 0 ? "text-emerald-700" : "text-slate-400"
                    }`}
                  >
                    {verdes}
                  </span>
                  <span className="font-mono text-[9px] text-slate-400">
                    de {evaluados}
                  </span>
                </span>
              ))}
            </div>
          </div>
        );
      })()}
    </motion.div>
  );
}

