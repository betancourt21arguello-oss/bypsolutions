import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
import { fetch as undiciFetch, ProxyAgent } from 'undici';

export class OnboardingError extends Error {
  constructor(code, message, httpStatus = 400) {
    super(message);
    this.name = 'OnboardingError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

const ALERT_SELECTOR = '[role="alert"], .alert, .form-error, .error-message';

/**
 * Drives the official FieldMotion web flow in an isolated server-side browser
 * for each registration. The end-user browser never contacts FieldMotion.
 *
 * Flow reproduced (validated manually against record.fieldmotion.ai):
 *  1. GET  /login                         -> fill email
 *     POST /login                         -> email + Turnstile token (sends code, sets registration cookie)
 *  2. POST /verify-email                   -> 6-digit code + Turnstile
 *     (new account) -> Create your account page
 *        POST /api/identity/email/location -> country check (device coords vs network IP country)
 *        POST /verify-email                -> agreement accepted, creates account + session cookie
 *     (existing account) -> redirected to /welcome with session cookie
 *  3. POST /api/contributor/team/join-link -> {token: WORKSPACE_TOKEN} adds the contributor to the vendor roster
 */
export class FieldMotionManager {
  constructor(cfg, logger = console) {
    this.cfg = cfg;
    this.log = logger;
    this.browser = null;
    this.sessions = new Map();
    this.sweepTimer = setInterval(() => this._sweep(), 60_000);
    this.sweepTimer.unref?.();
  }

  async _ensureBrowser() {
    if (this.browser && this.browser.isConnected()) return this.browser;
    this.browser = await chromium.launch({
      headless: this.cfg.headless,
      args: [
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--disable-blink-features=AutomationControlled',
        '--disable-features=EncryptedClientHello',
      ],
    });
    return this.browser;
  }

  _newContextOptions() {
    return {
      viewport: { width: 1280, height: 900 },
      ignoreHTTPSErrors: this.cfg.ignoreHttpsErrors,
      permissions: ['geolocation'],
      geolocation: {
        latitude: this.cfg.geo.latitude,
        longitude: this.cfg.geo.longitude,
        accuracy: this.cfg.geo.accuracy,
      },
    };
  }

  /**
   * Starts a registration: sends the email code and keeps the browser context
   * alive waiting for the user to provide the 6-digit code.
   */
  async start({ email, name }) {
    if (this.sessions.size >= this.cfg.maxPending) {
      throw new OnboardingError('busy', 'Hay demasiados registros en curso. Intenta de nuevo en unos minutos.', 503);
    }
    const browser = await this._ensureBrowser();
    const context = await browser.newContext(this._newContextOptions());
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(30_000);
      await this._installProxyRoute(context);
      await this._requestCode(page, email);
      const sessionId = randomUUID();
      const expiresAt = Date.now() + this.cfg.sessionTtlMs;
      this.sessions.set(sessionId, {
        id: sessionId,
        email,
        name: name || '',
        context,
        page,
        stage: 'code',
        attempts: 0,
        busy: false,
        createdAt: Date.now(),
        expiresAt,
      });
      return { sessionId, expiresAt };
    } catch (err) {
      await context.close().catch(() => {});
      throw err;
    }
  }

  async _installProxyRoute(context) {
    if (!this.cfg.proxies.length) return;
    await context.route('**/api/identity/email/location', async (route) => {
      const req = route.request();
      try {
        const headers = req.headers();
        const body = req.postData() || '';
        const result = await this._proxiedLocationRequest(req.url(), headers, body);
        if (!result) {
          await route.abort();
          return;
        }
        await route.fulfill({
          status: result.status,
          headers: { 'content-type': result.contentType || 'application/json' },
          body: result.body,
        });
      } catch {
        await route.abort().catch(() => {});
      }
    });
  }

  async _proxiedLocationRequest(url, headers, body) {
    const cleanHeaders = {};
    for (const [k, v] of Object.entries(headers || {})) {
      if (['host', 'content-length', 'connection', 'accept-encoding'].includes(k.toLowerCase())) continue;
      cleanHeaders[k] = v;
    }
    for (const proxy of this.cfg.proxies) {
      let dispatcher;
      try {
        dispatcher = new ProxyAgent(proxy);
        const res = await undiciFetch(url, {
          method: 'POST',
          headers: cleanHeaders,
          body,
          dispatcher,
          headersTimeout: 20_000,
          bodyTimeout: 20_000,
          signal: AbortSignal.timeout(25_000),
        });
        const text = await res.text();
        const contentType = res.headers.get('content-type') || 'application/json';
        await dispatcher.close().catch(() => {});
        if (res.status === 200) return { status: 200, contentType, body: text };
        const mismatch = (res.status === 403 || res.status === 422) && /country_mismatch/.test(text);
        if (mismatch) continue; // proxy is not in the right country, try the next one
        return { status: res.status, contentType, body: text };
      } catch {
        if (dispatcher) await dispatcher.close().catch(() => {});
      }
    }
    return null;
  }

  async _waitTurnstileToken(page, timeoutMs = 30_000) {
    const started = Date.now();
    let lastClick = 0;
    while (Date.now() - started < timeoutMs) {
      const token = await page
        .evaluate(() => {
          const el = document.querySelector(
            'input[name="cf-turnstile-response"], textarea[name="cf-turnstile-response"]'
          );
          return el ? el.value : '';
        })
        .catch(() => '');
      if (token) return token;

      const rect = await page
        .evaluate(() => {
          const el = document.querySelector('.cf-turnstile');
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { x: r.x, y: r.y, w: r.width, h: r.height };
        })
        .catch(() => null);

      if (rect && rect.w > 50 && rect.h > 30 && Date.now() - lastClick > 3000) {
        const x = rect.x + 24;
        const y = rect.y + rect.h / 2;
        await page.mouse.move(x, y).catch(() => {});
        await page.waitForTimeout(150);
        await page.mouse.click(x, y).catch(() => {});
        lastClick = Date.now();
      }
      await page.waitForTimeout(700);
    }
    return '';
  }

  async _readAlert(page) {
    try {
      const texts = await page.locator(ALERT_SELECTOR).allInnerTexts();
      return texts.map((t) => t.trim()).filter(Boolean).join(' ').trim();
    } catch {
      return '';
    }
  }

  _mapLoginError(text) {
    if (/security check/i.test(text)) {
      return 'No se pudo completar la verificación de seguridad. Intenta de nuevo.';
    }
    if (/try again later|demasiad|too many/i.test(text)) {
      return 'Demasiados intentos seguidos. Espera unos minutos e intenta de nuevo.';
    }
    return 'No se pudo enviar el código. Revisa el correo e intenta de nuevo.';
  }

  async _requestCode(page, email) {
    const origin = this.cfg.fmOrigin;
    await page.goto(`${origin}/login`, { waitUntil: 'load', timeout: 60_000 });
    await page.locator('input[name="email"]').waitFor({ state: 'visible', timeout: 20_000 });
    await page.locator('input[name="email"]').fill(email);
    const token = await this._waitTurnstileToken(page);
    if (!token) {
      throw new OnboardingError('security_check', 'No se pudo completar la verificación de seguridad. Intenta de nuevo.', 502);
    }
    await page.locator('button', { hasText: /Send me a code/i }).first().click();

    const started = Date.now();
    while (Date.now() - started < 25_000) {
      await page.waitForTimeout(600);
      if (page.url().includes('/verify-email')) {
        if (await page.locator('input[name="code"]').count()) return;
      }
      const alert = await this._readAlert(page);
      if (alert) {
        throw new OnboardingError('request_failed', this._mapLoginError(alert), 502);
      }
    }
    throw new OnboardingError('request_timeout', 'No pudimos enviar el código. Intenta de nuevo.', 502);
  }

  async verify(sessionId, code) {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new OnboardingError('session_expired', 'La sesión expiró. Vuelve a empezar.', 410);
    }
    if (Date.now() > session.expiresAt) {
      await this._closeSession(sessionId);
      throw new OnboardingError('session_expired', 'La sesión expiró. Vuelve a empezar.', 410);
    }
    if (session.busy) {
      throw new OnboardingError('busy', 'Ya hay una verificación en curso. Espera un momento.', 409);
    }
    session.busy = true;
    try {
      session.attempts += 1;
      if (session.attempts > 6) {
        await this._closeSession(sessionId);
        throw new OnboardingError('too_many_attempts', 'Demasiados intentos con el código. Vuelve a empezar.', 429);
      }
      const page = session.page;

      await page.locator('input[name="code"]').fill(String(code));
      const token = await this._waitTurnstileToken(page);
      if (!token) {
        throw new OnboardingError('security_check', 'No se pudo completar la verificación de seguridad. Intenta de nuevo.', 502);
      }
      await page.locator('button', { hasText: /^Continue$/i }).first().click();

      let outcome = null;
      const started = Date.now();
      while (Date.now() - started < 30_000) {
        await page.waitForTimeout(600);
        const url = page.url();
        const hasAgreement = await page.locator('input[name="agreement"]').count();
        const hasCodeInput = await page.locator('input[name="code"]').count();
        if (url.includes('/welcome')) {
          outcome = 'signed_in';
          break;
        }
        if (hasAgreement && !hasCodeInput) {
          outcome = 'create_account';
          break;
        }
        if (hasCodeInput) {
          const alert = await this._readAlert(page);
          if (alert && !/Checking/i.test(alert)) {
            return {
              ok: false,
              code: 'invalid_code',
              message: 'Código incorrecto o expirado. Revisa tu correo e intenta de nuevo.',
            };
          }
        }
      }
      if (!outcome) {
        throw new OnboardingError('verify_timeout', 'No pudimos verificar el código. Intenta de nuevo.', 502);
      }

      if (outcome === 'create_account') {
        // New account: FieldMotion still needs the country check and consent.
        // Keep the browser context open and let the frontend ask the user for
        // their location, then call completeLocation().
        session.stage = 'awaiting_location';
        return { ok: true, next: 'location', email: session.email };
      }

      await this._ensureSignedIn(page);
      const joined = await this._joinTeam(page);

      const result = {
        ok: true,
        done: true,
        email: session.email,
        name: session.name,
        vendorId: joined.vendorId,
        teamName: joined.teamName,
      };
      await this._closeSession(sessionId);
      return result;
    } finally {
      session.busy = false;
    }
  }

