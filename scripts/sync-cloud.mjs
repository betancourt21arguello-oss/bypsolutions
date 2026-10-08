#!/usr/bin/env node
/**
 * Minute Activity Sync — Mobile Next Cloud
 *
 * Headless variant of sync-activities-adb.mjs. Runs the same Minute UI over a
 * Mobile Next Cloud device via its MCP endpoint, so it needs no local phone and
 * no emulator. Designed to run in GitHub Actions or any Node 20+ host.
 *
 * Usage:
 *   node sync-cloud.mjs --dry-run
 *   node sync-cloud.mjs
 */

const DRY_RUN = process.argv.includes('--dry-run');
const MAX_SCROLLS = Number(process.env.MAX_SCROLLS ?? 30);
const SETTLE_MS = Number(process.env.SETTLE_MS ?? 1500);
const BOOT_TIMEOUT_MS = Number(process.env.BOOT_TIMEOUT_MS ?? 20 * 60_000);
const LOGIN_TIMEOUT_MS = Number(process.env.LOGIN_TIMEOUT_MS ?? 4 * 60_000);

const MN_URL = reqEnv('MOBILENEXT_MCP_URL');
const MN_TOKEN = reqEnv('MOBILENEXT_TOKEN');
const SUPABASE_URL = reqEnv('SUPABASE_URL');
const SUPABASE_KEY = reqEnv('SUPABASE_SERVICE_ROLE_KEY');
const MINUTE_EMAIL = process.env.MINUTE_EMAIL ?? '';
const MINUTE_PASSWORD = process.env.MINUTE_PASSWORD ?? '';

const DEVICE_NAME = process.env.DEVICE_NAME ?? 'Google Pixel 10';
const DEVICE_VERSION = process.env.DEVICE_VERSION ?? '16';
const MINUTE_PACKAGE = process.env.MINUTE_PACKAGE ?? 'com.bakerdata.minute';

/**
 * Stored app to install. Get the id from `mobilenext_list_stored_apps`
 * -> `latestFile.id`.
 *
 * Play Store on the lab devices is blocked by a Google Admin group ("Your
 * administrator has not given you access to this item"), so the app can never
 * be installed the normal way. This is the only path that works.
 *
 * Set PREINSTALL=1 to pass it to allocate_device instead. Empirically that was
 * the only allocation that ever reached the listing at all, but it never
 * finished provisioning, so the default is install-after-boot.
 */
const APP_FILE_ID = process.env.MINUTE_FILE_ID ?? '';
const PREINSTALL = process.env.PREINSTALL === '1';

function reqEnv(n) {
  const v = process.env[n];
  if (!v) throw new Error(`Missing required env var: ${n}`);
  return v;
}

const log = (...a) => console.log(`[${new Date().toISOString()}]`, ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

// ------------------------------------------------------------------ MCP

class MobileNext {
  #id = 0;
  #conversationId = null;

  constructor(url, token) {
    this.url = url;
    this.headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json, text/event-stream',
      'Content-Type': 'application/json',
    };
  }

  async call(tool, args = {}) {
    if (this.#conversationId) args.conversation_id = this.#conversationId;

    const res = await fetch(this.url, {
      method: 'POST',
      headers: this.headers,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: ++this.#id,
        method: 'tools/call',
        params: { name: tool, arguments: args },
      }),
      signal: AbortSignal.timeout(300_000),
    });
    if (!res.ok) throw new Error(`${tool}: HTTP ${res.status}`);

    const text = await res.text();
    const frame = text.split('\n').find((l) => l.startsWith('data: '));
    if (!frame) throw new Error(`${tool}: no data frame in response`);

    const msg = JSON.parse(frame.slice(6));
    if (msg.result?.conversation_id) this.#conversationId = msg.result.conversation_id;
    if (msg.error) throw new Error(`${tool}: ${msg.error.message}`);

    const body = msg.result?.content?.[0]?.text ?? '';
    if (/no minutes remaining/i.test(body)) throw new Error('Mobile Next plan has no minutes remaining');
    return body;
  }

  async callJson(tool, args = {}) {
    const raw = await this.call(tool, args);
    try { return JSON.parse(raw); } catch { return { raw }; }
  }

  async withRetry(tool, args = {}, attempts = 4) {
    let last;
    for (let i = 1; i <= attempts; i++) {
      try { return await this.call(tool, args); }
      catch (err) {
        last = err;
        if (i === attempts) break;
        await sleep(2000 * i);
      }
    }
    throw last;
  }
}

