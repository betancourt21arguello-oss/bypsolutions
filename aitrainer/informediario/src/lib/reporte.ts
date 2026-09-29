/**
 * Generador del informe listo para mandar por WhatsApp.
 *
 * Decision de formato: el texto usa la sintaxis de WhatsApp (*negrita*,
 * _cursiva_, • vinetas) y NO markdown de verdad, porque WhatsApp no lo
 * interpreta. Tambien va SIN tablas ni bloques alineados con espacios: en un
 * telefono las columnas se rompen, y este informe se lee en el telefono.
 *
 * La lista de incidencias se corta en 15: pegar 55 nombres en el grupo no se
 * lee, y el detalle completo vive en el portal. El corte SIEMPRE dice cuantos
 * quedaron fuera para que el numero no parezca mas chico de lo que es.
 */

import {
  META_DIARIA_HORAS,
  META_SEMANAL_HORAS,
  fechaBonita,
  fechaCorta,
  horaCaracas,
} from "./fechas";
import type { FilaAgente, FilaSupervisor, Kpis } from "../types";

/** Cuantas incidencias se listan antes de resumir el resto. */
export const MAX_INCIDENCIAS_WHATSAPP = 15;
/** Cuantos sobresalientes se listan en el top del dia. */
export const MAX_TOP = 5;

const n1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1);
const pct = (parte: number, total: number) =>
  total > 0 ? Math.round((parte / total) * 100) : 0;

/**
 * Barra de bloques para el porcentaje: se lee de un vistazo en el telefono y
 * aguanta el monoespaciado de WhatsApp.
 */
function barra(valor: number, total: number, ancho = 10): string {
  const llenos = total > 0 ? Math.round((valor / total) * ancho) : 0;
  return `${"█".repeat(llenos)}${"░".repeat(Math.max(0, ancho - llenos))}`;
}

export interface DatosReporte {
  kpis: Kpis;
  filas: FilaAgente[];
  supervisores: FilaSupervisor[];
  /** Momento de generacion, para el pie. */
  generadoEn?: Date;
}

