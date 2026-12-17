import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './lib/config.js';
import { Store } from './lib/store.js';
import { FieldMotionManager, OnboardingError } from './lib/fieldmotion.js';

const app = express();
app.disable('x-powered-by');
if (config.trustProxy) app.set('trust proxy', config.trustProxy);

const store = new Store(config.dataFile);
const manager = new FieldMotionManager(config);

const VIEWS_DIR = path.join(config.root, 'views');
const PUBLIC_DIR = path.join(config.root, 'public');

const ASSETS = {
  'onboarding.css': { file: 'onboarding.css', type: 'text/css; charset=utf-8' },
  'onboarding.js': { file: 'onboarding.js', type: 'text/javascript; charset=utf-8' },
  'admin.css': { file: 'admin.css', type: 'text/css; charset=utf-8' },
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

// Security + privacy headers. The browser only ever talks to this origin:
// no third-party scripts, pixels, fonts, or cookies from us.
app.use((req, res, next) => {
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
  );
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), microphone=(), payment=(), interest-cohort=()');
  res.setHeader('Cache-Control', 'no-store');
  next();
});

app.use(express.json({ limit: '16kb' }));

// --- Simple in-memory rate limiting (per IP, per action) --------------------
const buckets = new Map();
function rateLimit(kind, max) {
  return (req, res, next) => {
    const key = `${req.ip || 'unknown'}:${kind}`;
    const now = Date.now();
    const list = (buckets.get(key) || []).filter((t) => now - t < config.rate.windowMs);
    if (list.length >= max) {
      return res.status(429).json({
        ok: false,
        code: 'rate_limited',
        message: 'Demasiados intentos. Espera unos minutos e intenta de nuevo.',
      });
    }
    list.push(now);
    buckets.set(key, list);
    next();
  };
}
setInterval(() => {
  const now = Date.now();
  for (const [key, list] of buckets) {
    const fresh = list.filter((t) => now - t < config.rate.windowMs);
    if (fresh.length) buckets.set(key, fresh);
    else buckets.delete(key);
  }
}, 60_000).unref?.();

// --- Admin auth (HTTP Basic) ------------------------------------------------
function adminAuth(req, res, next) {
  if (!config.adminUser || !config.adminPass) {
    return res.status(503).type('text/plain; charset=utf-8').send('Admin no configurado: define ADMIN_USER y ADMIN_PASS.');
  }
  const header = req.headers.authorization || '';
  const match = header.match(/^Basic\s+(.+)$/i);
  if (match) {
    const decoded = Buffer.from(match[1], 'base64').toString('utf8');
    const sep = decoded.indexOf(':');
    const user = sep >= 0 ? decoded.slice(0, sep) : decoded;
    const pass = sep >= 0 ? decoded.slice(sep + 1) : '';
    if (safeEqual(user, config.adminUser) && safeEqual(pass, config.adminPass)) return next();
  }
  res.setHeader('WWW-Authenticate', 'Basic realm="Onboarding Admin", charset="UTF-8"');
  return res.status(401).type('text/plain; charset=utf-8').send('No autorizado');
}

function handleApiError(res, err) {
  if (err instanceof OnboardingError) {
    return res.status(err.httpStatus || 400).json({
      ok: false,
      code: err.code,
      message: err.message,
    });
  }
  console.error('[onboarding] unexpected error:', err);
  return res.status(500).json({
    ok: false,
    code: 'server_error',
    message: 'Ocurrió un error inesperado. Intenta de nuevo.',
  });
}

function saveJoined(result) {
  store.add({
    id: crypto.randomUUID(),
    email: result.email,
    name: result.name || '',
    status: 'joined',
    vendorId: result.vendorId,
    team: result.teamName || '',
    joinedAt: new Date().toISOString(),
  });
}

const router = express.Router();

// --- Frontend (no external resources) --------------------------------------
router.get('/', (req, res) => {
  const html = fs
    .readFileSync(path.join(VIEWS_DIR, 'onboarding.html'), 'utf8')
    .replaceAll('%%BASE%%', escapeHtml(config.basePath));
  res.type('html').send(html);
});

router.get('/assets/:file', (req, res) => {
  const asset = ASSETS[req.params.file];
  if (!asset) return res.status(404).end();
  res.type(asset.type);
  res.setHeader('Cache-Control', 'public, max-age=300');
  fs.createReadStream(path.join(PUBLIC_DIR, asset.file)).pipe(res);
});

// --- API --------------------------------------------------------------------
router.post('/api/start', rateLimit('start', config.rate.maxStart), async (req, res) => {
  const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  const email = rawEmail.toLowerCase();
  const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 120) : '';
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return res.status(400).json({ ok: false, code: 'invalid_email', message: 'Escribe un correo electrónico válido.' });
  }
  try {
    const { sessionId, expiresAt } = await manager.start({ email, name });
    return res.json({ ok: true, sessionId, expiresAt });
  } catch (err) {
    return handleApiError(res, err);
  }
});