// --------------------------------------------------------------- Supabase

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
      signal: AbortSignal.timeout(120_000),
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
  finishRun(d, patch) { return this.req('PATCH', `/activity_list_runs?run_date=eq.${d}`, patch); }
  upsert(rows) { return this.req('POST', '/activity_list?on_conflict=external_id', rows); }
  deactivateStale(d) {
    return this.req('PATCH', `/activity_list?is_active=eq.true&last_seen_at=lt.${d}T00:00:00Z`, { is_active: false });
  }
  pruneRuns(keep = 180) { return this.req('DELETE', `/activity_list_runs?run_date=lt.${daysAgo(keep)}`); }
}

// ------------------------------------------------------------ device session

/**
 * `mobilenext_list_available_devices` renders a PowerShell collection. When
 * nothing is allocated it emits a header-only row that must not be parsed as
 * a device.
 */
function parseAllocated(raw) {
  for (const line of String(raw ?? '').split('\n')) {
    const m = line.match(/\[1\]\{([^}]*)\}/);
    if (!m) continue;
    const f = m[1].split(',').map((s) => s.trim());
    if (f.length < 6 || f[0] === 'id' || !/^[A-Za-z0-9._:-]{6,}$/.test(f[0])) continue;
    return { id: f[0], name: f[1], model: f[2], version: f[5], state: f[6], sessionId: f[7] };
  }
  return null;
}

async function allocateDevice(mn) {
  const existing = parseAllocated(await mn.call('mobilenext_list_available_devices'));
  if (existing?.state === 'online') {
    log(`reusing allocated device: ${existing.id} (${existing.state})`);
    return existing;
  }

  const args = { platform: 'android', name: DEVICE_NAME, version: DEVICE_VERSION };
  if (APP_FILE_ID && PREINSTALL) {
    args.fileId = APP_FILE_ID;
    args.launchAfterInstall = true;
    log(`allocating with pre-install fileId ${APP_FILE_ID}...`);
  } else {
    log(`allocating ${DEVICE_NAME} ${DEVICE_VERSION}...`);
    if (!APP_FILE_ID) {
      log('WARNING: MINUTE_FILE_ID unset — Play Store is admin-blocked on lab devices, Minute will never install');
    }
  }
  await mn.withRetry('mobilenext_allocate_device', args);

  const deadline = Date.now() + BOOT_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const d = parseAllocated(await mn.call('mobilenext_list_available_devices'));
    if (d && d.state === 'online') {
      log(`device: ${d.id} (${d.model} ${d.version}) online`);
      return d;
    }
    await sleep(15_000);
  }

  const stuck = parseAllocated(await mn.call('mobilenext_list_available_devices'));
  throw new Error(
    `device never reached "online" (last state: ${stuck?.state ?? 'none'}). ` +
      `If it is stuck at "allocating" it has no serial yet and mobilenext_release_device ` +
      `will reject it — release it from https://app.mobilenext.ai/dashboard/sessions/${stuck?.sessionId ?? ''}`,
  );
}

async function waitOnline(mn, deviceId) {
  const deadline = Date.now() + BOOT_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const info = await mn.callJson('mobilenext_get_screen_size', { device: deviceId });
    if (info.state === 'online') {
      log(`online, screen ${info.width}x${info.height} @${info.scale}x`);
      return info;
    }
    await sleep(15_000);
  }
  throw new Error('device never came online');
}

async function ensureInstalled(mn, deviceId) {
  const raw = await mn.call('mobilenext_list_apps', { device: deviceId });
  let apps = [];
  try { apps = JSON.parse(raw); } catch { }
  const found = apps.find((a) => a.packageName === MINUTE_PACKAGE);
  if (found) {
    log(`Minute already installed (v${found.version})`);
    return false;
  }

  if (!APP_FILE_ID) {
    throw new Error(
      `Minute is not installed and MINUTE_FILE_ID is unset. Play Store on this ` +
        `device is blocked by a Google Admin group, so the app cannot be ` +
        `installed any other way.`,
    );
  }

  log(`installing ${MINUTE_PACKAGE} from stored file ${APP_FILE_ID}...`);
  await mn.withRetry('mobilenext_install_app', { device: deviceId, fileId: APP_FILE_ID });
  await sleep(20_000);

  const check = await mn.call('mobilenext_list_apps', { device: deviceId });
  if (!check.includes(MINUTE_PACKAGE)) {
    throw new Error('install_app returned without error but the package is still absent');
  }
  log('Minute installed');
  return true;
}

// --------------------------------------------------------------- scraping

