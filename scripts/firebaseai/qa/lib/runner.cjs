'use strict';

/**
 * Orquestador de la corrida: procesa una lista de cuentas y persiste el
 * resultado. Lo usan el CLI (run.cjs) y el portal web (server.cjs).
 *
 * El ritmo es global (un solo Pacer para toda la corrida) aunque haya varias
 * cuentas en paralelo: asi el trazo hacia Minute se parece al de un usuario
 * real, no a N clientes disparando a la vez.
 */

const { MinuteClient, Pacer } = require('./minute-client.cjs');
const { collectAccount } = require('./collector.cjs');
const { PACING } = require('./config.cjs');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Pausa cuando Firebase responde que limita la IP (anti-abuso). */
const RATE_LIMIT_PAUSE_MS = Number(process.env.MINUTE_QA_RATE_LIMIT_PAUSE_MS || 90000);

/**
 * @param {object} opts
 * @param {Array<{email:string,password:string,label?:string}>} opts.accounts
 * @param {object|null} opts.store            cliente de Supabase (null = no persistir)
 * @param {string} [opts.mode]                'full' | 'quick'
 * @param {number} [opts.workers]             cuentas en paralelo
 * @param {number} [opts.maxSessions]
 * @param {string} [opts.startDate]
 * @param {string} [opts.endDate]
 * @param {boolean} [opts.includeAdmin]
 * @param {function} [opts.log]
 * @param {function} [opts.onEvent]           callback de progreso
 * @param {Pacer}   [opts.pacer]
 */
