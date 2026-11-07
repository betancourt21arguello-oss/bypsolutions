#!/usr/bin/env node
/**
 * Minute Activity Sync (ADB)
 *
 * Extrae el catálogo completo de actividades/tareas de Minute Data desde un
 * dispositivo Android conectado por USB, y lo sincroniza a Supabase
 * `public.activity_list`.
 *
 * Requirements:
 *   - adb en PATH (o ANDROID_HOME/platform-tools/adb.exe)
 *   - Minute instalada y con sesión iniciada en el teléfono
 *
 * Usage:
 *   node sync-activities-adb.mjs --dry-run    # scrape, print, no writes
 *   node sync-activities-adb.mjs
 */

import { execFileSync, execFileSync as run } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const DRY_RUN = process.argv.includes('--dry-run');
const MAX_SCROLLS = Number(process.env.MAX_SCROLLS ?? 40);
const SETTLE_MS = Number(process.env.SETTLE_MS ?? 1400);

const SUPABASE_URL = reqEnv('SUPABASE_URL');
const SUPABASE_KEY = reqEnv('SUPABASE_SERVICE_ROLE_KEY');

function reqEnv(n) {
  const v = process.env[n];
  if (!v) throw new Error(`Missing required env var: ${n}`);
  return v;
}

const log = (...a) => console.log(`[${new Date().toISOString()}]`, ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

// --------------------------------------------------------------------- adb

function resolveAdb() {
  if (process.env.ADB_PATH) return process.env.ADB_PATH;
  const sdk = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
  if (sdk) {
    const p = join(sdk, 'platform-tools', 'adb.exe');
    if (existsSync(p)) return p;
  }
  return 'adb';
}

const ADB = resolveAdb();

function adb(args, { binary = false } = {}) {
  const out = execFileSync(ADB, args, { encoding: binary ? 'buffer' : 'utf8', timeout: 120000 });
  return out;
}

function pickDevice() {
  const raw = adb(['devices']);
  const lines = raw.split('\n').slice(1);
  const devices = lines
    .map((l) => l.trim().split(/\s+/))
    .filter((p) => p.length >= 2)
    .map((p) => ({ serial: p[0], state: p[1] }));

  const ready = devices.filter((d) => d.state === 'device');
  if (!ready.length) {
    throw new Error(
      `No authorized device. adb devices says:\n${raw.trim()}\n` +
        `Accept the RSA prompt on the phone (Developer options > USB debugging).`,
    );
  }
  const chosen = process.env.DEVICE_SERIAL
    ? ready.find((d) => d.serial === process.env.DEVICE_SERIAL)
    : ready[0];
  if (!chosen) throw new Error(`DEVICE_SERIAL ${process.env.DEVICE_SERIAL} not found among ${ready.map((d) => d.serial)}`);
  return chosen.serial;
}

let SERIAL;
const sh = (args) => adb(['-s', SERIAL, ...args]);

// ------------------------------------------------------------------ scraping

const REMOTE_XML = '/sdcard/_minute_ui.xml';

function dumpUi() {
  sh(['shell', 'uiautomator', 'dump', REMOTE_XML]);
  const tmp = join(tmpdir(), `_minute_ui_${process.pid}.xml`);
  sh(['pull', REMOTE_XML, tmp]);
  const xml = readFileSync(tmp, 'utf8');
  try { unlinkSync(tmp); } catch { }
  return xml;
}

const TEXT_RE = /text="([^"]*)"/g;
const BOUNDS_RE = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/;

/**
 * Minute renders each activity as a title + description + category chip.
 * The chip is the text node that matches a known category vocabulary, so we
 * key on (title, description, category) triples rather than node identity.
 */
/** Chrome and app chrome, not activities. */
const NAV_TEXT = new Set([
  'Tareas.',
  'Elige una tarea para comenzar',
  'Minutos.',
  'M.',
  'Tus mejores momentos.',
  'Minutos de siempre',
  'Calidad de Minutos',
  'Todo subido',
  'Subido',
  'Guardado localmente',
  'histórico',
  'minutos',
  'En claridad, variedad y precisión de tareas.',
  'Destacadas',
  'Interacciones',
  'Buscar tareas',
  'Tarea',
  'Grabar',
  'Continuar',
  'Perfil',
  'Minutos',
]);

