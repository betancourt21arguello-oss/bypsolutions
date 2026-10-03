#!/usr/bin/env node
/**
 * Minute Activity Sync
 *
 * Daily job:
 *   1. Allocate a Mobile Next Cloud device
 *   2. Open Minute, log in with the configured account
 *   3. Scrape the full list of available activities
 *   4. Upsert into Supabase `public.activity_list`
 *   5. Mark activities not seen today as inactive
 *   6. Release the device
 *
 * Usage:
 *   node sync-activities.mjs              # full run
 *   node sync-activities.mjs --dry-run   # scrape + print, no writes
 */

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const MOBILENEXT_URL = process.env.MOBILENEXT_MCP_URL ?? 'https://app.mobilenext.ai/mcp';
const MOBILENEXT_TOKEN = requireEnv('MOBILENEXT_TOKEN');
const SUPABASE_URL = requireEnv('SUPABASE_URL');
const SUPABASE_KEY = requireEnv('SUPABASE_SERVICE_ROLE_KEY');

const MINUTE_EMAIL = requireEnv('MINUTE_EMAIL');
const MINUTE_PASSWORD = requireEnv('MINUTE_PASSWORD');

const DEVICE_PLATFORM = process.env.DEVICE_PLATFORM ?? 'android';
const DEVICE_NAME = process.env.DEVICE_NAME ?? 'Google Pixel 10';
const DEVICE_VERSION = process.env.DEVICE_VERSION ?? '16';
const MINUTE_PACKAGE = process.env.MINUTE_PACKAGE ?? 'com.bakerdata.minute';
const LOGIN_TIMEOUT_MS = Number(process.env.LOGIN_TIMEOUT_MS ?? 180_000);

const DRY_RUN = process.argv.includes('--dry-run');

const log = (...a) => console.log(`[${new Date().toISOString()}]`, ...a);

