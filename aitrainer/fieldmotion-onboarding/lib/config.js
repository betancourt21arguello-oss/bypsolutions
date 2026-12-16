import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function normalizeBase(p) {
  if (!p || p === '/') return '';
  return '/' + String(p).replace(/^\/+|\/+$/g, '');
}

function listOf(value) {
  return String(value || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export const config = {
  root,
  port: Number(process.env.PORT || 3000),
  basePath: normalizeBase(process.env.BASE_PATH ?? '/aitrainer/onboarding'),
  fmOrigin: String(process.env.FM_ORIGIN || 'https://record.fieldmotion.ai').replace(/\/+$/, ''),
  workspaceToken: String(process.env.WORKSPACE_TOKEN || '').trim(),
  geo: {
    latitude: Number(process.env.GEO_LAT || 10.4806),
    longitude: Number(process.env.GEO_LON || -66.9036),
    accuracy: Number(process.env.GEO_ACCURACY || 30),
  },
  // Optional outbound proxy list (comma separated, e.g. http://ip:port,http://ip2:port)
  // Only used for POST /api/identity/email/location (the country check compares
  // the device coordinates against the network IP country).
  proxies: listOf(process.env.FM_PROXY || process.env.FM_PROXIES),
  ignoreHttpsErrors: process.env.FM_IGNORE_HTTPS_ERRORS === '1',
  headless: process.env.FM_HEADLESS === '1',
  sessionTtlMs: Number(process.env.SESSION_TTL_MS || 12 * 60 * 1000),
  maxPending: Number(process.env.MAX_PENDING || 10),
  dataFile: process.env.DATA_FILE
    ? path.resolve(process.env.DATA_FILE)
    : path.join(root, 'data', 'registrations.json'),
  adminUser: String(process.env.ADMIN_USER || ''),
  adminPass: String(process.env.ADMIN_PASS || ''),
  trustProxy: Number(process.env.TRUST_PROXY || 0),
  rate: {
    windowMs: Number(process.env.RATE_WINDOW_MS || 10 * 60 * 1000),
    maxStart: Number(process.env.RATE_MAX_START || 6),
    maxVerify: Number(process.env.RATE_MAX_VERIFY || 20),
  },
};
