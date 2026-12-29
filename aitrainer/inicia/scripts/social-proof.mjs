/**
 * Genera src/lib/social-proof.generated.json con las cifras de prueba social.
 *
 * Usa las mismas RPC públicas que lee el Podio (get_podio_equipo, get_podio_mes)
 * y la misma lógica de pago (podio/src/utils/pagoCompartido.js), así que "pagados"
 * coincide con lo que el Podio calcula por agente y mes.
 *
 * Uso: node scripts/social-proof.mjs   (repetir antes de cada deploy)
 */
import { writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { calcPagoCompartido } from "../../podio/src/utils/pagoCompartido.js";

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, "..", "src", "lib", "social-proof.generated.json");

const SUPABASE_URL = "https://gqairkxdsezjodrlvsue.supabase.co";
const ANON_KEY = process.env.SUPABASE_ANON_KEY ?? (await readAnonKeyFromQuiz());
const FIRST_MONTH = "2026-08";

async function readAnonKeyFromQuiz() {
  const { readFileSync } = await import("fs");
  const cfg = readFileSync(join(here, "..", "..", "quiz", "next.config.ts"), "utf8");
  const m = cfg.match(/NEXT_PUBLIC_SUPABASE_ANON_KEY:\s*\n?\s*"([^"]+)"/);
  if (!m) throw new Error("No se encontró la anon key");
  return m[1];
}

async function rpc(name, body) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: ANON_KEY,
      Authorization: `Bearer ${ANON_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${name}: ${res.status} ${await res.text()}`);
  return res.json();
}

const norm = (s) => String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ");

function monthsUntilNow() {
  const out = [];
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Caracas" }));
  let y = Number(FIRST_MONTH.slice(0, 4));
  let m = Number(FIRST_MONTH.slice(5, 7));
  const endY = now.getFullYear();
  const endM = now.getMonth() + 1;
  while (y < endY || (y === endY && m <= endM)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

const equipo = await rpc("get_podio_equipo", {});
const tierByName = new Map(equipo.map((r) => [norm(r.nombre), Number(r.tier) === 2 ? 2 : 1]));

const months = monthsUntilNow();
const currentMonth = months[months.length - 1];

let pagados = 0;
let horasGrabadas = 0;
let horasAprobadas = 0;
const activosMes = new Set();

for (const mes of months) {
  const rows = await rpc("get_podio_mes", { p_mes: `${mes}-01` });
  for (const r of rows) {
    const aprob = Number(r.horas_aprobadas_mes) || 0;
    const grab = Number(r.horas_mes) || 0;
    const tier = tierByName.get(norm(r.nombre)) ?? 1;
    pagados += calcPagoCompartido(aprob, false, tier, mes).pagoTotal;
    horasGrabadas += grab;
    horasAprobadas += aprob;
    if (mes === currentMonth && grab > 0) activosMes.add(norm(r.nombre));
  }
}

const data = {
  generatedAt: new Date().toISOString(),
  months: months.length,
  pagadosUsd: Math.round(pagados),
  horasGrabadas: Math.round(horasGrabadas),
  horasAprobadas: Math.round(horasAprobadas),
  agentesActivos: activosMes.size,
  agentesActivosMes: currentMonth,
};

writeFileSync(OUT, JSON.stringify(data, null, 2) + "\n", "utf8");
console.log(data);