function requireEnv(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env var: ${name}`);
  return v;
}

// ---------------------------------------------------------------- MCP client

class MobileNextClient {
  #id = 0;

  constructor(url, token) {
    this.url = url;
    this.headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json, text/event-stream',
      'Content-Type': 'application/json',
    };
    this.conversationId = null;
  }

  async call(tool, args = {}) {
    if (this.conversationId) args.conversation_id = this.conversationId;

    const payload = {
      jsonrpc: '2.0',
      id: ++this.#id,
      method: 'tools/call',
      params: { name: tool, arguments: args },
    };

    const res = await fetch(this.url, {
      method: 'POST',
      headers: this.headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(300_000),
    });

    if (!res.ok) throw new Error(`${tool}: HTTP ${res.status}`);

    const text = await res.text();
    const line = text.split('\n').find((l) => l.startsWith('data: '));
    if (!line) throw new Error(`${tool}: no data frame in response`);

    const msg = JSON.parse(line.slice(6));
    const body = msg.result?.content?.[0]?.text ?? '';
    const cid = msg.result?.conversation_id;
    if (cid) this.conversationId = cid;

    if (msg.error) throw new Error(`${tool}: ${msg.error.message}`);
    return body;
  }

  async callJson(tool, args = {}) {
    const raw = await this.call(tool, args);
    try {
      return JSON.parse(raw);
    } catch {
      return { raw };
    }
  }

  async withRetry(tool, args = {}, attempts = 4) {
    let lastErr;
    for (let i = 1; i <= attempts; i++) {
      try {
        return await this.call(tool, args);
      } catch (err) {
        lastErr = err;
        if (i === attempts) break;
        const wait = 2000 * i;
        log(`retry ${i}/${attempts - 1} ${tool} in ${wait}ms: ${err.message}`);
        await sleep(wait);
      }
    }
    throw lastErr;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const daysAgo = (n) =>
  new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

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

  async req(method, path, body, extraHeaders = {}) {
    const res = await fetch(`${this.base}${path}`, {
      method,
      headers: { ...this.headers, ...extraHeaders },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok) throw new Error(`Supabase ${method} ${path}: HTTP ${res.status} ${await res.text()}`);
    const t = await res.text();
    return t ? JSON.parse(t) : null;
  }

  startRun(run) {
    return this.req('POST', '/activity_list_runs?on_conflict=run_date', run, {
      Prefer: 'return=representation,resolution=merge-duplicates',
    });
  }

  /** Keeps a rolling window of run history without growing unbounded. */
  pruneRuns(keep = 180) {
    return this.req('DELETE', `/activity_list_runs?run_date=lt.${daysAgo(keep)}`);
  }

  finishRun(runDate, patch) {
    return this.req('PATCH', `/activity_list_runs?run_date=eq.${runDate}`, patch);
  }

  upsertActivities(rows) {
    if (!rows.length) return [];
    return this.req(
      'POST',
      '/activity_list?on_conflict=external_id',
      rows,
    );
  }

  deactivateStale(runDate) {
    return this.req('PATCH', `/activity_list?is_active=eq.true&last_seen_at=lt.${runDate}T00:00:00Z`, {
      is_active: false,
    });
  }
}

// ----------------------------------------------------------------- scraping

async function acquireDevice(mc) {
  log(`allocating device: ${DEVICE_NAME} ${DEVICE_VERSION} (${DEVICE_PLATFORM})`);
  await mc.withRetry('mobilenext_allocate_device', {
    platform: DEVICE_PLATFORM,
    name: DEVICE_NAME,
    version: DEVICE_VERSION,
  });

  const deadline = Date.now() + 20 * 60_000;
  while (Date.now() < deadline) {
    const device = await findAllocatedDevice(mc);
    if (device) {
      log(`device ready: ${device.id} (${device.model} ${device.version})`);
      return device;
    }
    await sleep(15_000);
  }
  throw new Error('timed out waiting for device allocation');
}

/**
 * `mobilenext_list_available_devices` returns a PowerShell-rendered collection.
 * When nothing is allocated it emits a header-only row like
 *   [1]{id,name,model,platform,type,version,state,sessionId}:
 * which must not be mistaken for a real device.
 */
function parseAllocated(raw) {
  const lines = String(raw ?? '').split('\n');
  for (const line of lines) {
    const m = line.match(/\[1\]\{([^}]*)\}/);
    if (!m) continue;
    const fields = m[1].split(',').map((s) => s.trim());
    if (fields.length < 6) continue;
    if (fields[0] === 'id' || !fields[0] || !/^[A-Za-z0-9._:-]{6,}$/.test(fields[0])) continue;
    return {
      id: fields[0],
      name: fields[1],
      model: fields[2],
      platform: fields[3],
      type: fields[4],
      version: fields[5],
      state: fields[6],
      sessionId: fields[7],
    };
  }
  return null;
}

async function findAllocatedDevice(mc) {
  const listing = await mc.call('mobilenext_list_available_devices', {});
  return parseAllocated(listing);
}

async function waitForOnline(mc, deviceId, timeoutMs = 10 * 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const info = await mc.callJson('mobilenext_get_screen_size', { device: deviceId });
    if (info.state === 'online') return info;
    await sleep(10_000);
  }
  throw new Error('device never came online');
}

async function ensureInstalled(mc, deviceId) {
  const apps = await mc.callJson('mobilenext_list_apps', { device: deviceId });
  const found = JSON.parse(apps.raw ?? '[]').find((a) => a.packageName === MINUTE_PACKAGE);
  if (found) {
    log(`Minute already installed (v${found.version})`);
    return true;
  }
  log(`installing ${MINUTE_PACKAGE}...`);
  await mc.withRetry('mobilenext_install_app', {
    device: deviceId,
    packageName: MINUTE_PACKAGE,
  });
  return false;
}

async function loginToMinute(mc, deviceId) {
  await mc.withRetry('mobilenext_launch_app', { device: deviceId, packageName: MINUTE_PACKAGE });
  await sleep(12_000);

  const deadline = Date.now() + LOGIN_TIMEOUT_MS;
  let attempts = 0;

  while (Date.now() < deadline) {
    const tree = await mc.callJson('mobilenext_list_elements_on_screen', { device: deviceId });
    const labels = collectLabels(tree);

    if (labels.some((l) => /home|activities|available|tareas|grabar|record/i.test(l))) {
      log('login succeeded: on the activities home screen');
      return true;
    }

    const emailField = labels.find((l) => /email|correo|usuario/i.test(l));
    const passField = labels.find((l) => /password|contrase|password/i.test(l));

    if (emailField || passField) {
      attempts++;
      log(`login form detected (attempt ${attempts})`);
      await fillCredentials(mc, deviceId, emailField, passField);
    }
    await sleep(5_000);
  }

  throw new Error(`login did not complete within ${LOGIN_TIMEOUT_MS}ms`);
}

async function fillCredentials(mc, deviceId, emailField, passField) {
  const byLabel = (needle) =>
    mc
      .callJson('mobilenext_click_on_screen_at_coordinates', {
        device: deviceId,
        x: Math.round(emailField.rect.x + emailField.rect.width / 2),
        y: Math.round(emailField.rect.y + emailField.rect.height / 2),
      });

  if (emailField) await byLabel(emailField);
  await sleep(1_000);
  await mc.call('mobilenext_type_keys', {
    device: deviceId,
    text: MINUTE_EMAIL,
    submit: false,
  });

  if (passField) {
    await mc.call('mobilenext_click_on_screen_at_coordinates', {
      device: deviceId,
      x: Math.round(passField.rect.x + passField.rect.width / 2),
      y: Math.round(passField.rect.y + passField.rect.height / 2),
    });
  }
  await sleep(1_000);
  await mc.call('mobilenext_type_keys', {
    device: deviceId,
    text: MINUTE_PASSWORD,
    submit: true,
  });
}

async function scrapeActivities(mc, deviceId) {
  log('scraping activities list');
  const activities = [];
  const seen = new Set();

  const navTargets = [
    'activities', 'available', 'tareas', 'tasks', 'grabar', 'record', 'explore',
  ];

  for (let round = 0; round < 12; round++) {
    const tree = await mc.callJson('mobilenext_list_elements_on_screen', { device: deviceId });
    const labels = collectLabels(tree);

    for (const node of labels) {
      const item = toActivity(node);
      const key = item.external_id ?? item.title;
      if (key && !seen.has(key)) {
        seen.add(key);
        activities.push(item);
      }
    }

    const nav = labels.find((l) => navTargets.some((t) => l.label.toLowerCase() === t));
    if (nav) {
      await mc.call('mobilenext_click_on_screen_at_coordinates', {
        device: deviceId,
        x: Math.round(nav.rect.x + nav.rect.width / 2),
        y: Math.round(nav.rect.y + nav.rect.height / 2),
      });
    } else {
      await mc.call('mobilenext_swipe_on_screen', {
        device: deviceId,
        direction: 'up',
        distance: 0.6,
      });
    }
    await sleep(2_500);

    if (round > 3 && activities.length && !labels.some((l) => /loading|cargando/i.test(l.label))) break;
  }

  log(`scraped ${activities.length} candidate activities`);
  return activities;
}

/** Flatten the a11y tree into {label, rect, type} nodes. */
function collectLabels(tree) {
  const out = [];
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach(walk);
    if (typeof n.label === 'string' && n.label.trim() && n.rect) {
      out.push({ label: n.label, rect: n.rect, type: n.type, identifier: n.identifier });
    }
    for (const v of Object.values(n)) {
      if (v && typeof v === 'object') walk(v);
    }
  };
  walk(tree);
  return out;
}

const HOURS_RE = /(\d+(?:[.,]\d+)?)\s*h(?:oras?|rs?)?\b/i;
const RATE_RE = /\$\s*(\d+(?:[.,]\d+)?)/;
const SLOTS_RE = /(\d+)\s*(?:cupos|slots|available|disponibles)/i;

function toActivity(node) {
  const text = node.label.replace(/\n/g, ' ').trim();
  const hours = HOURS_RE.exec(text);
  const rate = RATE_RE.exec(text);
  const slots = SLOTS_RE.exec(text);

  return {
    external_id: node.identifier ?? null,
    title: text.split(/\s{2,}/)[0].slice(0, 300),
    description: text.slice(0, 2000),
    category: null,
    line: /residencial/i.test(text) ? 'residencial' : /comercial/i.test(text) ? 'comercial' : null,
    status: /closed|closed|cerrad|unavailable/i.test(text) ? 'closed' : 'available',
    modality: null,
    rate_usd: rate ? Number(rate[1].replace(',', '.')) : null,
    estimated_hours: hours ? Number(hours[1].replace(',', '.')) : null,
    available_slots: slots ? Number(slots[1]) : null,
    requirements: {},
    raw: { label: node.label, identifier: node.identifier, type: node.type },
  };
}

// ---------------------------------------------------------------------- main

async function main() {
  const startedAt = Date.now();
  const runDate = new Date().toISOString().slice(0, 10);

  const mc = new MobileNextClient(MOBILENEXT_URL, MOBILENEXT_TOKEN);
  const sb = new Supabase(SUPABASE_URL, SUPABASE_KEY);

  if (!DRY_RUN) {
    await sb.startRun({ run_date: runDate, status: 'running' });
  }

  let device;
  try {
    device = await acquireDevice(mc);
    await waitForOnline(mc, device.id);
    await ensureInstalled(mc, device.id);
    await loginToMinute(mc, device.id);

    const activities = (await scrapeActivities(mc, device.id)).filter(
      (a) => a.title && !/^(minute|home|inicio|settings|ajustes|profile|perfil)$/i.test(a.title),
    );

    if (DRY_RUN) {
      log(JSON.stringify(activities, null, 2));
      return;
    }

    const inserted = await sb.upsertActivities(
      activities.map((a) => ({
        ...a,
        requirements: a.requirements ?? {},
        raw: a.raw ?? {},
        last_seen_at: new Date().toISOString(),
      })),
    );

    const stale = await sb.deactivateStale(runDate);

    await sb.finishRun(runDate, {
      status: 'success',
      finished_at: new Date().toISOString(),
      device_id: device.id,
      device_model: device.model,
      os_version: device.version,
      platform: DEVICE_PLATFORM,
      activities_found: activities.length,
      activities_inserted: inserted?.length ?? activities.length,
      activities_updated: stale?.length ?? 0,
      duration_ms: Date.now() - startedAt,
    });

    log(`done: ${activities.length} activities synced in ${Date.now() - startedAt}ms`);
  } catch (err) {
    log(`FAILED: ${err.message}`);
    if (!DRY_RUN) {
      await sb
        .finishRun(runDate, {
          status: 'failed',
          finished_at: new Date().toISOString(),
          device_id: device?.id ?? null,
          error_message: err.message,
          duration_ms: Date.now() - startedAt,
        })
        .catch((e) => log(`could not record failure: ${e.message}`));
    }
    process.exitCode = 1;
  } finally {
    if (device) {
      try {
        await mc.call('mobilenext_release_device', {
          device: device.id,
          sessionId: device.sessionId,
        });
        log('device released');
      } catch (e) {
        log(`release failed: ${e.message}`);
      }
    }
  }
}

main();