'use strict';

/**
 * Cliente de la API de Minute + Firebase Authentication.
 *
 * Decisiones (salen del APK 1.29.0 y de la spec del repo):
 *  - Login con `identitytoolkit.googleapis.com/v1/accounts:signInWithPassword`
 *    usando la API key web del proyecto, igual que la app.
 *  - `idToken` como `Authorization: Bearer` contra el backend de Minute.
 *  - La app manda `X-App-Version`; el cliente lo replica.
 *  - El `idToken` dura 1 h: se refresca con `securetoken.googleapis.com/v1/token`
 *    en vez de volver a hacer login (un login por sesion, no uno por request).
 *
 * Ritmo y reintentos:
 *  - `Pacer` global: separacion minima entre peticiones + dispersion aleatoria.
 *  - 429 -> se respeta `Retry-After`; 5xx -> backoff exponencial con jitter.
 *  - 401 -> se refresca el token una vez y se reintenta.
 */

const {
  IDENTITY_HOST, SECURE_TOKEN_HOST, API_HOST, APP_VERSION, DEFAULT_API_KEY,
  PACING, TIMEZONE,
} = require('./config.cjs');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const jitter = (base, spread) => base + Math.random() * spread;

/** Semforo simple con limite de concurrencia + separacion minima entre lanzamientos. */
class Pacer {
  constructor(opts = {}) {
    const p = { ...PACING, ...opts };
    this.minIntervalMs = p.minIntervalMs;
    this.jitterMs = p.jitterMs;
    this.maxConcurrent = p.maxConcurrent;
    this.nextAt = 0;
    this.inFlight = 0;
    this.queue = [];
    this.stats = { waits: 0, waitedMs: 0 };
  }

  acquire() {
    if (this.inFlight < this.maxConcurrent) {
      this.inFlight++;
      return Promise.resolve();
    }
    return new Promise((resolve) => this.queue.push(resolve));
  }

  release() {
    const next = this.queue.shift();
    if (next) next();
    else this.inFlight--;
  }

  /** Espera el turno de la proxima peticion (espacio entre peticiones). */
  async wait() {
    const now = Date.now();
    const target = Math.max(now, this.nextAt);
    const extra = Math.random() * this.jitterMs;
    this.nextAt = target + this.minIntervalMs + extra;
    const wait = target - now;
    if (wait > 0) {
      this.stats.waits++;
      this.stats.waitedMs += wait;
      await sleep(wait);
    }
  }

  async run(fn) {
    await this.acquire();
    try {
      await this.wait();
      return await fn();
    } finally {
      this.release();
    }
  }
}

/** Pacer compartido por todas las cuentas de una corrida. */
const globalPacer = new Pacer();

function buildQuery(query) {
  if (!query) return '';
  const parts = [];
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === '') continue;
    parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(v)));
  }
  return parts.length ? '?' + parts.join('&') : '';
}

class MinuteClient {
  /**
   * @param {object} opts
   * @param {string} opts.email
   * @param {string} opts.password
   * @param {string} [opts.apiKey]
   * @param {Pacer}  [opts.pacer]
   * @param {function} [opts.log]
   * @param {string[]} [opts.domainVariants] dominios alternativos a probar (mismo local, otra org)
   */
  constructor(opts) {
    this.email = opts.email;
    this.password = opts.password;
    this.apiKey = opts.apiKey || DEFAULT_API_KEY;
    this.pacer = opts.pacer || globalPacer;
    this.log = opts.log || (() => {});
    this.domainVariants = opts.domainVariants || null;

    this.idToken = null;
    this.refreshToken = null;
    this.uid = null;
    this.expiresAt = 0;
    this.loggedEmail = null;
    this.requests = 0;
    this.loginAttempts = [];
    this.rateLimited = false;
  }

  /**
   * Dominios a probar: el propio y, opcionalmente, alias de la misma org.
   *
   * `maxVariants` limita cuantos alias se prueban: 200 cuentas con clave
   * equivocada producirian 200-800 intentos de login seguidos desde la misma
   * IP, que es exactamente la forma que activa el anti-abuso de Firebase.
   */
  variants() {
    if (this.domainVariants) return this.domainVariants;
    const local = this.email.split('@')[0];
    const domain = this.email.split('@')[1] || '';
    const out = [this.email];
    if (process.env.MINUTE_QA_DOMAIN_VARIANTS === '0') return out;
    const maxVariants = Number(process.env.MINUTE_QA_MAX_LOGIN_VARIANTS || 2);
    for (const d of ['empowerlinkbpo.com', 'empowerlinkbpo.net', 'empowerlinkbpo.co']) {
      if (out.length > maxVariants) break;
      if (d && d !== domain) out.push(local + '@' + d);
    }
    return [...new Set(out)];
  }