const NOISE_RE =
  /^(buscar|cerrar|volver|compartir|salir|iniciar sesi[oó]n|cambiar cuenta|m[aá]s opciones|ver todo|ver m[aá]s|filtrar|ordenar|categor[ií]a|preguntas frecuentes|t[eé]rminos|privacidad|soporte|contacto|ajustes|configuraci[oó]n)/i;

/**
 * Minute groups tasks under a fixed set of category chips. Anchoring on those
 * is far more stable than relying on title/description adjacency: a partially
 * rendered card or a mid-scroll crop otherwise shifts every following field
 * by one and turns a category name into a title.
 */
const CATEGORIES = new Set([
  'Cuidado del Vehículo Personal',
  'Cocina, Comida y Vajilla',
  'Exteriores y Jardín',
  'Interacciones',
  'Lavandería y Ropa',
  'Mandados',
  'Mantenimiento y Proyectos del Hogar',
  'Mascotas y Animales',
  'Orden y Limpieza',
  'Organización y Almacenamiento',
  'Cuidado de Niños y Bebés',
  'Cuidado de Mascotas',
  'Salud y Bienestar',
  'Oficina y Trabajo',
  'Jardinería',
  'Plomería',
  'Pintura y Decoración',
  'Seguridad del Hogar',
  'Ejercicio y Actividad Física',
]);

function parseActivities(xml) {
  const nodes = [...xml.matchAll(/<node\b[^>]*\/?>/g)].map((m) => m[0]);

  const texts = nodes
    .map((n) => {
      const t = /text="([^"]*)"/.exec(n)?.[1] ?? '';
      const b = BOUNDS_RE.exec(n)?.[1];
      const bounds = b ? [Number(b[0]), Number(b[1]), Number(b[2]), Number(b[3])] : null;
      return { text: t.trim(), bounds };
    })
    .filter((x) => x.text && x.bounds);

  const out = [];

  for (let i = 2; i < texts.length; i++) {
    const chip = texts[i];
    if (!CATEGORIES.has(chip.text)) continue;

    const desc = texts[i - 1];
    const title = texts[i - 2];

    if (!desc || !title) continue;
    if (NAV_TEXT.has(title.text) || NAV_TEXT.has(desc.text)) continue;
    if (NOISE_RE.test(title.text)) continue;
    if (CATEGORIES.has(title.text)) continue;
    // a description is prose; a title is a short noun phrase
    if (desc.text.length < 25) continue;
    if (!/[.]$/.test(desc.text) && desc.text.length < 40) continue;
    if (title.text.length > 70) continue;

    out.push({
      title: title.text,
      description: desc.text,
      category: chip.text,
    });
  }

  return out;
}

function scrollDown() {
  const size = sh(['shell', 'wm', 'size']);
  const m = /(\d+)x(\d+)/.exec(size);
  const w = Number(m?.[1] ?? 1080);
  const h = Number(m?.[2] ?? 2340);
  const x = Math.round(w / 2);
  sh(['shell', 'input', 'swipe', String(x), String(Math.round(h * 0.72)), String(x), String(Math.round(h * 0.28)), '420']);
}

function scrollToTop() {
  const size = sh(['shell', 'wm', 'size']);
  const m = /(\d+)x(\d+)/.exec(size);
  const w = Number(m?.[1] ?? 1080);
  const h = Number(m?.[2] ?? 2340);
  const x = Math.round(w / 2);
  for (let i = 0; i < 12; i++) {
    sh(['shell', 'input', 'swipe', String(x), String(Math.round(h * 0.25)), String(x), String(Math.round(h * 0.80)), '220']);
  }
}

async function scrape() {
  log('launching Minute...');
  sh(['shell', 'monkey', '-p', 'com.bakerdata.minute', '-c', 'android.intent.category.LAUNCHER', '1']);
  await sleep(6000);

  log('scrolling to top of the task list...');
  scrollToTop();
  await sleep(2000);

  const seen = new Map();
  let noProgress = 0;

  for (let i = 0; i < MAX_SCROLLS; i++) {
    const items = parseActivities(dumpUi());
    let added = 0;
    for (const it of items) {
      const key = `${it.title}::${it.category}`;
      if (seen.has(key)) {
        seen.get(key).seen_count += 1;
        continue;
      }
      seen.set(key, { ...it, seen_count: 1 });
      added++;
    }
    log(`scroll ${i + 1}/${MAX_SCROLLS}: +${added} (total ${seen.size})`);
    noProgress = added === 0 ? noProgress + 1 : 0;
    if (noProgress >= 3) {
      log('end of list reached');
      break;
    }
    scrollDown();
    await sleep(SETTLE_MS);
  }

  return [...seen.values()];
}

