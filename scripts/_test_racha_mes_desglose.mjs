/**
 * Desglose del MES VERIFICADO en la frase del podio (fraseRacha).
 *
 * Caso real (Luis Diaz, 30/10/2026). EmpowerLink muestra:
 *   93,3 h producidas · 54,3 h aprobadas · 25,9 h rechazadas
 * y lo que espera a QC es lo que no esta aprobado ni rechazado:
 *   93,3 - 54,3 - 25,9 = 13,1 h.
 *
 * El podio decia "52.6h producidas, 52.6h aprobadas y 38.9h esperando QC":
 *   1. rotulaba como "producidas" la base del PAGO (que son las aprobadas);
 *   2. contaba las rechazadas dentro del QC pendiente (38.9 = 13.0 + 25.9);
 *   3. leia "25,9" con parseFloat y obtenia 25 (la coma decimal se perdia).
 *
 * Uso: node scripts/_test_racha_mes_desglose.mjs   (desde la raiz del repo)
 */
import { buildSync } from "esbuild";

const salida = buildSync({
  stdin: {
    contents: `export { computeRachaDaily, construirRachaDailyMap, fraseRacha }
      from "./aitrainer/podio/src/utils/rachaDaily.ts";`,
    resolveDir: process.cwd(),
    loader: "ts",
  },
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2020",
  write: false,
  logLevel: "silent",
}).outputFiles[0].text;

const { computeRachaDaily, construirRachaDailyMap, fraseRacha } = await import(
  "data:text/javascript;base64," + Buffer.from(salida).toString("base64")
);

let failed = 0;
const check = (ok, msg) => {
  console.log(`${ok ? "[OK]" : "[FALLO]"} ${msg}`);
  if (!ok) failed++;
};
const cerca = (a, b) => Math.abs(a - b) < 1e-9;

const AHORA = new Date("2026-10-30T15:40:00-04:00");

// Fila de get_podio_mes. `horas_qc` es lo que devuelve la RPC hoy:
// produccion - aprobadas por dia, con las rechazadas metidas adentro.
const mes = (over = {}) => ({
  nombre: "Luis Diaz",
  horas_mes: 93.3,
  horas_qc: 38.8,
  horas_aprobadas_mes: 54.3,
  dias_produccion: 24,
  cobertura_desde: "2026-10-01",
  dias_cubiertos: 29,
  mes_cubierto: true,
  verificado: true,
  ...over,
});
const member = { nombre: "Luis Diaz", horas_aprobadas: "73,6", prev_month: null, no_aprobadas: "25,9" };

/** La semana no importa aqui: se fuerza el estado para llegar a la frase del mes. */
const frase = (r) =>
  fraseRacha({ ...r, estadoSemana: "racha", enRacha: true, semanasEnRacha: 2, rachaPendienteAprobacion: false });

// --- 1) Los numeros del caso del usuario ------------------------------------
const r = computeRachaDaily(member, undefined, undefined, mes(), 25.9, null, AHORA);
check(cerca(r.horasMesProducidas, 93.3), `producidas del mes = 93.3 -> ${r.horasMesProducidas}`);
check(cerca(r.horasMesAprobadas, 54.3), `aprobadas del mes = 54.3 -> ${r.horasMesAprobadas}`);
check(cerca(r.horasMesQc, 13.1), `en espera de QC = 93.3 - 54.3 - 25.9 = 13.1 (antes 38.8) -> ${r.horasMesQc}`);
check(cerca(r.horasMes, 54.3), `la base del PAGO sigue siendo la aprobada (54.3) -> ${r.horasMes}`);

const f = frase(r);
console.log(`       "${f}"`);
check(f.includes("Mes actual:"), "la frase abre con 'Mes actual:'");
check(f.includes("93.3h producidas"), "dice 93.3h producidas (antes rotulaba como producidas las aprobadas)");
check(f.includes("54.3h aprobadas"), "dice 54.3h aprobadas");
check(f.includes("13.1h en espera de QC"), "dice 13.1h en espera de QC");
check(f.includes("25.9h rechazadas"), "dice 25.9h rechazadas");
check(!/esperando QC|Mes verificado/.test(f), "ya no queda el texto viejo 'Mes verificado ... esperando QC'");
check(f.startsWith("Racha activa (2 semanas verdes)."), "la parte de la racha no cambia");

// --- 2) Los numeros reales que hoy tiene la base (91.49 / 52.6 / 25.9) -------
const real = computeRachaDaily(
  member,
  undefined,
  undefined,
  mes({ horas_mes: 91.49, horas_qc: 38.89, horas_aprobadas_mes: 52.6 }),
  25.9,
  null,
  AHORA
);
const fReal = frase(real);
check(cerca(real.horasMesQc, 12.99), `con los datos de la base el QC es 12.99 (antes 38.89) -> ${real.horasMesQc}`);
check(
  fReal.includes('91.5h producidas') && fReal.includes('52.6h aprobadas') &&
    fReal.includes('13.0h en espera de QC') && fReal.includes('25.9h rechazadas'),
  `la frase con datos de la base -> "${fReal.slice(fReal.indexOf('Mes actual'))}"`
);

// --- 3) La coma decimal de equipo_empowerlink no se pierde ------------------
// no_aprobadas llega como TEXTO del portal ("25,9"). parseFloat("25,9") es 25.
const mapa = construirRachaDailyMap([member], [], [mes()], [], new Map(), AHORA);
const viaMapa = mapa.get('Luis Diaz');
check(cerca(viaMapa.horasRechazadas, 25.9), `"25,9" se lee como 25.9, no 25 -> ${viaMapa.horasRechazadas}`);
check(cerca(viaMapa.horasMesQc, 13.1), `y el QC sale 13.1 por el camino real (construirRachaDailyMap) -> ${viaMapa.horasMesQc}`);

// --- 4) Bordes ---------------------------------------------------------------
const exceso = computeRachaDaily(
  member, undefined, undefined, mes({ horas_mes: 60, horas_aprobadas_mes: 50 }), 25.9, null, AHORA
);
check(exceso.horasMesQc === 0, `si aprobadas + rechazadas superan lo producido el QC es 0, no negativo -> ${exceso.horasMesQc}`);

const sinVerificar = computeRachaDaily(
  member, undefined, undefined, mes({ verificado: false, horas_aprobadas_mes: null }), 25.9, null, AHORA
);
check(cerca(sinVerificar.horasMesQc, 38.8), `mes sin verificar: se deja el QC de la RPC (38.8) -> ${sinVerificar.horasMesQc}`);
check(!frase(sinVerificar).includes('Mes actual:'), 'mes sin verificar: no se afirma un desglose');

const sinFila = computeRachaDaily(member, undefined, undefined, undefined, 25.9, null, AHORA);
check(sinFila.horasMesProducidas === null && sinFila.horasMesQc === 0, 'sin fila de mes: producidas null y QC 0');

const sinRechazo = computeRachaDaily(
  { ...member, no_aprobadas: '0' }, undefined, undefined, mes({ horas_mes: 50, horas_aprobadas_mes: 40 }), 0, null, AHORA
);
check(cerca(sinRechazo.horasMesQc, 10), `sin rechazadas todo lo no aprobado espera QC (50 - 40 = 10) -> ${sinRechazo.horasMesQc}`);
check(frase(sinRechazo).includes('0.0h rechazadas'), 'con 0 rechazadas se muestra 0.0h (la identidad se ve completa)');

console.log(failed === 0 ? '\nRESULTADO: TODO CORRECTO' : `\nRESULTADO: ${failed} FALLO(S)`);
process.exit(failed === 0 ? 0 : 1);
