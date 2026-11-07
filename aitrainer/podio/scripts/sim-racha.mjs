// Faithful port of aitrainer/podio/src/utils/racha.ts computeRacha() logic,
// run against REAL series transcribed from public.equipo_snapshot.

const OFFSET_CARACAS_MIN = -240;
const HORA_APERTURA = 20;
const MINUTO_APERTURA = 1;
const META_SEMANAL_HORAS = 25;
const META_DIARIA_HORAS = 5;
const HORA_SNAPSHOT_DISPONIBLE = 3;
const SEMANAS_EVALUADAS = 6;

const NOMBRE_DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const pad2 = (n) => String(n).padStart(2, "0");

const claveCaracas = (fecha) => {
  const v = new Date(fecha.getTime() + OFFSET_CARACAS_MIN * 60000);
  return `${v.getUTCFullYear()}-${pad2(v.getUTCMonth() + 1)}-${pad2(v.getUTCDate())}`;
};
const partesCaracas = (fecha) => {
  const v = new Date(fecha.getTime() + OFFSET_CARACAS_MIN * 60000);
  return { key: claveCaracas(fecha), dow: v.getUTCDay(), hh: v.getUTCHours(), mm: v.getUTCMinutes() };
};
const sumarDias = (key, dias) => {
  const [y, m, d] = key.split("-").map(Number);
  const v = new Date(Date.UTC(y, m - 1, d + dias));
  return `${v.getUTCFullYear()}-${pad2(v.getUTCMonth() + 1)}-${pad2(v.getUTCDate())}`;
};
const diasEntre = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
const dowDe = (key) => new Date(`${key}T00:00:00Z`).getUTCDay();
const fechaCorta = (key) => { const [, m, d] = key.split("-"); return `${NOMBRE_DIAS[dowDe(key)]} ${d}/${m}`; };
const mesDe = (key) => key.slice(0, 7);

const ventanaSemana = (ahora) => {
  const p = partesCaracas(ahora);
  const yaAbrioHoy = p.dow === 0 && (p.hh > HORA_APERTURA || (p.hh === HORA_APERTURA && p.mm >= MINUTO_APERTURA));
  const diasAtras = p.dow === 0 ? (yaAbrioHoy ? 0 : 7) : p.dow;
  const inicio = sumarDias(p.key, -diasAtras);
  return { inicio, fin: sumarDias(inicio, 7) };
};

const parseHoras = (v) => { const n = parseFloat(v || "0"); return Number.isFinite(n) ? n : 0; };

function horasPorDeltas(puntos, desde, hasta) {
  let anterior = null, ultimoIndice = -1;
  for (let i = 0; i < puntos.length; i++) {
    if (puntos[i].fecha <= desde) { anterior = puntos[i]; ultimoIndice = i; } else break;
  }
  if (!anterior) return null;
  let total = 0, deltas = 0;
  for (let i = ultimoIndice + 1; i < puntos.length && puntos[i].fecha <= hasta; i++) {
    const delta = puntos[i].acc - anterior.acc;
    if (delta > 0) total += delta;
    anterior = puntos[i]; deltas++;
  }
  return deltas > 0 ? total : null;
}