// ------------------------------------------------------------------ Supabase

class Supabase {
  constructor(url, key) {
    this.base = `${url.replace(/\/$/, '')}/rest/v1`;
    this.headers = {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    };
  }
  async req(method, path, body, extra = {}) {
    const res = await fetch(`${this.base}${path}`, {
      method,
      headers: { ...this.headers, ...extra },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(120000),
    });
    if (!res.ok) throw new Error(`Supabase ${method} ${path}: ${res.status} ${await res.text()}`);
    const t = await res.text();
    return t ? JSON.parse(t) : null;
  }
  startRun(run) {
    return this.req('POST', '/activity_list_runs?on_conflict=run_date', run, {
      Prefer: 'return=representation,resolution=merge-duplicates',
    });
  }
  finishRun(d, patch) {
    return this.req('PATCH', `/activity_list_runs?run_date=eq.${d}`, patch);
  }
  upsert(rows) {
    return this.req('POST', '/activity_list?on_conflict=external_id', rows);
  }
  deactivateStale(d) {
    return this.req('PATCH', `/activity_list?is_active=eq.true&last_seen_at=lt.${d}T00:00:00Z`, { is_active: false });
  }
  pruneRuns(keep = 180) {
    return this.req('DELETE', `/activity_list_runs?run_date=lt.${daysAgo(keep)}`);
  }
}

function slug(...parts) {
  return parts
    .filter(Boolean)
    .join('--')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 160);
}

// --------------------------------------------------------------------- main

async function main() {
  const t0 = Date.now();
  const runDate = new Date().toISOString().slice(0, 10);
  const sb = new Supabase(SUPABASE_URL, SUPABASE_KEY);

  SERIAL = pickDevice();
  log(`device: ${SERIAL}`);
  const model = sh(['shell', 'getprop', 'ro.product.model']).trim();
  const release = sh(['shell', 'getprop', 'ro.build.version.release']).trim();

  if (!DRY_RUN) await sb.startRun({ run_date: runDate, status: 'running', device_id: SERIAL, device_model: model, os_version: release, platform: 'android-local' });

  try {
    const activities = await scrape();
    log(`scraped ${activities.length} activities`);

    if (DRY_RUN) {
      console.log(JSON.stringify(activities, null, 2));
      return;
    }

const now = new Date().toISOString();
    // PostgREST upsert cannot resolve two rows with the same conflict key inside
    // one payload, so collapse duplicates here (last one wins).
    const byId = new Map();
    for (const a of activities) {
      byId.set(slug(a.title, a.category), {
        external_id: slug(a.title, a.category),
        title: a.title,
        description: a.description,
        category: a.category,
        line: null,
        status: 'available',
        modality: null,
        rate_usd: null,
        estimated_hours: null,
        available_slots: null,
        requirements: {},
        raw: { source: 'adb', device: SERIAL },
        last_seen_at: now,
      });
    }
    const rows = [...byId.values()];

    const upserted = await sb.upsert(rows);
    const stale = await sb.deactivateStale(runDate);
    await sb.pruneRuns();

    await sb.finishRun(runDate, {
      status: 'success',
      finished_at: new Date().toISOString(),
      activities_found: activities.length,
      activities_inserted: upserted?.length ?? activities.length,
      activities_updated: stale?.length ?? 0,
      duration_ms: Date.now() - t0,
    });

    log(`done in ${Date.now() - t0}ms — ${activities.length} activities`);
  } catch (err) {
    log(`FAILED: ${err.message}`);
    if (!DRY_RUN) {
      await sb.finishRun(runDate, {
        status: 'failed',
        finished_at: new Date().toISOString(),
        error_message: err.message,
        duration_ms: Date.now() - t0,
      }).catch((e) => log(`could not record failure: ${e.message}`));
    }
    process.exitCode = 1;
  }
}

main();