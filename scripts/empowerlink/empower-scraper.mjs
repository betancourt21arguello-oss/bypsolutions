#!/usr/bin/env node
/**
 * empower-scraper.mjs -> tabla Supabase `asesores_comerciales`
 *
 * Entra a https://app.empowerlinkbpo.com/app con CADA cuenta definida en el
 * .env (`frank_EMAIL`, `carian_EMAIL`, `doris_EMAIL`...) usando la clave
 * publica de EmpowerLink y SOLO las RPC de lectura que su propio panel
 * consulta. No escribe nada en esa base: no dispara alertas ni cambios.
 *
 * Que se scrapea (lo unico accesible con el login normal):
 *   - empresa_mis_datos      -> datos de la cuenta/empresa
 *   - empresa_resumen        -> totales de horas de la empresa
 *   - empresa_mi_gente       -> por asesor: aprobadas / rechazadas / en espera
 *   - empresa_horas_por_dia  -> tendencia diaria (producidas / aprobadas)
 *
 * Cada RPC se valida por separado: si una devuelve 403/404 (cuenta sin ese
 * frente) se avisa y el scrape sigue con las demas.
 *
 * Uso:
 *   node scripts/empowerlink/empower-scraper.mjs
 *   node scripts/empowerlink/empower-scraper.mjs --dry-run
 *   node scripts/empowerlink/empower-scraper.mjs --asesor=frank
 *
 * Variables de entorno (se leen del .env de la raiz):
 *   EMPOWER_PASS        password de las cuentas (obligatoria)
 *   <asesor>_EMAIL      una variable por asesor; el prefijo es el `asesor`
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createClient } from "@supabase/supabase-js";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(DIR, "..", "..");
const ENV_FILE = path.join(ROOT, ".env");
const LOG_FILE = process.env.EMPOWER_SCRAPER_LOG || path.join(DIR, "scraper.log");
const TABLE = "asesores_comerciales";

// Credenciales publicas del backend de app.empowerlinkbpo.com/app. Salen de
// assets/js/supabase.js de esa misma pagina: es la MISMA clave publica que
// descarga cualquier visitante del panel, no una clave de servicio.
const EMPOWER_SUPABASE_URL =
  process.env.EMPOWER_SUPABASE_URL || "https://hslkvkczkmewxzipyxdc.supabase.co";
const EMPOWER_SUPABASE_KEY =
  process.env.EMPOWER_SUPABASE_KEY || "sb_publishable_fYyYqv0MJuUakZFOxhL6AA_mbg8wU64";

// ------------------------------------------------------------------ argumentos
const argv = process.argv.slice(2);
const argVal = (n, d) => {
  const hit = argv.find((a) => a.startsWith("--" + n + "="));
  return hit ? hit.split("=").slice(1).join("=") : d;
};
const DRY_RUN = argv.includes("--dry-run");
const ONLY_ASESORES = (argVal("asesor", "") || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

// ---------------------------------------------------------------------- helpers
const log = (msg) => {
  const line = "[" + new Date().toISOString() + "] " + msg;
  console.log(line);
  try {
    fs.appendFileSync(LOG_FILE, line + "\n", "utf8");
  } catch {
    /* el log nunca debe tumbar el scrape */
  }
};

const round3 = (n) => (n == null ? null : Math.round(Number(n) * 1000) / 1000);
const num = (v) => (v == null || v === "" ? null : Number(v));

/** Lee el .env de la raiz sin depender de dotenv. */
function loadEnvFile(file) {
  if (!fs.existsSync(file)) return {};
  const out = {};
  for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.trim().replace(/^\uFEFF/, "");
    if (!line || line.startsWith("#")) continue;
    const i = line.indexOf("=");
    if (i < 0) continue;
    const k = line.slice(0, i).trim();
    let v = line.slice(i + 1).trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    out[k] = v;
  }
  return out;
}

