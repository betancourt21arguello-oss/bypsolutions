'use strict';

/**
 * Configuracion compartida del portal/scraper QA de Minute.
 *
 * Los valores por defecto salen del analisis del APK oficial
 * (com.bakerdata.minute 1.29.0, APKPure 2026-10-05) y de la spec OpenAPI
 * que ya vive en el repo (openapi.json).
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..', '..', '..');

/** Lee un .env simple (KEY=VALUE) sin dependencias. */
function loadEnvFile(file) {
  if (!fs.existsSync(file)) return {};
  const out = {};
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf('=');
    if (i < 1) continue;
    let v = line.slice(i + 1).trim();
    if (/^".*"$/.test(v) || /^'.*'$/.test(v)) v = v.slice(1, -1);
    out[line.slice(0, i).trim()] = v;
  }
  return out;
}

function env() {
  return { ...loadEnvFile(path.join(ROOT, '.env')), ...process.env };
}

const IDENTITY_HOST = 'https://identitytoolkit.googleapis.com';
const SECURE_TOKEN_HOST = 'https://securetoken.googleapis.com';

/** Backend de Minute (identico al que usa la app movil). */
const API_HOST =
  process.env.MINUTE_API_HOST ||
  'https://minute-api-production.nicebush-c949d8c8.eastus2.azurecontainerapps.io';

/** Version de la app que declara el cliente (la envia la app como X-App-Version). */
const APP_VERSION = process.env.MINUTE_APP_VERSION || '1.29.0';

/** API key web del proyecto Firebase (identica a la que embebe la app). */
const DEFAULT_API_KEY = 'AIzaSyD1wdhw0mNPRIWA7ZALPnbZu4Lg7Lax5uE';

/** ZONA horaria de referencia para los cortes diarios (Venezuela). */
const TIMEZONE = 'America/Caracas';

/**
 * Ritmo de peticiones.
 *
 * - `minIntervalMs`: separacion minima entre dos peticiones (global).
 * - `jitterMs`: dispersion aleatoria +- sobre el intervalo.
 * - `maxConcurrent`: peticiones simultaneas.
 * - `perAccountDelayMs`: pausa entre peticiones de una misma cuenta.
 *
 * El objetivo es que el trafico del scraper tenga la misma estadistica que el de
 * la app: rafagas pequenas, intervalos irregulares, nunca 200 requests seguidas
 * a velocidad de maquina.
 */
const PACING = {
  minIntervalMs: Number(process.env.MINUTE_QA_MIN_INTERVAL_MS || 220),
  jitterMs: Number(process.env.MINUTE_QA_JITTER_MS || 260),
  maxConcurrent: Number(process.env.MINUTE_QA_MAX_CONCURRENT || 3),
  perAccountDelayMs: Number(process.env.MINUTE_QA_ACCOUNT_DELAY_MS || 140),
  timeoutMs: Number(process.env.MINUTE_QA_TIMEOUT_MS || 30000),
};

module.exports = {
  ROOT,
  IDENTITY_HOST,
  SECURE_TOKEN_HOST,
  API_HOST,
  APP_VERSION,
  DEFAULT_API_KEY,
  TIMEZONE,
  PACING,
  env,
  loadEnvFile,
};