async function scrapeAccounts(opts) {
  const accounts = opts.accounts || [];
  const mode = opts.mode || 'full';
  const workers = Math.max(1, Math.min(Number(opts.workers || 1), 8));
  const log = opts.log || (() => {});
  const onEvent = opts.onEvent || (() => {});
  const store = opts.store || null;
  const pacer = opts.pacer || new Pacer(PACING);

  const startedAt = new Date();
  const runId = 'run_' + startedAt.toISOString().replace(/[:.]/g, '-');

  const totals = {
    run_id: runId,
    started_at: startedAt.toISOString(),
    source: opts.source || 'manual',
    mode,
    accounts_total: accounts.length,
    accounts_ok: 0,
    accounts_failed: 0,
    sessions_total: 0,
    videos_total: 0,
    flagged_total: 0,
    approved_total: 0,
    requests_total: 0,
    status: 'running',
  };
  if (store) await store.saveRun(totals);

  const report = [];
  let cursor = 0;

  const processOne = async (account) => {
    const client = new MinuteClient({
      email: account.email,
      password: account.password,
      pacer,
      log,
    });
    const entry = { email: account.email, ok: false, error: null, summary: null, videos: [], sessions: [] };
    const auth = await client.login();
    if (!auth.ok) {
      entry.error = auth.error;
      entry.status = auth.disabled ? 'disabled' : 'login_failed';
      entry.rateLimited = !!auth.rateLimited;
      log('   LOGIN FALLIDO ' + account.email + ': ' + auth.error);
      if (auth.rateLimited) {
        // Firebase esta limitando esta IP: no se insiste. Pausa larga y se
        // avisa, para no parecer un intento de fuerza bruta.
        log('   ! Firebase limita esta IP. Pausa de ' + Math.round(RATE_LIMIT_PAUSE_MS / 1000) + 's.');
        await sleep(RATE_LIMIT_PAUSE_MS);
      }
      if (store) {
        await store.saveAccounts([{
          email: account.email.toLowerCase(),
          password: opts.persistPasswords === false ? undefined : (account.password || null),
          label: account.label || null,
          last_run_id: runId,
          last_status: entry.status,
          last_error: auth.error,
          last_login_at: new Date().toISOString(),
        }]);
      }
      return entry;
    }

    const res = await collectAccount(client, {
      mode,
      maxSessions: opts.maxSessions || undefined,
      startDate: opts.startDate,
      endDate: opts.endDate,
      includeAdmin: opts.includeAdmin !== false,
      log,
    });
    entry.ok = res.ok;
    entry.email = res.email;
    entry.uid = res.uid;
    entry.resourceKey = res.resourceKey;
    entry.status = res.ok ? (res.accountDisabled ? 'disabled' : 'ok') : 'error';
    entry.error = res.ok ? null : res.error;
    entry.summary = res.summary;
    entry.warnings = res.warnings;
    entry.orgs = (res.orgs || []).map((o) => ({
      name: o.name, role: o.role, tasks: o.tasks.length,
      users: o.users.length, report: o.report.length,
      quota: o.quota || null,
    }));
    entry.sessions = res.sessions;
    entry.videos = res.videos;

    for (const w of res.warnings || []) log('   ! ' + w);
    if (res.summary) {
      log('   OK ' + res.email + ': ' + res.summary.sessions + ' sesiones, ' +
        res.summary.videos + ' videos, ' + res.summary.flaggedVideos + ' marcados, ' +
        res.summary.minutes + ' min, ' + res.summary.requests + ' requests');
    }

    if (store) {
      const stamped = {
        run_id: runId,
        user_email: res.email,
        user_label: account.label || null,
        user_uid: res.uid,
        user_resource_key: res.resourceKey,
      };
      const sRes = await store.saveSessions(res.sessions.map((s) => ({ ...s, ...stamped })));
      const vRes = await store.saveVideos(res.videos.map((v) => ({ ...v, ...stamped })));
      if (!sRes.ok) log('   ! Supabase sessions: ' + sRes.error);
      if (!vRes.ok) log('   ! Supabase videos: ' + vRes.error);
      await store.saveAccounts([{
        email: res.email.toLowerCase(),
        password: opts.persistPasswords === false ? undefined : (account.password || null),
        label: account.label || null,
        last_run_id: runId,
        last_status: entry.status,
        last_error: res.ok ? null : res.error,
        last_login_at: new Date().toISOString(),
        last_seen_at: new Date().toISOString(),
        user_uid: res.uid,
        user_resource_key: res.resourceKey,
        sessions_count: res.sessions.length,
        videos_count: res.videos.length,
        flagged_count: res.summary ? res.summary.flaggedVideos : 0,
        minutes_total: res.summary ? res.summary.minutes : 0,
      }]);
    }
    return entry;
  };

  const worker = async () => {
    for (;;) {
      const i = cursor++;
      if (i >= accounts.length) return;
      const account = accounts[i];
      const index = i + 1;
      log('-> [' + index + '/' + accounts.length + '] ' + account.email);
      onEvent({ type: 'account-start', index, total: accounts.length, email: account.email });
      let entry;
      try {
        entry = await processOne(account);
      } catch (e) {
        entry = { email: account.email, ok: false, error: e.message, status: 'error' };
        log('   ERROR: ' + (e && e.stack ? e.stack : e));
      }
      report.push(entry);
      if (entry.ok) totals.accounts_ok++; else totals.accounts_failed++;
      if (entry.summary) {
        totals.sessions_total += entry.summary.sessions;
        totals.videos_total += entry.summary.videos;
        totals.flagged_total += entry.summary.flaggedVideos;
        totals.approved_total += entry.summary.videos - entry.summary.flaggedVideos;
        totals.requests_total += entry.summary.requests;
      }
      if (store) await store.saveRun(totals);
      onEvent({
        type: 'account-done', index, total: accounts.length,
        email: entry.email || account.email,
        ok: entry.ok, error: entry.error, summary: entry.summary,
      });
      // Respiro entre cuentas: no encadenar logins seguidos.
      await sleep(2000 + Math.random() * 3000);
    }
  };

  const pool = [];
  for (let i = 0; i < Math.min(workers, accounts.length); i++) pool.push(worker());
  await Promise.all(pool);

  const finishedAt = new Date();
  totals.finished_at = finishedAt.toISOString();
  totals.duration_ms = finishedAt - startedAt;
  totals.status = 'done';
  if (store) await store.saveRun(totals);

  return { runId, totals, report, startedAt, finishedAt, pacing: pacer.stats };
}

module.exports = { scrapeAccounts };
