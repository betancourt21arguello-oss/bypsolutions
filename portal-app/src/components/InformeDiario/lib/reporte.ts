/**
 * Generador del informe listo para mandar por WhatsApp.
 *
 * Esta copia se trae de aitrainer/informediario para que el bundle del portal
 * quede autocontenido.
 */

import {
  META_DIARIA_HORAS,
  META_SEMANAL_HORAS,
  fechaBonita,
  fechaCorta,
  horaCaracas,
  ventanaDiaInforme,
} from "./fechas";
import { nombreVisible } from "./nombre";
import { lineaMinute } from "./minute";
import type { FilaAgente, FilaSupervisor, Kpis } from "../types";

export const MAX_INCIDENCIAS_WHATSAPP = 15;
export const MAX_TOP = 5;

const n1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1);
const pct = (parte: number, total: number) =>
  total > 0 ? Math.round((parte / total) * 100) : 0;

function barra(valor: number, total: number, ancho = 10): string {
  const llenos = total > 0 ? Math.round((valor / total) * ancho) : 0;
  return `${"█".repeat(llenos)}${"░".repeat(Math.max(0, ancho - llenos))}`;
}

export interface DatosReporte {
  kpis: Kpis;
  filas: FilaAgente[];
  supervisores: FilaSupervisor[];
  generadoEn?: Date;
}