export function reporteWhatsApp(datos: DatosReporte): string {
  const { kpis, filas, supervisores } = datos;
  const generado = datos.generadoEn ?? new Date();

  const rojos = filas.filter((f) => f.semaforo === "rojo");
  const top = [...filas]
    .filter((f) => f.horasHoy > 0)
    .sort((a, b) => b.horasHoy - a.horasHoy)
    .slice(0, MAX_TOP);

  const sinJustificar = rojos.filter((f) => !(f.justificacion ?? "").trim());
  const justificados = rojos.filter((f) => (f.justificacion ?? "").trim());
  const incidentesListados = sinJustificar.slice(0, MAX_INCIDENCIAS_WHATSAPP);
  const restantes = sinJustificar.length - incidentesListados.length;

  const L: string[] = [];

  L.push("📊 *INFORME DIARIO DE RENDIMIENTO*");
  L.push(`🗓️ ${fechaBonita(kpis.fecha)}`);
  L.push("");

  // --- 1. Cobertura --------------------------------------------------------
  L.push("👥 *COBERTURA*");
  L.push(`En el informe: *${kpis.total}* agentes`);
  L.push(
    `${barra(kpis.verdes, kpis.total)} 🟢 Con login: *${kpis.verdes}* (${pct(kpis.verdes, kpis.total)}%)`
  );
  L.push(
    `${barra(kpis.rojos, kpis.total)} 🔴 Sin login: *${kpis.rojos}* (${pct(kpis.rojos, kpis.total)}%)`
  );
  if (kpis.rosterTotal !== kpis.total) {
    L.push(
      `_Entran los agentes con head_mount "entregado" y estado distinto de inactivo / debe entregar headmount. De ${kpis.rosterTotal} en la base quedan ${kpis.rosterTotal - kpis.total} fuera._`
    );
  }
  L.push("");

  // --- 2. Horas: lo que dicen vs lo que hacen ------------------------------
  L.push("⏱️ *HORAS: PROYECTADO vs HECHO*");
  if (kpis.conCheckin === 0) {
    // Sin check-in pegado todavia, el 0% de cumplimiento no es un dato: es la
    // ausencia del dato. Decirlo asi evita que a las 9 de la manana el grupo
    // lea "el equipo cumplio 0%" cuando en realidad nadie ha pegado nada.
    L.push("_Todavía no se han pegado los check-ins de hoy._");
    L.push(`Lo que el portal sí ve hasta ahora: *${n1(kpis.horasHechas)} h* de producción.`);
  } else {
    L.push(`Proyectado (${kpis.conCheckin} check-in): *${n1(kpis.horasProyectadas)} h*`);
    L.push(`Hecho por esos mismos: *${n1(kpis.horasHechasReportaron)} h*`);
    L.push(`Hecho por todo el equipo: *${n1(kpis.horasHechas)} h*`);
    L.push(
      `Cumplimiento de lo proyectado: *${kpis.pctCumplimiento}%* ${
        kpis.pctCumplimiento >= 100 ? "✅" : kpis.pctCumplimiento >= 80 ? "⚠️" : "🚨"
      }`
    );
  }
  L.push(
    `Falta para la meta de ${META_DIARIA_HORAS}h por agente: *${n1(kpis.brechaDiaria)} h* (la meta del equipo hoy era ${kpis.metaDiariaTotal} h)`
  );
  L.push("");

  // --- 3. Metas ------------------------------------------------------------
  L.push(`🎯 *METAS (${META_DIARIA_HORAS}h/día · ${META_SEMANAL_HORAS}h/semana)*`);
  L.push(`✅ Llegaron a ${META_DIARIA_HORAS}h hoy: *${kpis.cumplenMetaDiaria}*`);
  L.push(`🏁 Ya cerraron la semana en ${META_SEMANAL_HORAS}h: *${kpis.cumplenMetaSemanal}*`);
  L.push(
    `🚨 *En riesgo* de no llegar a ${META_SEMANAL_HORAS}h ni con ${META_DIARIA_HORAS}h diarias: *${kpis.enRiesgoSemanal}*`
  );
  L.push(`📉 Al equipo le faltan *${n1(kpis.deficitSemanal)} h* para que todos cierren en ${META_SEMANAL_HORAS}h`);
  L.push("");

  // --- 4. Incidencias ------------------------------------------------------
  L.push("🚨 *INCIDENCIAS — SIN LOGIN HOY*");
  if (rojos.length === 0) {
    L.push("_Ninguna. Todo el equipo registrado. 🎉_");
  } else {
    L.push(
      `*${rojos.length}* agentes no registraron entrada · ${sinJustificar.length} sin justificar · ${justificados.length} justificados`
    );
    if (incidentesListados.length) {
      L.push("");
      for (const f of incidentesListados) {
        L.push(`• ${f.nombre} _(${f.supervisor})_ — sin justificar`);
      }
      if (restantes > 0) L.push(`_…y ${restantes} más sin justificar._`);
    }
    if (justificados.length) {
      L.push("");
      L.push("✅ *Justificados*");
      for (const f of justificados.slice(0, MAX_INCIDENCIAS_WHATSAPP)) {
        L.push(`• ${f.nombre} — "${(f.justificacion ?? "").trim()}"`);
      }
      const restoJ = justificados.length - MAX_INCIDENCIAS_WHATSAPP;
      if (restoJ > 0) L.push(`_…y ${restoJ} más._`);
    }
  }
  L.push("");

  // --- 5. Por supervisor ---------------------------------------------------
  L.push("📌 *POR SUPERVISOR*");
  for (const s of supervisores) {
    L.push(
      `• *${s.supervisor}*: ${s.total} agentes · 🟢 ${s.verdes} · 🔴 ${s.rojos} (${s.pctCheckin}% con login) · ${n1(s.horasHechas)} h`
    );
  }
  L.push("");

  // --- 6. Top --------------------------------------------------------------
  if (top.length) {
    L.push(`🏆 *TOP DEL DÍA* (${fechaCorta(kpis.fecha)})`);
    top.forEach((f, i) => {
      const medalla = ["🥇", "🥈", "🥉", "4️⃣", "5️⃣"][i] ?? "•";
      L.push(`${medalla} ${f.nombre} — *${n1(f.horasHoy)} h*`);
    });
    L.push("");
  }

  L.push(
    // horaCaracas() ya termina en punto ("1:57 p. m."); sin el recorte sale
    // "1:57 p. m.." en el mensaje del grupo.
    `🔎 _Fuente: equipo_empowerlink + podio_hoy + informe_diario. Generado ${horaCaracas(
      generado.toISOString()
    ).replace(/\.$/, "")}._`
  );

  return L.join("\n");
}

/**
 * Version corta para pegar en un mensaje de seguimiento: solo los numeros que
 * alguien mira en el telefono. Cubre el caso "mandame el resumen".
 */
export function resumenWhatsApp(datos: DatosReporte): string {
  const { kpis } = datos;
  return [
    `*Informe ${fechaCorta(kpis.fecha)}*`,
    `🟢 ${kpis.verdes}/${kpis.total} con login (${pct(kpis.verdes, kpis.total)}%)`,
    `⏱️ ${n1(kpis.horasHechas)} h hechas de ${n1(kpis.horasProyectadas)} h proyectadas`,
    `🚨 ${kpis.rojos} sin login · ${kpis.rojosSinJustificar} sin justificar`,
    `🎯 ${kpis.enRiesgoSemanal} en riesgo de no llegar a ${META_SEMANAL_HORAS}h`,
  ].join("\n");
}