router.post('/api/verify', rateLimit('verify', config.rate.maxVerify), async (req, res) => {
  const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
  const code = typeof req.body?.code === 'string' ? req.body.code.replace(/\D/g, '') : '';
  if (!sessionId) {
    return res.status(400).json({ ok: false, code: 'invalid_session', message: 'La sesión expiró. Vuelve a empezar.' });
  }
  if (!/^\d{6}$/.test(code)) {
    return res.status(400).json({ ok: false, code: 'invalid_code', message: 'El código debe tener 6 dígitos.' });
  }
  try {
    const result = await manager.verify(sessionId, code);
    if (!result.ok) {
      return res.status(400).json({ ok: false, code: result.code, message: result.message });
    }
    if (result.next === 'location') {
      return res.json({ ok: true, next: 'location', email: result.email });
    }
    saveJoined(result);
    return res.json({ ok: true, done: true, email: result.email, vendorId: result.vendorId });
  } catch (err) {
    return handleApiError(res, err);
  }
});

router.post('/api/location', rateLimit('verify', config.rate.maxVerify), async (req, res) => {
  const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
  if (!sessionId) {
    return res.status(400).json({ ok: false, code: 'invalid_session', message: 'La sesión expiró. Vuelve a empezar.' });
  }
  const latitude = Number(req.body?.latitude);
  const longitude = Number(req.body?.longitude);
  const accuracy = Number(req.body?.accuracy);
  const coords = {};
  if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
    if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      return res.status(400).json({ ok: false, code: 'invalid_location', message: 'Ubicación inválida.' });
    }
    coords.latitude = latitude;
    coords.longitude = longitude;
    coords.accuracy = Number.isFinite(accuracy) && accuracy > 0 ? accuracy : config.geo.accuracy;
  }
  try {
    const result = await manager.completeLocation(sessionId, coords);
    saveJoined(result);
    return res.json({ ok: true, done: true, email: result.email, vendorId: result.vendorId });
  } catch (err) {
    return handleApiError(res, err);
  }
});

// Placeholder: verificacion de instalacion de Minute (opcional, pendiente).
router.post('/api/verify-minute', rateLimit('verify-minute', config.rate.maxVerify), (req, res) => {
  res.status(501).json({
    ok: false,
    code: 'not_implemented',
    message: 'La verificación de instalación de Minute aún no está implementada.',
  });
});

// --- Admin panel ------------------------------------------------------------
router.get('/admin', adminAuth, (req, res) => {
  const records = store.all();
  const rows = records
    .map((r, i) => {
      const date = r.joinedAt ? new Date(r.joinedAt).toLocaleString('es-VE', { hour12: false }) : '';
      return `<tr>
        <td>${records.length - i}</td>
        <td>${escapeHtml(r.name || '—')}</td>
        <td><strong>${escapeHtml(r.email || '')}</strong></td>
        <td><span class="pill">${escapeHtml(r.status || '')}</span></td>
        <td>${escapeHtml(r.team || r.vendorId || '')}</td>
        <td>${escapeHtml(date)}</td>
      </tr>`;
    })
    .join('\n');

  const tableHtml = rows
    ? `<div class="table-wrap"><table>
        <thead><tr><th>#</th><th>Nombre</th><th>Correo</th><th>Estado</th><th>Equipo / Vendor</th><th>Fecha</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>`
    : '<div class="empty">Aún no hay registros.</div>';

  const html = fs
    .readFileSync(path.join(VIEWS_DIR, 'admin.html'), 'utf8')
    .replaceAll('%%BASE%%', escapeHtml(config.basePath))
    .replaceAll('%%TOTAL%%', String(records.length))
    .replaceAll('%%TABLE%%', tableHtml);
  res.type('html').send(html);
});

router.get('/admin/export.csv', adminAuth, (req, res) => {
  const records = store.all();
  const esc = (v) => `"${String(v ?? '').replaceAll('"', '""')}"`;
  const lines = ['email,nombre,estado,equipo,vendorId,fecha'];
  for (const r of records) {
    lines.push(
      [r.email, r.name, r.status, r.team, r.vendorId, r.joinedAt].map(esc).join(',')
    );
  }
  res.setHeader('Content-Disposition', 'attachment; filename="registros.csv"');
  res.type('text/csv; charset=utf-8').send(lines.join('\n') + '\n');
});

router.get('/healthz', (req, res) => res.json({ ok: true }));

if (config.basePath) {
  app.use(config.basePath, router);
  app.get('/', (req, res) => res.redirect(config.basePath));
} else {
  app.use('/', router);
}

app.use((req, res) => res.status(404).type('text/plain; charset=utf-8').send('Not found'));

if (!config.workspaceToken) {
  console.error('Falta WORKSPACE_TOKEN en el entorno (token del enlace #workspace=...).');
  process.exit(1);
}

const server = app.listen(config.port, () => {
  console.log(`Onboarding proxy listening on :${config.port}${config.basePath || '/'}`);
  console.log(`Admin panel: ${config.basePath || ''}/admin`);
});

async function shutdown() {
  server.close();
  await manager.shutdown().catch(() => {});
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
