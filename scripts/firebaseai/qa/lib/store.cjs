'use strict';

/**
 * Persistencia en Supabase (service_role) para el scraper/portal QA de Minute.
 *
 * Idempotencia: `dedupe_key` (video:<uploadId> | session:<sessionId>) en videos y
 * sesiones; `email` unico en cuentas. Repetir el scrape actualiza, no duplica.
 */

const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const { ROOT, env } = require('./config.cjs');

const TABLES = {
  runs: 'minute_qa_runs',
  accounts: 'minute_qa_accounts',
  sessions: 'minute_qa_sessions',
  videos: 'minute_qa_videos',
};

function createStore() {
  const e = env();
  const url = e.SUPABASE_URL || e.VITE_SUPABASE_URL || e.NEXT_PUBLIC_SUPABASE_URL;
  const key = e.SUPABASE_SERVICE_ROLE_KEY || e.SUPABASE_SECRET_KEY;
  if (!url) throw new Error('Falta SUPABASE_URL (revisa .env)');
  if (!key) throw new Error('Falta SUPABASE_SERVICE_ROLE_KEY / SUPABASE_SECRET_KEY');
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return new Store(sb);
}

class Store {
  constructor(sb) {
    this.sb = sb;
  }

  /** Upsert por lotes con reintentos (PostgREST a veces se atraganta con 500 filas). */
  async upsert(table, rows, onConflict) {
    if (!rows || !rows.length) return { ok: true, count: 0 };
    const CHUNK = 200;
    let done = 0;
    for (let i = 0; i < rows.length; i += CHUNK) {
      const chunk = rows.slice(i, i + CHUNK);
      let lastErr = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        const { error } = await this.sb
          .from(table)
          .upsert(chunk, { onConflict: onConflict, ignoreDuplicates: false });
        if (!error) { lastErr = null; break; }
        lastErr = error;
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1) + Math.random() * 500));
      }
      if (lastErr) return { ok: false, count: done, error: lastErr.message };
      done += chunk.length;
    }
    return { ok: true, count: done };
  }

  saveRun(run) {
    return this.upsert(TABLES.runs, [run], 'run_id');
  }

  saveAccounts(rows) {
    return this.upsert(TABLES.accounts, rows, 'email');
  }

  saveSessions(rows) {
    return this.upsert(TABLES.sessions, rows, 'dedupe_key');
  }

  saveVideos(rows) {
    return this.upsert(TABLES.videos, rows, 'dedupe_key');
  }

  async listAccounts() {
    const { data, error } = await this.sb.from(TABLES.accounts).select('*').order('email');
    if (error) throw new Error(error.message);
    return data || [];
  }

  async listVideos(query = {}) {
    let q = this.sb.from(TABLES.videos).select('*').order('recorded_at', { ascending: false }).limit(2000);
    if (query.email) q = q.eq('user_email', query.email);
    if (query.approval) q = q.eq('approval', query.approval);
    if (query.flagged === 'true') q = q.eq('flagged', true);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return data || [];
  }

  async listSessions(query = {}) {
    let q = this.sb.from(TABLES.sessions).select('*').order('recorded_at', { ascending: false }).limit(2000);
    if (query.email) q = q.eq('user_email', query.email);
    if (query.approval) q = q.eq('approval', query.approval);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return data || [];
  }

  async stats() {
    const [videos, sessions, accounts, runs] = await Promise.all([
      this.sb.from(TABLES.videos).select('id,approval,flagged,user_email,video_date', { count: 'exact' }),
      this.sb.from(TABLES.sessions).select('id,approval,flagged,user_email,session_date', { count: 'exact' }),
      this.sb.from(TABLES.accounts).select('id,email,last_status', { count: 'exact' }),
      this.sb.from(TABLES.runs).select('*', { count: 'exact' }).order('started_at', { ascending: false }).limit(1),
    ]);
    const vs = videos.data || [];
    const ss = sessions.data || [];
    return {
      videos: videos.count || 0,
      sessions: sessions.count || 0,
      accounts: accounts.count || 0,
      approved: vs.filter((v) => v.approval === 'approved').length,
      rejected: vs.filter((v) => v.approval === 'rejected').length,
      flaggedSessions: ss.filter((s) => s.flagged).length,
      users: [...new Set(vs.map((v) => v.user_email))].length,
      lastRun: (runs.data || [])[0] || null,
      accountStatuses: accounts.data || [],
    };
  }
}

module.exports = { createStore, Store, TABLES };