  /**
   * Finishes a new-account registration with the location supplied by the
   * user's browser (or the configured Venezuela fallback): verifies country,
   * accepts consent, logs in and joins the workspace roster. Stops there:
   * the browser context is closed so FieldMotion's welcome/wallet/headstrap
   * steps are never shown.
   */
  async completeLocation(sessionId, coords = {}) {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new OnboardingError('session_expired', 'La sesión expiró. Vuelve a empezar.', 410);
    }
    if (Date.now() > session.expiresAt) {
      await this._closeSession(sessionId);
      throw new OnboardingError('session_expired', 'La sesión expiró. Vuelve a empezar.', 410);
    }
    if (session.stage !== 'awaiting_location') {
      throw new OnboardingError('invalid_state', 'La verificación del código aún no está lista.', 409);
    }
    if (session.busy) {
      throw new OnboardingError('busy', 'Ya hay una verificación en curso. Espera un momento.', 409);
    }
    session.busy = true;
    try {
      const page = session.page;
      const latitude = Number.isFinite(Number(coords.latitude))
        ? Number(coords.latitude)
        : this.cfg.geo.latitude;
      const longitude = Number.isFinite(Number(coords.longitude))
        ? Number(coords.longitude)
        : this.cfg.geo.longitude;
      const accuracy = Number.isFinite(Number(coords.accuracy))
        ? Number(coords.accuracy)
        : this.cfg.geo.accuracy;

      await this._submitLocation(session, page, { latitude, longitude, accuracy });
      await this._acceptConsent(page);
      await this._ensureSignedIn(page);
      const joined = await this._joinTeam(page);

      const result = {
        ok: true,
        done: true,
        email: session.email,
        name: session.name,
        vendorId: joined.vendorId,
        teamName: joined.teamName,
      };
      await this._closeSession(sessionId);
      return result;
    } finally {
      session.busy = false;
    }
  }

  async _submitLocation(session, page, { latitude, longitude, accuracy }) {
    const loc = await page.evaluate(
      async ({ latitude: lat, longitude: lon, accuracy: acc }) => {
        try {
          const r = await fetch('/api/identity/email/location', {
            method: 'POST',
            credentials: 'same-origin',
            body: new URLSearchParams({
              latitude: String(lat),
              longitude: String(lon),
              accuracy: String(acc),
            }),
          });
          let body = null;
          try {
            body = await r.json();
          } catch {
            body = null;
          }
          return { status: r.status, body };
        } catch (e) {
          return { status: 0, body: null };
        }
      },
      { latitude, longitude, accuracy }
    );

    if (loc.status !== 200) {
      if (loc.status === 410) {
        await this._closeSession(session.id);
        throw new OnboardingError('session_expired', 'La sesión expiró. Vuelve a empezar.', 410);
      }
      const reason =
        loc.status === 403 || loc.status === 422
          ? 'No se pudo verificar el país (la ubicación no coincide con la red del servidor).'
          : 'No se pudo verificar la ubicación. Intenta de nuevo.';
      this.log.warn?.('[fieldmotion] country verification failed', loc);
      throw new OnboardingError('country_verification_failed', reason, 502);
    }
  }

  async _acceptConsent(page) {
    // Reload the create-account page: it now renders the verified country and
    // enables the consent submit button once the checkbox is checked.
    await page.goto(`${this.cfg.fmOrigin}/verify-email`, { waitUntil: 'load', timeout: 60_000 });
    await page.locator('input[name="agreement"]').waitFor({ state: 'visible', timeout: 20_000 });
    await page.locator('input[name="agreement"]').check();
    await page
      .waitForFunction(
        () => {
          const b = document.querySelector('button[type="submit"]');
          return !!b && !b.disabled;
        },
        null,
        { timeout: 10_000 }
      )
      .catch(() => {});

    const submit = page.locator('button[type="submit"]').first();
    if (await submit.isDisabled().catch(() => true)) {
      throw new OnboardingError('consent_failed', 'No se pudo completar el consentimiento. Intenta de nuevo.', 502);
    }
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 30_000 }).catch(() => null),
      submit.click(),
    ]);
    await page.waitForTimeout(1500);
  }

  async _ensureSignedIn(page) {
    if (!page.url().startsWith(this.cfg.fmOrigin)) {
      await page.goto(`${this.cfg.fmOrigin}/`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    }
    const boot = await page
      .evaluate(async () => {
        try {
          const r = await fetch('/api/contributor/bootstrap', { credentials: 'same-origin' });
          const body = await r.json().catch(() => null);
          return { status: r.status, user: body && body.user ? body.user.email : null };
        } catch {
          return { status: 0, user: null };
        }
      })
      .catch(() => ({ status: 0, user: null }));
    if (!boot.user) {
      throw new OnboardingError('session_failed', 'No se pudo completar el registro. Intenta de nuevo.', 502);
    }
    return boot;
  }

  async _joinTeam(page) {
    const token = this.cfg.workspaceToken;
    const res = await page.evaluate(async (t) => {
      try {
        const r = await fetch('/api/contributor/team/join-link', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: t }),
        });
        let body = null;
        try {
          body = await r.json();
        } catch {
          body = null;
        }
        return { status: r.status, body };
      } catch {
        return { status: 0, body: null };
      }
    }, token);

    if (res.status !== 200 || !res.body || !res.body.vendorId) {
      this.log.error?.('[fieldmotion] join-link failed', res);
      throw new OnboardingError('join_failed', 'No se pudo agregar el registro al roster. Intenta de nuevo.', 502);
    }

    let teamName = null;
    try {
      const teams = await page.evaluate(async () => {
        const r = await fetch('/api/contributor/team/bootstrap', { credentials: 'same-origin' });
        return r.ok ? await r.json() : null;
      });
      if (teams && Array.isArray(teams.teams)) {
        const t = teams.teams.find((x) => x && x.id === res.body.vendorId);
        if (t) teamName = t.team_name || t.name || null;
      }
    } catch {
      /* optional */
    }
    return { vendorId: res.body.vendorId, teamName };
  }

  async _closeSession(sessionId) {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    this.sessions.delete(sessionId);
    await session.context.close().catch(() => {});
  }

  _sweep() {
    const now = Date.now();
    for (const [id, s] of this.sessions) {
      if (now > s.expiresAt && !s.busy) this._closeSession(id).catch(() => {});
    }
  }

  async shutdown() {
    clearInterval(this.sweepTimer);
    for (const id of [...this.sessions.keys()]) await this._closeSession(id);
    if (this.browser) await this.browser.close().catch(() => {});
  }
}