function computeRacha(accVivo, puntosRaw, ahora) {
  const semana = ventanaSemana(ahora);
  const hoy = claveCaracas(ahora);
  const horaLocal = partesCaracas(ahora).hh;
  const puntos = puntosRaw.slice().sort((a, b) => a.fecha.localeCompare(b.fecha));
  const ultima = puntos.length ? puntos[puntos.length - 1] : null;
  accVivo = Math.max(accVivo, ultima ? ultima.acc : 0);

  const puedeUsarVivo = (d) => d > hoy || (d === hoy && horaLocal < HORA_SNAPSHOT_DISPONIBLE);

  const borde = (diaRef) => {
    let muestra = null;
    for (const p of puntos) { if (p.fecha <= diaRef) muestra = p; else break; }
    if (muestra && muestra.fecha === diaRef) return { acc: muestra.acc, fecha: muestra.fecha, vivo: false };
    if (puedeUsarVivo(diaRef)) return { acc: accVivo, fecha: null, vivo: true };
    if (muestra && diasEntre(muestra.fecha, diaRef) <= 1) return { acc: muestra.acc, fecha: muestra.fecha, vivo: false };
    return null;
  };

  const medir = (inicio, fin) => {
    const abre = borde(sumarDias(inicio, 1));
    const cierra = borde(sumarDias(fin, 1));
    if (!abre || !cierra) return { horas: 0, evaluable: false, porDeltas: false };
    const diferencia = cierra.acc - abre.acc;
    if (diferencia >= 0) return { horas: diferencia, evaluable: true, porDeltas: false };
    const alt = horasPorDeltas(puntos, sumarDias(inicio, 1), sumarDias(fin, 1));
    if (alt === null) return { horas: 0, evaluable: false, porDeltas: false };
    return { horas: alt, evaluable: true, porDeltas: true };
  };

  const actual = medir(semana.inicio, semana.fin);

  const semanasCerradas = [];
  for (let i = 1; i <= SEMANAS_EVALUADAS; i++) {
    const inicio = sumarDias(semana.inicio, -7 * i);
    const fin = sumarDias(inicio, 7);
    const m = medir(inicio, fin);
    semanasCerradas.push({ inicio, fin, horas: m.horas, evaluable: m.evaluable, cumple: m.evaluable && m.horas >= META_SEMANAL_HORAS, porDeltas: m.porDeltas, esDelMes: mesDe(fin) === mesDe(hoy) });
  }
  let semanasEnRacha = 0;
  for (const s of semanasCerradas) { if (!s.evaluable || !s.cumple) break; semanasEnRacha++; }
  const historialSuficiente = semanasCerradas.some((s) => s.evaluable);

  const dias = [];
  for (let i = 1; i <= 7; i++) {
    const dia = sumarDias(semana.inicio, i);
    if (dia > hoy) { dias.push({ fecha: dia, horas: 0, esHoy: false, esFuturo: true, razon: "" }); continue; }
    const desde = borde(dia);
    const hasta = borde(sumarDias(dia, 1));
    const horasDia = desde && hasta ? Math.max(0, hasta.acc - desde.acc) : 0;
    let razon = "";
    if (!desde) razon = "SIN BORDE INICIAL -> 0 forzado";
    else if (!hasta) razon = "SIN BORDE FINAL -> 0 forzado";
    else if (hasta.acc < desde.acc) razon = `DELTA NEGATIVO ${desde.acc}->${hasta.acc} CLAMP A 0 (sin fallback)`;
    dias.push({ fecha: dia, horas: horasDia, esHoy: dia === hoy, esFuturo: false, desde: desde?.acc ?? null, hasta: hasta?.acc ?? null, razon });
  }
  return { semana, hoy, actual, semanasCerradas, semanasEnRacha, historialSuficiente, dias };
}

// --- REAL DATA (dd -> horas_aprobadas) transcribed from the equipo_snapshot dump ---
const SERIES = {
  "Moira Nazari Realza Pinto":        { d:{10:38.5,11:38.7,12:38.7,13:39.1,14:39.8,15:41.3,16:41.9,17:44,18:46.7,19:46.7,20:46.7,21:46.7,22:46.8,23:47.5,24:47.5,25:47.5,26:47.5}, qc:{25:1.5,26:1.5} },
  "Wendy Samantha Lovera Hernandez":   { d:{10:24.5,11:24.7,12:25.9,13:27,14:29.4,15:32.2,16:34.9,17:37.3,18:40.1,19:40.1,20:45.3,21:46.4,22:40.5,23:44.6,24:44.6,25:44.6,26:44.6}, qc:{25:6.8,26:6.8} },
  "Maite Lorena Chacon Macias":       { d:{10:0,11:1.9,12:4.3,13:6.5,14:6.5,15:11.1,16:13.3,17:19.7,18:25.3,19:25.3,20:29.9,21:29.9,22:32.8,23:34.8,24:34.8,25:34.8,26:34.8}, qc:{25:4.5,26:4.5} },
  "Jonathan Jose Ruiz Perez":          { d:{10:7.2,11:7.5,12:8.7,13:10.8,14:11.5,15:12,16:13.1,17:14.5,18:15.8,19:15.8,20:19.2,21:20.4,22:20.7,23:21.5,24:21.5,25:21.5,26:21.5}, qc:{25:2.1,26:2.1} },
  "Liliana Vanessa Castro Pereira":   { d:{10:1.5,11:1.5,12:1.5,13:1.5,14:1.6,15:1.6,16:2.7,17:2.8,18:4.1,19:4.1,20:5.5,21:5.5,22:8.2,23:9.2,24:9.2,25:9.2,26:9.2}, qc:{25:0.5,26:0.5} },
  "Michelle Carolina Hurtado Flores": { d:{10:6.1,11:6.1,12:6.1,13:6.1,14:6.1,15:6.5,16:7.7,17:9.6,18:10,19:10,20:11.3,21:11.3,22:11.3,23:12,24:12,25:12,26:12}, qc:{} },
  "Yadilmar Penaloza Moncada":        { d:{10:5.5,11:9.3,12:13.1,13:15.5,14:15.5,15:15.5,16:15.5,17:15.5,18:15.5,19:15.5,20:15.5,21:15.5,22:16.6,23:19.1,24:19.1,25:19.1,26:19.1}, qc:{25:2.8,26:2.8} },
};