  async login() {
    const tried = [];
    const candidates = this.variants();
    for (let i = 0; i < candidates.length; i++) {
      const candidate = candidates[i];
      if (i > 0) {
        // Pausa entre alias: los intentos de login no van en rafaga.
        await sleep(1500 + Math.random() * 2500);
      }
      await this.pacer.wait();
      this.requests++;
      let res, json = null;
      try {
        res = await fetch(IDENTITY_HOST + '/v1/accounts:signInWithPassword?key=' + this.apiKey, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: candidate, password: this.password, returnSecureToken: true }),
          signal: AbortSignal.timeout(PACING.timeoutMs),
        });
        json = await res.json().catch(() => null);
      } catch (e) {
        tried.push(candidate + ': ' + e.message);
        continue;
      }
      if (json && json.idToken) {
        this.idToken = json.idToken;
        this.refreshToken = json.refreshToken || null;
        this.uid = json.localId || null;
        this.expiresAt = Date.now() + (Number(json.expiresIn) || 3600) * 1000 - 60000;
        this.loggedEmail = candidate;
        this.loginAttempts = tried;
        if (candidate !== this.email) {
          this.log('   login con ' + candidate + ' (alias del dominio de ' + this.email + ')');
        }
        return { ok: true, email: candidate, uid: this.uid };
      }
      const msg = (json && json.error && json.error.message) || ('HTTP ' + res.status);
      tried.push(candidate + ': ' + msg);
      if (/DISABLED|disabled/i.test(msg)) {
        this.loginAttempts = tried;
        return { ok: false, error: msg, disabled: true, tried };
      }
      // Firebase bloquea la IP cuando ve muchos intentos fallidos. Se avisa para
      // que el orquestador haga una pausa larga en vez de seguir insistiendo.
      if (/TOO_MANY_ATTEMPTS|BLOCKING_FUNCTION|IP_BLOCK|UNBLOCKABLE|too many/i.test(msg)) {
        this.loginAttempts = tried;
        this.rateLimited = true;
        return { ok: false, error: msg, rateLimited: true, tried };
      }
    }
    this.loginAttempts = tried;
    return { ok: false, error: tried.join(' | '), tried };
  }

  async refresh() {
    if (!this.refreshToken) return false;
    await this.pacer.wait();
    this.requests++;
    try {
      const res = await fetch(SECURE_TOKEN_HOST + '/v1/token?key=' + this.apiKey, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ grant_type: 'refresh_token', refresh_token: this.refreshToken }),
        signal: AbortSignal.timeout(PACING.timeoutMs),
      });
      const json = await res.json().catch(() => null);
      if (json && json.id_token) {
        this.idToken = json.id_token;
        this.expiresAt = Date.now() + (Number(json.expires_in) || 3600) * 1000 - 60000;
        return true;
      }
    } catch (_) { /* se reintenta con el token viejo */ }
    return false;
  }

  headers() {
    return {
      Authorization: 'Bearer ' + this.idToken,
      Accept: 'application/json',
      'X-App-Version': APP_VERSION,
      'User-Agent': 'Minute/' + APP_VERSION + ' (Android 13; okhttp/4.9.2)',
    };
  }

  /**
   * Peticion HTTP con reintentos.
   * @returns {{status:number, ok:boolean, data:any, error:string|null}}
   */
  async request(pathname, options = {}) {
    const method = options.method || 'GET';
    const query = buildQuery(options.query);
    const url = API_HOST + pathname + query;
    let attempt = 0;
    let refreshed = false;

    for (;;) {
      attempt++;
      let res, text = null, data = null;
      try {
        res = await this.pacer.run(() => {
          this.requests++;
          return fetch(url, {
            method,
            headers: { ...this.headers(), ...(options.headers || {}) },
            body: options.body ? JSON.stringify(options.body) : undefined,
            signal: AbortSignal.timeout(PACING.timeoutMs),
          });
        });
        text = await res.text();
        try { data = text ? JSON.parse(text) : null; } catch { data = text; }
      } catch (e) {
        if (attempt <= 3) {
          await sleep(Math.min(8000, 400 * Math.pow(2, attempt)) * (0.6 + Math.random()));
          continue;
        }
        return { status: 0, ok: false, data: null, error: 'network: ' + e.message };
      }

      if (res.ok) {
        return { status: res.status, ok: true, data, error: null };
      }

      // 401: el idToken caduco -> refrescar una vez y reintentar.
      if (res.status === 401 && !refreshed) {
        refreshed = true;
        if (await this.refresh()) continue;
      }

      // 429: el backend pide bajar el ritmo -> se respeta Retry-After.
      if (res.status === 429) {
        const ra = Number(res.headers.get('retry-after') || 0) * 1000;
        const wait = ra || Math.min(60000, 2000 * Math.pow(2, attempt)) * (0.7 + Math.random());
        this.log('   429 en ' + pathname + ', espero ' + Math.round(wait / 1000) + 's');
        await sleep(wait);
        if (attempt <= 6) continue;
      }

      // 5xx: backoff exponencial.
      if (res.status >= 500 && attempt <= 4) {
        await sleep(Math.min(15000, 600 * Math.pow(2, attempt)) * (0.6 + Math.random()));
        continue;
      }

      const detail = (data && (data.detail || data.message)) || (typeof data === 'string' ? data.slice(0, 300) : null);
      return {
        status: res.status,
        ok: false,
        data,
        error: 'HTTP ' + res.status + (detail ? ': ' + detail : ''),
      };
    }
  }

  get(pathname, query) { return this.request(pathname, { query }); }
}

/** Fecha YYYY-MM-DD (America/Caracas) de un instante. */
function dayKey(dateLike) {
  const d = dateLike ? new Date(dateLike) : new Date();
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(d);
}

module.exports = { MinuteClient, Pacer, globalPacer, dayKey, sleep };