/** Fecha YYYY-MM-DD en America/Caracas (misma TZ que usa el panel). */
function dayKey(dateLike) {
  const d = dateLike ? new Date(dateLike) : new Date();
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Caracas",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

// ------------------------------------------------------------------ cliente API
function makeEmpowerApi() {
  let token = null;

  async function login(email, password) {
    const res = await fetch(`${EMPOWER_SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: EMPOWER_SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data.msg || data.error_description || data.message || `HTTP ${res.status}`;
      throw new Error(msg);
    }
    token = data.access_token;
    return data;
  }

  /**
   * Llama una RPC de solo lectura. NO lanza: devuelve {data, error} para que el
   * scrape siga cuando una cuenta no tiene ese frente habilitado.
   */
  async function rpc(name, params = {}) {
    if (!token) return { data: null, error: "sin sesion" };
    try {
      const res = await fetch(`${EMPOWER_SUPABASE_URL}/rest/v1/rpc/${name}`, {
        method: "POST",
        headers: {
          apikey: EMPOWER_SUPABASE_KEY,
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(params),
      });
      const text = await res.text();
      if (!res.ok) {
        let msg = `HTTP ${res.status}`;
        try {
          const j = JSON.parse(text);
          msg = j.message || j.hint || msg;
        } catch {
          msg = text.slice(0, 200) || msg;
        }
        return { data: null, error: msg };
      }
      return { data: JSON.parse(text), error: null };
    } catch (e) {
      return { data: null, error: e.message };
    }
  }

  return { login, rpc };
}

/**
 * Arma las filas de una cuenta. Devuelve {filas, avisos, resumen}.
 *
 * Las cuatro RPCs se piden en paralelo aunque una falle: `empresa_resumen`
 * puede estar bloqueado (403) y `empresa_horas_por_dia` no, y al reves.
 */
async function scrapeAsesor(api, asesor, email) {
  const [rDatos, rResumen, rGente, rDias] = await Promise.all([
    api.rpc("empresa_mis_datos"),
    api.rpc("empresa_resumen"),
    api.rpc("empresa_mi_gente"),
    api.rpc("empresa_horas_por_dia"),
  ]);

  const avisos = [];
  for (const [nombre, r] of [
    ["empresa_mis_datos", rDatos],
    ["empresa_resumen", rResumen],
    ["empresa_mi_gente", rGente],
    ["empresa_horas_por_dia", rDias],
  ]) {
    if (r.error) avisos.push(`${nombre}: ${r.error}`);
  }

  const empresa = Array.isArray(rDatos.data) ? rDatos.data[0] || {} : {};
  const resumen = Array.isArray(rResumen.data) ? rResumen.data[0] || {} : {};
  const gente = Array.isArray(rGente.data) ? rGente.data : [];
  const dias = Array.isArray(rDias.data) ? rDias.data : [];

  // Una cuenta partner_admin no tiene empresa: no hay nada que guardar.
  if (!empresa.nombre && !resumen.personas && !gente.length && !dias.length) {
    avisos.push("la cuenta no tiene empresa asociada (sin datos que leer)");
  }

  const base = { asesor, asesor_email: email, empresa_nombre: empresa.nombre || null };
  const filas = [];

  // --- tendencia diaria (empresa_horas_por_dia) ------------------------
  for (const d of dias) {
    const fecha = dayKey(d.fecha);
    if (!fecha) continue;
    filas.push({
      ...base,
      row_type: "diario",
      dedupe_key: `diario:${asesor}:${fecha}`,
      fecha,
      horas: round3(num(d.horas)),
      horas_aprobadas: round3(num(d.horas_aprobadas)),
      personas: num(d.personas),
      payload: d,
    });
  }

  // --- desglose por asesor del equipo (empresa_mi_gente) ----------------
  for (const g of gente) {
    const nombre = String(g.nombre || "").trim();
    if (!nombre) continue;
    filas.push({
      ...base,
      row_type: "persona",
      dedupe_key: `persona:${asesor}:${nombre}`,
      nombre,
      horas_aprobadas: round3(num(g.horas_aprobadas)),
      horas_rechazadas: round3(num(g.horas_rechazadas)),
      horas_en_espera: round3(num(g.horas_en_espera)),
      falta_capacitacion: g.falta_capacitacion ?? null,
      falta_examen: g.falta_examen ?? null,
      falta_firma: g.falta_firma ?? null,
      falta_datos_bancarios: g.falta_datos_bancarios ?? null,
      payload: g,
    });
  }

  // --- resumen de la empresa (una fila por scrape/dia) ------------------
  if (Object.keys(resumen).length) {
    const apr = num(resumen.horas_aprobadas) || 0;
    const rej = num(resumen.horas_rechazadas) || 0;
    const esp = num(resumen.horas_en_espera) || 0;
    filas.push({
      ...base,
      row_type: "resumen",
      dedupe_key: `resumen:${asesor}:${dayKey()}`,
      fecha: dayKey(),
      horas_aprobadas: round3(apr),
      horas_rechazadas: round3(rej),
      horas_en_espera: round3(esp),
      horas_totales: round3(apr + rej + esp),
      personas_total: num(resumen.personas),
      faltan_capacitacion: num(resumen.faltan_capacitacion),
      faltan_examen: num(resumen.faltan_examen),
      faltan_firma: num(resumen.faltan_firma),
      faltan_datos_bancarios: num(resumen.faltan_datos_bancarios),
      payload: resumen,
    });
  }

  return {
    filas,
    avisos,
    resumen: {
      empresa: empresa.nombre || null,
      personas: resumen.personas ?? gente.length,
      horas_aprobadas: resumen.horas_aprobadas ?? null,
      horas_rechazadas: resumen.horas_rechazadas ?? null,
      horas_en_espera: resumen.horas_en_espera ?? null,
      dias: dias.length,
    },
  };
}

// ------------------------------------------------------------------- supabase
function createSupabase() {
  const env = loadEnvFile(ENV_FILE);
  const url = process.env.SUPABASE_URL || env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    env.SUPABASE_SERVICE_ROLE_KEY ||
    env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en .env");
  return createClient(url, key, { auth: { persistSession: false } });
}

async function upsertRows(supabase, rows, runId) {
  if (!rows.length) return { inserted: 0, error: null };
  const CHUNK = 500;
  let inserted = 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const chunk = rows.slice(i, i + CHUNK).map((r) => ({ ...r, run_id: runId }));
    const { error } = await supabase
      .from(TABLE)
      .upsert(chunk, { onConflict: "dedupe_key", ignoreDuplicates: false });
    if (error) return { inserted, error: error.message };
    inserted += chunk.length;
  }
  return { inserted, error: null };
}

// ----------------------------------------------------------------------- main
async function main() {
  const startedAt = new Date();
  const runId = "run_" + startedAt.toISOString().replace(/[:.]/g, "-");
  log("=== empower-scraper " + runId + (DRY_RUN ? " (DRY-RUN)" : "") + " ===");

  const env = loadEnvFile(ENV_FILE);
  const pass = process.env.EMPOWER_PASS || env.EMPOWER_PASS;
  if (!pass) throw new Error("Falta EMPOWER_PASS en el .env");

  // Cada variable que termina en _EMAIL es una cuenta. El prefijo es el asesor:
  //   frank_EMAIL=raul.betancourt@...  ->  asesor = 'frank'
  const cuentas = Object.entries(env)
    .filter(([k, v]) => /_EMAIL$/.test(k) && v)
    .map(([k, v]) => ({ asesor: k.replace(/_EMAIL$/, ""), email: v }))
    .filter((c) => !ONLY_ASESORES.length || ONLY_ASESORES.includes(c.asesor));

  if (!cuentas.length) {
    log("No hay variables *_EMAIL en el .env (nada que scrapear).");
    return;
  }

  const supabase = DRY_RUN ? null : createSupabase();
  const api = makeEmpowerApi();
  const reporte = [];
  let totalFilas = 0;

  for (const { asesor, email } of cuentas) {
    log("-> " + asesor + " (" + email + ")");
    let sesion;
    try {
      sesion = await api.login(email, pass);
    } catch (e) {
      log("   LOGIN FALLIDO: " + e.message);
      reporte.push({ asesor, email, login: false, error: e.message });
      continue;
    }
    const u = sesion.user || {};
    log("   OK  uid=" + u.id + " nombre=" + (u.user_metadata?.nombre || "-"));

    let r;
    try {
      r = await scrapeAsesor(api, asesor, email);
    } catch (e) {
      log("   ERROR: " + e.message);
      reporte.push({ asesor, email, login: true, error: e.message });
      continue;
    }

    for (const a of r.avisos) log("   aviso: " + a);
    log(
      "   " + (r.resumen.empresa || "sin empresa") + " | " + r.resumen.dias + " dias | " +
      r.resumen.personas + " personas | aprov=" + r.resumen.horas_aprobadas +
      " rej=" + r.resumen.horas_rechazadas + " espera=" + r.resumen.horas_en_espera
    );

    // El uid / nombre / rol se rellenan en todas las filas de este scrape.
    const conActor = r.filas.map((f) => ({
      ...f,
      asesor_uid: u.id,
      asesor_nombre: u.user_metadata?.nombre || null,
    }));

    let upserted = 0;
    if (!DRY_RUN) {
      const res = await upsertRows(supabase, conActor, runId);
      if (res.error) {
        log("   ! SUPABASE ERROR: " + res.error);
        reporte.push({ asesor, email, login: true, supabaseError: res.error });
        continue;
      }
      upserted = res.inserted;
      log("   -> upsert " + upserted + " filas en " + TABLE);
    }

    totalFilas += conActor.length;
    reporte.push({
      asesor, email, login: true,
      filas: conActor.length, upserted,
      resumen: r.resumen, avisos: r.avisos,
    });
  }

  try {
    fs.writeFileSync(
      path.join(DIR, "last-run.json"),
      JSON.stringify({ runId, dryRun: DRY_RUN, generatedAt: startedAt.toISOString(), reporte }, null, 2),
      "utf8"
    );
  } catch (e) {
    log("   (no se pudo escribir last-run.json: " + e.message + ")");
  }

  log(
    DRY_RUN
      ? "dry-run: " + totalFilas + " filas generadas; no se escribio en Supabase"
      : "fin. filas procesadas: " + totalFilas
  );
}

main().catch((e) => {
  log("FATAL: " + (e && e.stack ? e.stack : e));
  process.exit(1);
});