const toPuntos = (d) => Object.entries(d).map(([dd, acc]) => ({ fecha: `2026-09-${pad2(+dd)}`, acc }));

function report(titulo, ahora) {
  const p = partesCaracas(ahora);
  console.log("\n" + "=".repeat(104));
  console.log(`${titulo}\n  ahora = ${claveCaracas(ahora)} ${p.hh}:${pad2(p.mm)} Caracas (${NOMBRE_DIAS[p.dow]})  |  ventana racha: ${ventanaSemana(ahora).inicio} -> ${ventanaSemana(ahora).fin}`);
  console.log("=".repeat(104));
  let ceros = 0, diasTot = 0, enRacha = 0, maxSem = 0;
  for (const [nombre, s] of Object.entries(SERIES)) {
    const puntos = toPuntos(s.d);
    const r = computeRacha(puntos[puntos.length - 1].acc, puntos, ahora);
    const semMax = Math.max(...r.semanasCerradas.filter(w => w.evaluable).map(w => w.horas), 0);
    maxSem = Math.max(maxSem, semMax);
    if (r.semanasEnRacha >= 1) enRacha++;
    const c = r.dias.filter(d => !d.esFuturo && d.horas === 0);
    ceros += c.length; diasTot += r.dias.filter(d => !d.esFuturo).length;
    console.log(`\n### ${nombre}`);
    console.log(`  Semana en curso: ${r.actual.horas.toFixed(1)}h/25h (evaluable=${r.actual.evaluable}) | enRacha=${r.semanasEnRacha >= 1} | mejor semana cerrada = ${semMax.toFixed(1)}h`);
    console.log("  Semanas cerradas: " + r.semanasCerradas.map(w => `${w.inicio.slice(8)}:${w.evaluable ? w.horas.toFixed(1) : "n/e"}`).join("  "));
    for (const d of r.dias) {
      if (d.esFuturo) continue;
      const qc = s.qc[+d.fecha.slice(8)];
      console.log(`    ${fechaCorta(d.fecha).padEnd(9)} ${String(d.horas.toFixed(1)).padStart(5)}h  ${d.razon ? "<< " + d.razon : ""}${qc !== undefined ? `  [QC ${qc}h pendiente]` : ""}`);
    }
  }
  console.log(`\n>> RESUMEN: ${enRacha}/${Object.keys(SERIES).length} en racha | mejor semana cerrada = ${maxSem.toFixed(1)}h (meta 25h) | dias en 0h: ${ceros}/${diasTot}`);
}

report("CASO A: sabado 26/09, snapshot del dia YA existente", new Date("2026-09-26T15:00:00-04:00"));
report("CASO B: viernes 25/09, snapshot del dia AUSENTE (export aun no corre)", new Date("2026-09-25T15:00:00-04:00"));
report("CASO C: domingo 27/09 9:00am (la racha acaba de cerrar)", new Date("2026-09-27T09:00:00-04:00"));

// CASO D -- el snapshot de HOY se toma a la 1:13am, por lo que horas(hoy) =
// acc[hoy]-acc[ayer] solo contiene lo trabajado 00:00-01:13. El resto del dia
// del agente no se ve hasta manana.
console.log("\n" + "#".repeat(104));
console.log("# CASO D: el snapshot de HAY existe pero se tomo a la 1:13am");
console.log("#         -> las horas de HOY se muestran truncadas / en 0");
console.log("#".repeat(104));

const AHORA_D = new Date("2026-09-26T15:00:00-04:00");
const GAP = { "Wendy Samantha Lovera Hernandez": 6.0, "Maite Lorena Chacon Macias": 5.5, "Jonathan Jose Ruiz Perez": 4.0 };
for (const [nombre, workedToday] of Object.entries(GAP)) {
  const s = SERIES[nombre];
  const puntos = toPuntos(s.d);
  const accTabla = puntos[puntos.length - 1].acc;   // acumulado a la 1:13am (lo unico en la tabla)
  const accVivoReal = accTabla + workedToday;       // lo que el agente ya subio en el dia
  const r = computeRacha(accVivoReal, puntos, AHORA_D);
  const diaHoy = r.dias.find((d) => d.esHoy);
  const pct = workedToday > 0 ? (1 - diaHoy.horas / workedToday) * 100 : 0;
  console.log(`\n### ${nombre}`);
  console.log(`  Snapshot de HOY en la tabla (acum. 1:13am) = ${accTabla}h`);
  console.log(`  Valor EN VIVO real (ya subio ${workedToday}h hoy) = ${accVivoReal}h`);
  console.log(`  Lo que el podio MUESTRA para HOY = ${diaHoy.horas.toFixed(1)}h  <-- ${pct.toFixed(0)}% oculto`);
  console.log(`  Razon: "${diaHoy.razon || "(acumulado sin movimiento)"}"`);
}

