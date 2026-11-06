/**
 * Vuelca datos REALES de las RPCs del podio a scripts/podio_daily_dump.json.
 * Es la entrada de _test_racha_daily.mjs (sección "CONTRASTE CON PRODUCCIÓN"):
 * correr la racha sobre el equipo real y ver qué va a mostrar la página.
 *
 * Solo lectura. Uso:
 *   node scripts/_dump_podio_daily.mjs
 */
import fs from "fs";

const repo = "d:/crm byp solutions";
const envRaw = fs.readFileSync(`${repo}/.env`, "utf8").replace(/^\uFEFF/, "");
const readEnv = (key) =>
  envRaw
    .split(/\r?\n/)
    .find((l) => l.startsWith(`${key}=`))
    ?.split("=")
    .slice(1)
    .join("=")
    .trim()
    .replace(/^["']|["']$/g, "");

const TOKEN = readEnv("SUPABASE_ACCESS_TOKEN");
const REF = (readEnv("VITE_SUPABASE_URL").match(/https?:\/\/([a-z0-9]+)\.supabase\.co/i) || [])[1];
const API = `https://api.supabase.com/v1/projects/${REF}/database/query`;

async function q(sql) {
  const res = await fetch(API, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: sql }),
  });
  const txt = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${txt.slice(0, 500)}`);
  return JSON.parse(txt);
}

// get_podio_daily devuelve fechas como 'YYYY-MM-DD'; se castean a text para que
// el volcado sea idéntico a lo que ve el frontend vía PostgREST.
const daily = await q(`SELECT json_agg(t) FROM (
  SELECT nombre, fecha::text AS fecha, horas_del_dia::text AS horas_del_dia,
         qc_efectivo::text AS qc_efectivo,
         qc_ultima_fecha::text AS qc_ultima_fecha,
         COALESCE(ventana_14d_calculada,0)::text AS ventana_14d_calculada,
         COALESCE(dias_produccion_14d,0)::text AS dias_produccion_14d,
         COALESCE(mediana_equipo_dia,0)::text AS mediana_equipo_dia,
         COALESCE(total_equipo_dia,0)::text AS total_equipo_dia,
         rank_dia, es_provisional
  FROM public.get_podio_daily(60)) t`);

const mes = await q(`SELECT json_agg(t) FROM (
  SELECT nombre, horas_mes::text AS horas_mes, horas_qc::text AS horas_qc,
         dias_produccion, cobertura_desde::text AS cobertura_desde,
         dias_cubiertos, mes_cubierto
  FROM public.get_podio_mes()) t`);

// get_podio_equipo: el mismo形状 que consume el frontend (prev_month incluida).
const members = await q(`SELECT json_agg(t) FROM (
  SELECT nombre, horas_aprobadas, prev_month, supervisor FROM public.get_podio_equipo()
) t`);

const volcado = {
  daily: daily[0].json_agg || [],
  mes: mes[0].json_agg || [],
  members: (members[0].json_agg || []).filter(
    // Mismo filtro que App.tsx: los Asesores Comerciales no van al podio.
    (m) => m.nombre && !/\bcomercial\b/i.test(m.nombre)
  ),
};
fs.writeFileSync("scripts/podio_daily_dump.json", JSON.stringify(volcado));
console.log(
  `volcado: ${volcado.daily.length} filas diarias · ${volcado.mes.length} totales de mes · ` +
    `${volcado.members.length} miembros`
);