const NAV_TEXT = new Set([
  'Tareas.', 'Elige una tarea para comenzar', 'Minutos.', 'M.',
  'Tus mejores momentos.', 'Minutos de siempre', 'Calidad de Minutos',
  'Todo subido', 'Subido', 'Guardado localmente', 'histórico', 'minutos',
  'En claridad, variedad y precisión de tareas.',
  'Destacadas', 'Interacciones', 'Buscar tareas', 'Tarea', 'Grabar',
  'Continuar', 'Perfil', 'Minutos',
]);

const NOISE_RE =
  /^(buscar|cerrar|volver|compartir|salir|iniciar sesi[oó]n|cambiar cuenta|m[aá]s opciones|ver todo|ver m[aá]s|filtrar|ordenar|categor[ií]a|preguntas frecuentes|t[eé]rminos|privacidad|soporte|contacto|ajustes|configuraci[oó]n)/i;

const CATEGORIES = new Set([
  'Cuidado del Vehículo Personal', 'Cocina, Comida y Vajilla',
  'Exteriores y Jardín', 'Interacciones', 'Lavandería y Ropa', 'Mandados',
  'Mantenimiento y Proyectos del Hogar', 'Mascotas y Animales',
  'Orden y Limpieza', 'Organización y Almacenamiento',
  'Cuidado de Niños y Bebés', 'Salud y Bienestar', 'Oficina y Trabajo',
  'Jardinería', 'Plomería', 'Pintura y Decoración', 'Seguridad del Hogar',
]);

/** Flatten the a11y tree into {label, rect} nodes. */
function collectLabels(tree) {
  const out = [];
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach(walk);
    if (typeof n.label === 'string' && n.label.trim() && n.rect) {
      out.push({ label: n.label.trim(), rect: n.rect });
    }
    for (const v of Object.values(n)) if (v && typeof v === 'object') walk(v);
  };
  walk(tree);
  return out;
}

/** Anchor each card on its category chip; title/description are the two prior nodes. */
function parseActivities(labels) {
  const out = [];
  for (let i = 2; i < labels.length; i++) {
    if (!CATEGORIES.has(labels[i].label)) continue;
    const desc = labels[i - 1];
    const title = labels[i - 2];
    if (NAV_TEXT.has(title.label) || NAV_TEXT.has(desc.label)) continue;
    if (NOISE_RE.test(title.label)) continue;
    if (CATEGORIES.has(title.label)) continue;
    if (desc.label.length < 25) continue;
    if (!/[.]$/.test(desc.label) && desc.label.length < 40) continue;
    if (title.label.length > 70) continue;
    out.push({ title: title.label, description: desc.label, category: labels[i].label });
  }
  return out;
}

async function dumpLabels(mn, deviceId) {
  const r = await mn.callJson('mobilenext_list_elements_on_screen', { device: deviceId });
  return collectLabels(r);
}

async function screenSize(mn, deviceId) {
  const s = await mn.callJson('mobilenext_get_screen_size', { device: deviceId });
  return { w: s.width ?? 1080, h: s.height ?? 2340 };
}

async function swipe(mn, deviceId, fromY, toY, { w, h }) {
  await mn.call('mobilenext_swipe_on_screen', {
    device: deviceId,
    direction: 'up',
    distance: Math.min(0.95, Math.abs(toY - fromY) / h),
  });
}

async function scrollToTop(mn, deviceId, { w, h }) {
  for (let i = 0; i < 10; i++) {
    await mn.call('mobilenext_swipe_on_screen', { device: deviceId, direction: 'down', distance: 0.9 });
    await sleep(700);
  }
}

async function loginIfNeeded(mn, deviceId) {
  if (!MINUTE_EMAIL || !MINUTE_PASSWORD) {
    log('no MINUTE_EMAIL/MINUTE_PASSWORD set; assuming the device keeps a session');
    return;
  }

  const deadline = Date.now() + LOGIN_TIMEOUT_MS;
  let attempts = 0;

  while (Date.now() < deadline) {
    const labels = await dumpLabels(mn, deviceId);
    if (labels.some((l) => /^tareas\.$/i.test(l.label))) {
      log('login confirmed (on the task list)');
      return;
    }

    const email = labels.find((l) => /email|correo|usuario/i.test(l.label));
    const pass = labels.find((l) => /contrase|password/i.test(l.label));
    if (!email || !pass) { await sleep(4000); continue; }

    attempts++;
    log(`login form detected (attempt ${attempts})`);
    await mn.call('mobilenext_click_on_screen_at_coordinates', {
      device: deviceId,
      x: Math.round(email.rect.x + email.rect.width / 2),
      y: Math.round(email.rect.y + email.rect.height / 2),
    });
    await sleep(800);
    await mn.call('mobilenext_type_keys', { device: deviceId, text: MINUTE_EMAIL, submit: false });
    await mn.call('mobilenext_click_on_screen_at_coordinates', {
      device: deviceId,
      x: Math.round(pass.rect.x + pass.rect.width / 2),
      y: Math.round(pass.rect.y + pass.rect.height / 2),
    });
    await sleep(800);
    await mn.call('mobilenext_type_keys', { device: deviceId, text: MINUTE_PASSWORD, submit: true });
    await sleep(6000);
  }

  log('login window elapsed; continuing to scrape anyway');
}

