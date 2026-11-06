#!/usr/bin/env node
'use strict';

/**
 * Runner multi-cuenta del scraper QA de Minute (linea de comandos).
 *
 *   node scripts/firebaseai/qa/run.cjs --file=accounts.csv
 *   node scripts/firebaseai/qa/run.cjs --from=supabase --workers=3
 *   node scripts/firebaseai/qa/run.cjs --file=accounts.csv --mode=quick --dry-run
 *
 * Opciones:
 *   --file=RUTA        lista JSON/CSV de cuentas
 *   --from=supabase    tomar la lista de la tabla minute_qa_accounts
 *   --mode=full|quick  full = detalle de cada upload; quick = solo sesion (50% menos requests)
 *   --workers=N        cuentas en paralelo (default 1; 2-3 es lo recomendado)
 *   --limit=N          maximo de cuentas a procesar
 *   --max-sessions=N   maximo de sesiones por cuenta
 *   --start-date=YYYY-MM-DD
 *   --end-date=YYYY-MM-DD
 *   --dry-run          no escribe en Supabase
 *   --no-admin         no intentar los endpoints de admin
 *   --no-save-passwords  no guardar la clave de la cuenta en Supabase
 *   --report=RUTA      donde escribir el informe JSON
 */

const fs = require('fs');
const path = require('path');
const { scrapeAccounts } = require('./lib/runner.cjs');
const { createStore } = require('./lib/store.cjs');
const { loadFromFile, loadFromStore } = require('./lib/accounts.cjs');
const { PACING, API_HOST, APP_VERSION } = require('./lib/config.cjs');

const DIR = __dirname;
const argv = process.argv.slice(2);
const argVal = (n, d) => {
  const hit = argv.find((a) => a.startsWith('--' + n + '='));
  return hit ? hit.split('=').slice(1).join('=') : d;
};
const has = (n) => argv.includes('--' + n);

const MODE = argVal('mode', 'full');
const WORKERS = Math.max(1, Number(argVal('workers', '1')));
const LIMIT = Number(argVal('limit', '0')) || 0;
const MAX_SESSIONS = Number(argVal('max-sessions', '0')) || 0;
const START_DATE = argVal('start-date', '') || undefined;
const END_DATE = argVal('end-date', '') || undefined;
const DRY = has('dry-run');
const INCLUDE_ADMIN = !has('no-admin');
const REPORT = argVal('report', path.join(DIR, 'last-run.json'));

function log(msg) {
  const line = '[' + new Date().toISOString() + '] ' + msg;
  console.log(line);
  try {
    fs.appendFileSync(path.join(DIR, 'scraper.log'), line + '\n', 'utf8');
  } catch (_) { /* el log no debe tumbar la corrida */ }
}

async function main() {
  log('=== minute-qa ===');
  log('   api=' + API_HOST + ' app=' + APP_VERSION + ' mode=' + MODE +
    ' workers=' + WORKERS + ' pace=' + PACING.minIntervalMs + '+' + PACING.jitterMs + 'ms');

  let accounts = [];
  let source = 'manual';
  const from = argVal('from', '');
  if (from === 'supabase' || !argVal('file', '')) {
    const store0 = createStore();
    accounts = await loadFromStore(store0);
    source = 'supabase';
  }
  if (argVal('file', '')) {
    accounts = loadFromFile(argVal('file', ''));
    source = 'file';
  }
  if (LIMIT) accounts = accounts.slice(0, LIMIT);
  if (!accounts.length) {
    log('No hay cuentas. Usa --file=accounts.csv o --from=supabase.');
    process.exitCode = 1;
    return;
  }
  log('   ' + accounts.length + ' cuentas (fuente: ' + source + ')');

  const store = DRY ? null : createStore();
  const out = await scrapeAccounts({
    accounts, store, source, mode: MODE, workers: WORKERS,
    maxSessions: MAX_SESSIONS || undefined,
    startDate: START_DATE, endDate: END_DATE,
    includeAdmin: INCLUDE_ADMIN,
    persistPasswords: !has('no-save-passwords'),
    log: (m) => log(m),
  });

  fs.writeFileSync(REPORT, JSON.stringify(out, null, 2), 'utf8');
  const t = out.totals;
  log('fin. ok=' + t.accounts_ok + ' fallidas=' + t.accounts_failed +
    ' videos=' + t.videos_total + ' marcados=' + t.flagged_total +
    ' requests=' + t.requests_total + ' en ' + Math.round(t.duration_ms / 1000) + 's');
  log('informe: ' + REPORT);
}

main().catch((e) => {
  log('FATAL: ' + (e && e.stack ? e.stack : e));
  process.exit(1);
});
