/**
 * QA Minute Report - Script para consultar cuentas de Minute vía API
 *
 * Replica exactamente la lógica de llamadas al API del portal QA (public/qa/app.js).
 *
 * Endpoints usados:
 *   GET  /capabilities  -> verifica capacidades y token de operador
 *   POST /session       -> consulta videos y sesiones de una cuenta (email + password)
 *
 * Uso:
 *   1. Edita API_BASE con la URL correcta de tu backend QA
 *      (ej: http://127.0.0.1:5178/qa/api)
 *   2. Configura QA_TOKEN con el token de operador del portal QA
 *   3. Ejecuta: node scripts/qa-minute-report.mjs
 *
 * Nota: necesitas un TOKEN DE OPERADOR válido. Obténlo iniciando sesión
 * en el portal QA (/qa/) y copiando sessionStorage 'qa_token'.
 */

// ==================== CONFIGURACIÓN ====================
const API_BASE = process.env.QA_API_BASE || 'http://127.0.0.1:5178/qa/api';
const QA_TOKEN = process.env.QA_TOKEN || '';
const CLAVE_COMUN = 'Alanys2013';

const CUENTAS = [
  { email: 'matayoscary9@gmail.com',  password: CLAVE_COMUN },
  { email: 'matamata1313y@gmail.com', password: CLAVE_COMUN },
  { email: 'yroalayos42@gmail.com',   password: CLAVE_COMUN },
  { email: 'tayrongaboalvarez@gmail.com', password: CLAVE_COMUN },
];
// ========================================================

function nf(n, d = 2) {
  if (n == null || n === '') return '—';
  const v = Number(n);
  if (!isFinite(v)) return '—';
  return v.toLocaleString('es-VE', { minimumFractionDigits: d, maximumFractionDigits: d });
}

async function request(method, path, body, token = QA_TOKEN) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' },
  };
  if (token) opts.headers['x-qa-token'] = token;
  if (body !== undefined) opts.body = JSON.stringify(body);
  const res = await fetch(API_BASE + path, opts);
  let json;
  try { json = await res.json(); } catch { json = {}; }
  return { status: res.status, ok: res.ok, data: json, headers: res.headers };
}

async function consultarCuenta(cuenta) {
  console.log(`\n🔐 Consultando: ${cuenta.email}`);
  const sesion = await request('POST', '/session', {
    email: cuenta.email,
    password: cuenta.password,
    label: null,
  });
  if (!sesion.ok) {
    console.error(`   ❌ Error ${sesion.status}:`,
      sesion.data.error || sesion.data.code || 'credenciales inválidas');
    return null;
  }
  const videos = Array.isArray(sesion.data.videos) ? sesion.data.videos : [];
  const sessions = Array.isArray(sesion.data.sessions) ? sesion.data.sessions : [];
  const warnings = Array.isArray(sesion.data.warnings) ? sesion.data.warnings.filter(Boolean) : [];
  console.log(`   ✅ ${videos.length} videos, ${sessions.length} sesiones`);
  if (warnings.length) {
    console.log(`   ⚠️  Advertencias: ${warnings.join('; ')}`);
  }
  const minutosTotales = sessions.reduce((a, s) => a + Number(s.duration_minutes || 0), 0);
  const horasTotales = minutosTotales / 60;
  const rechazados = videos.filter((v) => v.approval === 'rejected').length;
  const aprobados = videos.filter((v) => v.approval === 'approved').length;
  const pendientes = videos.filter((v) => v.approval !== 'approved' && v.approval !== 'rejected').length;
  let organizationKey = '—';
  let organizationName = '—';
  for (const v of videos) {
    if (v.organization_key) { organizationKey = v.organization_key; break; }
  }
  for (const v of videos) {
    if (v.organization_name) { organizationName = v.organization_name; break; }
  }
  const minutosRechazados = videos
    .filter((v) => v.approval === 'rejected')
    .reduce((a, v) => a + Number(v.duration_minutes || 0), 0);
  return {
    email: cuenta.email,
    horas: horasTotales,
    minutos: minutosTotales,
    organizationKey,
    organizationName,
    videosTotales: videos.length,
    videosRechazados: rechazados,
    videosAprobados: aprobados,
    videosPendientes: pendientes,
    horasRechazadas: minutosRechazados / 60,
    minutosRechazados,
    warnings,
  };
}

async function main() {
  console.log('═'.repeat(70));
  console.log('  REPORTE QA MINUTE — Consulta de cuentas');
  console.log('═'.repeat(70));
  console.log(`API: ${API_BASE}`);
  console.log(`Token: ${QA_TOKEN ? QA_TOKEN.substring(0, 8) + '...' : '(ninguno)'}`);
  console.log(`Cuentas: ${CUENTAS.length}`);
  console.log('═'.repeat(70));
  const resultados = [];
  let totalRechazados = 0;
  let totalProducidos = 0;
  let totalMinutos = 0;
  for (const cuenta of CUENTAS) {
    const r = await consultarCuenta(cuenta);
    if (r) {
      resultados.push(r);
      totalRechazados += r.videosRechazados;
      totalProducidos += r.videosTotales;
      totalMinutos += r.minutos;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  console.log('\n');
  console.log('┌─────────────────────────┬──────────┬──────────────────────────┬─────────────┬──────────────┬───────────────┐');
  console.log('│ Cuenta                  │ Horas    │ Código organización       │ Videos      │ Rechazados   │ Producción    │');
  console.log('├─────────────────────────┼──────────┼──────────────────────────┼─────────────┼──────────────┼───────────────┤');
  for (const r of resultados) {
    const email = r.email.padEnd(23).substring(0, 23);
    const horas = nf(r.horas, 2).padEnd(8).substring(0, 8);
    const org = (r.organizationName || '—').padEnd(22).substring(0, 22);
    const vt = String(r.videosTotales).padEnd(11).substring(0, 11);
    const vr = String(r.videosRechazados).padEnd(12).substring(0, 12);
    const vp = String(r.videosTotales - r.videosRechazados).padEnd(13).substring(0, 13);
    console.log(`│ ${email}│ ${horas}│ ${org}│ ${vt}│ ${vr}│ ${vp}│`);
  }
  console.log('├─────────────────────────┴──────────┴──────────────────────────┴─────────────┴──────────────┴───────────────┤');
  console.log('│ TOTALES                                                                                                    │');
  const totVideos = String(totalProducidos).padEnd(11).substring(0, 11);
  const totRej = String(totalRechazados).padEnd(12).substring(0, 12);
  const totNet = String(totalProducidos - totalRechazados).padEnd(13).substring(0, 13);
  const totH = nf(totalMinutos / 60, 2).padEnd(8).substring(0, 8);
  console.log(`│ Horas totales: ${nf(totalMinutos / 60, 2)} h                                    │ ${totH}│                                            │ ${totVideos}│ ${totRej}│ ${totNet}│`);
  console.log('└─────────────────────────┴──────────┴──────────────────────────┴─────────────┴──────────────┴───────────────┘');
  console.log('\n');
  console.log('═'.repeat(70));
  console.log('  RESUMEN');
  console.log('═'.repeat(70));
  console.log(`  • Suma total de videos rechazados:   ${totalRechazados}`);
  console.log(`  • Suma total de videos producidos:   ${totalProducidos}`);
  console.log(`  • Videos producidos menos rechazados: ${totalProducidos - totalRechazados}`);
  console.log(`  • Horas totales grabadas:            ${nf(totalMinutos / 60, 2)} h`);
  console.log('═'.repeat(70));
}

main().catch((err) => {
  console.error('Error fatal:', err);
  process.exit(1);
});