export function reporteWhatsApp(datos: DatosReporte): string {
  const { kpis, filas, supervisores } = datos;
  const generado = datos.generadoEn ?? new Date();
  const ventana = ventanaDiaInforme(kpis.fecha);
  const ventanaTexto = ventana.texto;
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
  L.push(`🕗 _Ventana: ${ventanaTexto}_`);
  L.push("");
  L.push("👥 *COBERTURA*");
  L.push(`En el informe: *${kpis.total}* agentes`);
  L.push(
    `${barra(kpis.verdes, kpis.total)} 🟢 Con login: *${kpis.verdes}* (${pct(kpis.verdes, kpis.total)}%)`
  );
  L.push(
    `${barra(kpis.rojos, kpis.total)} 🔴 Sin login: *${kpis.rojos}* (${pct(kpis.rojos, kpis.total)}%)`
  );
  if (kpis.rojosSinConfirmar > 0) {
    L.push(
      `_\u{1F7E2} De esos, ${kpis.rojosSinConfirmar} están sin dato de producción: el portal todavía no subió las horas de este día, así que no se puede confirmar que no entraron._`
    );
  }
  if (kpis.rosterTotal !== kpis.total) {
    L.push(
      `_Entran los agentes con head_mount "entregado" y estado distinto de inactivo / debe entregar headmount. De ${kpis.rosterTotal} en la base quedan ${kpis.rosterTotal - kpis.total} fuera._`
    );
  }
  L.push("");
  L.push("⏱️ *HORAS: PROYECTADO vs HECHO*");
  if (kpis.rojosSinConfirmar > 0) {
    L.push("_Todavía no hay horas registradas de este día._");
    L.push(
      "_Lo único que se muestra es lo Check-in declarado en el grupo. No se están usando horas de otro día._"
    );
  } else if (kpis.conCheckin === 0) {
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
  if (kpis.rojosSinConfirmar === 0) {
    L.push(
      `Falta para la meta de ${META_DIARIA_HORAS}h por agente: *${n1(kpis.brechaDiaria)} h* (la meta del equipo hoy era ${kpis.metaDiariaTotal} h)`
    );
  }
  L.push("");
  L.push(`🎯 *METAS (${META_DIARIA_HORAS}h/día · ${META_SEMANAL_HORAS}h/semana)*`);
  if (kpis.rojosSinConfirmar === 0) {
    L.push(`✅ Llegaron a ${META_DIARIA_HORAS}h hoy: *${kpis.cumplenMetaDiaria}*`);
  } else {
    L.push(`⏳ _La meta diaria de ${META_DIARIA_HORAS}h se evalúa cuando lleguen las horas del día._`);
  }
  L.push(`🏁 Ya cerraron la semana en ${META_SEMANAL_HORAS}h: *${kpis.cumplenMetaSemanal}*`);
  L.push(
    `🚨 *En riesgo* de no llegar a ${META_SEMANAL_HORAS}h ni con ${META_DIARIA_HORAS}h diarias: *${kpis.enRiesgoSemanal}*`
  );
  L.push(`📉 Al equipo le faltan *${n1(kpis.deficitSemanal)} h* para que todos cierren en ${META_SEMANAL_HORAS}h`);
  L.push("");
  L.push(
    kpis.rojosSinConfirmar > 0
      ? "🚨 *QUEDARON SIN REGISTRO (sin dato de producción)*"
      : "🚨 *INCIDENCIAS — SIN LOGIN HOY*"
  );
  if (rojos.length === 0) {
    L.push("_Ninguna. Todo el equipo registrado. 🎉_");
  } else {
    L.push(
      `*${rojos.length}* agentes no registraron entrada · ${sinJustificar.length} sin justificar · ${justificados.length} justificados`
    );
    if (kpis.rojosSinConfirmar > 0) {
      L.push(
        `_⚠️ Sin las horas del día no se puede afirmar que no trabajaron: se lista a quien no mandó check-in, no a quien faltó._`
      );
    }
    if (incidentesListados.length) {
      L.push("");
      for (const f of incidentesListados) {
        L.push(`• ${nombreVisible(f.nombre)} _(${f.supervisor})_ — sin justificar`);
      }
      if (restantes > 0) L.push(`_…y ${restantes} más sin justificar._`);
    }
    if (justificados.length) {
      L.push("");
      L.push("✅ *Justificados*");
      for (const f of justificados.slice(0, MAX_INCIDENCIAS_WHATSAPP)) {
        L.push(`• ${nombreVisible(f.nombre)} — "${(f.justificacion ?? "").trim()}"`);
      }
      const restoJ = justificados.length - MAX_INCIDENCIAS_WHATSAPP;
      if (restoJ > 0) L.push(`_…y ${restoJ} más._`);
    }
  }
  L.push("");
  L.push("📌 *POR SUPERVISOR*");
  for (const s of supervisores) {
    const horas = kpis.rojosSinConfirmar > 0 ? "" : ` · ${n1(s.horasHechas)} h`;
    L.push(
      `• *${s.supervisor}*: ${s.total} agentes · 🟢 ${s.verdes} · 🔴 ${s.rojos} (${s.pctCheckin}% con login)${horas}`
    );
  }
  L.push("");
  if (kpis.minuteLoginOk && kpis.conLoginAuto > 0) {
    L.push(
      `🔐 *${kpis.conLoginAuto}* entraron solo por el chequeo automático de Minute ` +
        "(sin check-in ni horas en el podio todavía)."
    );
    L.push("");
  }
  if (kpis.minuteOk) {
    L.push("\u{1F3AC} *MINUTE \u2014 PRODUCCI\u00D3N DE VIDEO*");
    L.push(
      `${barra(kpis.minuteConActividad, kpis.minuteCuentas)} ${kpis.minuteConActividad} de ${kpis.minuteCuentas} cuentas con actividad \u00B7 *${n1(
        kpis.minuteMinutos / 60
      )} h* de video`
    );
    if (kpis.minuteFlagged > 0) {
      L.push(`\u26A0\uFE0F *${kpis.minuteFlagged}* videos marcados hoy.`);
    }
    const conMinute = filas
      .filter((f) => (f.minuteVideos ?? 0) > 0)
      .sort((a, b) => (b.minuteMinutos ?? 0) - (a.minuteMinutos ?? 0));
    if (conMinute.length) {
      L.push("");
      for (const f of conMinute.slice(0, MAX_TOP)) {
        L.push(
          `\u2022 ${nombreVisible(f.nombre)} \u2014 *${lineaMinute({
            minutos: f.minuteMinutos ?? 0,
            videos: f.minuteVideos ?? 0,
            flagged: f.minuteFlagged ?? 0,
            bonus: 0,
          })}*`
        );
      }
      const restoMinute = conMinute.length - MAX_TOP;
      if (restoMinute > 0) L.push(`_\u2026y ${restoMinute} más._`);
    }
    L.push("");
    L.push(
      "_\u{1F4C5} El corte es por d\u00EDa de CALENDARIO, no por la ventana del informe: son las horas de Minute del mismo d\u00EDa del t\u00EDtulo, sin la cola de la noche anterior._"
    );
    L.push(
      "_\u23F1\uFE0F El scrape corre de 06:00 a 21:00: los minutos son un m\u00EDnimo del d\u00EDA, no el total. Solo entran las posiciones con cuenta de Minute; el resto no aparece ni como cero._"
    );
    L.push("");
  }
  if (top.length) {
    L.push(`🏆 *TOP DEL DÍA* (${fechaCorta(kpis.fecha)})`);
    top.forEach((f, i) => {
      const medalla = ["🥇", "🥈", "🥉", "4️⃣", "5️⃣"][i] ?? "•";
      L.push(`${medalla} ${nombreVisible(f.nombre)} — *${n1(f.horasHoy)} h*`);
    });
    L.push("");
  }
  L.push(
    `🔎 _Fuente: Tier 1 + daily_podio (horas de ${ventanaTexto}) + informe_diario${
      kpis.minuteOk ? " + minute_scrapper" : ""
    }. Generado ${horaCaracas(generado.toISOString()).replace(/\.$/, "")}._`
  );
  return L.join("\n");
}

export function resumenWhatsApp(datos: DatosReporte): string {
  const { kpis } = datos;
  const ventana = ventanaDiaInforme(kpis.fecha);
  const horas =
    kpis.rojosSinConfirmar > 0
      ? "⏱️ _horas del día aún no subidas por el portal_"
      : `⏱️ ${n1(kpis.horasHechas)} h hechas de ${n1(kpis.horasProyectadas)} h proyectadas`;
  return [
    `*Informe ${fechaCorta(kpis.fecha)}* _(${ventana.texto})_`,
    `🟢 ${kpis.verdes}/${kpis.total} con login (${pct(kpis.verdes, kpis.total)}%)`,
    horas,
    kpis.rojosSinConfirmar > 0
      ? `🚨 ${kpis.rojos} sin registro (${kpis.rojosSinConfirmar} sin dato, no confirmados)`
      : `🚨 ${kpis.rojos} sin login · ${kpis.rojosSinJustificar} sin justificar`,
    `🎯 ${kpis.enRiesgoSemanal} en riesgo de no llegar a ${META_SEMANAL_HORAS}h`,
    ...(kpis.minuteOk
      ? [
          `🎬 Minute: ${n1(kpis.minuteMinutos / 60)} h de video · ${kpis.minuteConActividad} de ${kpis.minuteCuentas} cuentas _(mínimo, corte 06:00-21:00)_`,
        ]
      : []),
  ].join("\n");
}
