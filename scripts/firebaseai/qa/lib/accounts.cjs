'use strict';

/**
 * Lista de cuentas a scrapear.
 *
 * Fuentes admitidas:
 *   - JSON  : [{ "email": "...", "password": "...", "label": "..." }]
 *   - CSV   : email,password,label   (o "email;password")
 *   - Supabase: tabla minute_qa_accounts (columna password)
 *
 * La lista se puede guardar en Supabase desde el portal (boton "Guardar lista"),
 * asi queda lista para las corridas programadas.
 */

const fs = require('fs');
const path = require('path');

/** Parsea CSV simple con comillas. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += c;
      continue;
    }
    if (c === '"') { inQuotes = true; continue; }
    if (c === ',' || c === ';' || c === '\t') { row.push(field); field = ''; continue; }
    if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; continue; }
    if (c === '\r') continue;
    field += c;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((v) => String(v).trim() !== ''));
}

const norm = (s) => String(s == null ? '' : s).trim();

/** Convierte filas sueltas (csv/json) en cuentas normalizadas. */
function toAccounts(rows) {
  const out = [];
  const seen = new Set();
  for (const r of rows) {
    let email, password, label;
    if (typeof r === 'string') {
      const parts = r.split(/[;,\t]/).map(norm);
      email = parts[0]; password = parts[1]; label = parts[2];
    } else if (Array.isArray(r)) {
      email = norm(r[0]); password = norm(r[1]); label = norm(r[2]);
    } else {
      email = norm(r.email || r.correo || r.user_email);
      password = typeof (r.password || r.clave || r.pass) === 'string' ? r.password || r.clave || r.pass : '';
      label = norm(r.label || r.nombre || r.name) || null;
    }
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) continue;
    const key = email.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ email, password: password || '', label: label || null });
  }
  return out;
}

/** Lee la lista desde un archivo .json o .csv. */
function loadFromFile(file) {
  const full = path.isAbsolute(file) ? file : path.resolve(process.cwd(), file);
  const text = fs.readFileSync(full, 'utf8').replace(/^\uFEFF/, '');
  if (/\.json$/i.test(full)) {
    const data = JSON.parse(text);
    return toAccounts(Array.isArray(data) ? data : (data.accounts || []));
  }
  const rows = parseCsv(text);
  if (rows.length && /email|correo/i.test(rows[0][0])) rows.shift(); // cabecera
  return toAccounts(rows);
}

/** Lee la lista desde la tabla de Supabase. */
async function loadFromStore(store) {
  const rows = await store.listAccounts();
  return toAccounts(rows.map((r) => ({ email: r.email, password: r.password, label: r.label })));
}

/** Guarda (o actualiza) la lista de cuentas en Supabase. */
async function saveToStore(store, accounts) {
  const rows = accounts.map((a) => ({
    email: a.email.toLowerCase(),
    password: a.password || null,
    label: a.label || null,
    enabled: true,
  }));
  const res = await store.saveAccounts(rows);
  if (!res.ok) throw new Error('Supabase: ' + res.error);
  return res.count;
}

module.exports = { parseCsv, toAccounts, loadFromFile, loadFromStore, saveToStore };