async function scrape(mn, deviceId) {
  await mn.withRetry('mobilenext_launch_app', { device: deviceId, packageName: MINUTE_PACKAGE });
  await sleep(12_000);
  await loginIfNeeded(mn, deviceId);

  const size = await screenSize(mn, deviceId);
  log('scrolling to top...');
  await scrollToTop(mn, deviceId, size);

  const seen = new Map();
  let idle = 0;

  for (let i = 0; i < MAX_SCROLLS; i++) {
    const items = parseActivities(await dumpLabels(mn, deviceId));
    let added = 0;
    for (const it of items) {
      const key = `${it.title}::${it.category}`;
      if (seen.has(key)) { seen.get(key).seen_count += 1; continue; }
      seen.set(key, { ...it, seen_count: 1 });
      added++;
    }
    log(`scroll ${i + 1}/${MAX_SCROLLS}: +${added} (total ${seen.size})`);
    idle = added === 0 ? idle + 1 : 0;
    if (idle >= 3) { log('end of list'); break; }
    await swipe(mn, deviceId, size.h * 0.7, size.h * 0.3, size);
    await sleep(SETTLE_MS);
  }

  return [...seen.values()];
}

function slug(...parts) {
  return parts.filter(Boolean).join('--').toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '').slice(0, 160);
}

// ------------------------------------------------------------------- main

async function main() {
  const t0 = Date.now();
  const runDate = new Date().toISOString().slice(0, 10);
  const mn = new MobileNext(MN_URL, MN_TOKEN);
  const sb = new Supabase(SUPABASE_URL, SUPABASE_KEY);

  let device;
  if (!DRY_RUN) await sb.startRun({ run_date: runDate, status: 'running', platform: 'mobilenext-cloud' });

  try {
    device = await allocateDevice(mn);
    await waitOnline(mn, device.id);
    await ensureInstalled(mn, device.id);

    const activities = await scrape(mn, device.id);
    log(`scraped ${activities.length} activities`);

    if (DRY_RUN) { console.log(JSON.stringify(activities, null, 2)); return; }

    const now = new Date().toISOString();
    const byId = new Map();
    for (const a of activities) {
      byId.set(slug(a.title, a.category), {
        external_id: slug(a.title, a.category),
        title: a.title,
        description: a.description,
        category: a.category,
        line: null,
        status: 'available',
        requirements: {},
        raw: { source: 'mobilenext-cloud', device: device.id },
        last_seen_at: now,
      });
    }
    const rows = [...byId.values()];

    const upserted = await sb.upsert(rows);
    const stale = await sb.deactivateStale(runDate);
    await sb.pruneRuns();

    if (!DRY_RUN) {
      await sb.finishRun(runDate, {
        status: 'success',
        finished_at: new Date().toISOString(),
        device_id: device.id,
        device_model: device.model,
        os_version: device.version,
        platform: 'mobilenext-cloud',
        activities_found: activities.length,
        activities_inserted: upserted?.length ?? rows.length,
        activities_updated: stale?.length ?? 0,
        duration_ms: Date.now() - t0,
      });
    }
    log(`done in ${Date.now() - t0}ms — ${rows.length} activities`);
  } catch (err) {
    log(`FAILED: ${err.message}`);
    if (!DRY_RUN) {
      await sb.finishRun(runDate, {
        status: 'failed',
        finished_at: new Date().toISOString(),
        device_id: device?.id ?? null,
        error_message: err.message,
        duration_ms: Date.now() - t0,
      }).catch((e) => log(`could not record failure: ${e.message}`));
    }
    process.exitCode = 1;
  } finally {
    if (device) {
      await mn.call('mobilenext_release_device', {
        device: device.id, sessionId: device.sessionId,
      }).then(() => log('device released')).catch((e) => log(`release failed: ${e.message}`));
    }
  }
}

main();