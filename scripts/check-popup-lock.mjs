// ============================================================
// GUARD: cierre automático del popup de Field Motion (popup-perfecto-v1)
//
// Versión validada en producción el 2026-12-23 (tag git `popup-perfecto-v1`).
// El popup de verificación debe cerrarse EXACTAMENTE cuando
// fieldmotion-onboarding-status devuelve `invited === 0` (o "0"), tanto en
// /aitrainer/vincular/ (y /aitrainer/colaboradores/vincular/) como en
// /aitrainer/onboarding/.
//
// Este script falla (exit 1) si algún cambio rompe esa lógica. Lo ejecutan
// `npm run build`, `npm run build:vincular`, `npm run build:onboarding` y
// `npm run deploy:pages` (este último también revisa los bundles de dist/).
//
//   node scripts/check-popup-lock.mjs          -> revisa el código fuente
//   node scripts/check-popup-lock.mjs --dist   -> además revisa dist/
//
// NO relajes ni borres estas comprobaciones para que pase un build: arregla
// el cambio que rompió el cierre del popup. Ver AGENTS.md.
// ============================================================
import { existsSync, readFileSync } from "fs";
import path from "path";

const errors = [];
const read = (file) => {
  if (!existsSync(file)) {
    errors.push(`falta el archivo ${file}`);
    return "";
  }
  return readFileSync(file, "utf8").replace(/\r\n/g, "\n");
};
const must = (file, text, snippet, why) => {
  if (!text.includes(snippet)) errors.push(`${file}: falta \`${snippet}\` (${why})`);
};
const mustMatch = (file, text, re, why) => {
  if (!re.test(text)) errors.push(`${file}: no cumple ${re} (${why})`);
};
const mustNot = (file, text, re, why) => {
  const m = text.match(re);
  if (m) errors.push(`${file}: contiene \`${m[0]}\` (${why})`);
};
const between = (text, start, end) => {
  const a = text.indexOf(start);
  if (a < 0) return "";
  const b = text.indexOf(end, a + start.length);
  return text.slice(a, b < 0 ? undefined : b);
};

const RULE = 'invitationComplete: data.invited === 0 || data.invited === "0"';
const FORBIDDEN = /en_roster|enRoster|onRoster|invite_complete|inviteComplete/;

// ---------- Cliente: regla de cierre (solo invited === 0) ----------
for (const file of ["aitrainer/vincular/api.ts", "aitrainer/onboarding/src/flow/api.ts"]) {
  const src = read(file);
  const status = between(src, "fieldmotionStatus", "minute");
  must(file, status, RULE, "fieldmotionStatus debe cerrar solo con invited === 0");
  must(file, status, "fieldmotion-onboarding-status", "fieldmotionStatus debe consultar fieldmotion-onboarding-status");
  mustNot(file, src, FORBIDDEN, "el cierre no debe depender de en_roster ni invite_complete");
}

// ---------- Vincular: popup + polling + cierre inmediato ----------
{
  const file = "aitrainer/vincular/App.tsx";
  const src = read(file);
  must(file, src, '"byp_verificacion"', "popup abierto con window.open síncrono");
  mustMatch(file, src, /if \(s\.invitationComplete\) \{\s*onVerified\(\);/, "al completar se llama onVerified");
  mustMatch(file, between(src, "const onVerified", "const checkOnce"), /stopPolling\(\);\s*closePopup\(\);/, "onVerified cierra el popup antes de cualquier otra cosa");
  mustMatch(file, between(src, "const poll", "function writePopup"), /\},\s*1400\);/, "polling cada 1400 ms");
  mustNot(file, src, FORBIDDEN, "el cierre no debe depender de en_roster ni invite_complete");
}

// ---------- Onboarding: mismo flujo que vincular ----------
{
  const file = "aitrainer/onboarding/src/steps/PopupStep.tsx";
  const src = read(file);
  must(file, src, '"byp_verificacion"', "popup abierto con window.open síncrono");
  mustMatch(file, src, /if \(s\.invitationComplete\) \{\s*finish\(\);/, "al completar se llama finish");
  mustMatch(file, between(src, "const finish", "const checkOnce"), /closePopup\(\);/, "finish cierra el popup");
  mustNot(file, between(src, "const finish", "const checkOnce"), /await /, "finish no espera nada antes de cerrar el popup");
  mustMatch(file, between(src, "const poll", "useEffect"), /\},\s*1400\);/, "polling cada 1400 ms");
  const abrir = between(src, "async function abrir", "async function comprobarAhora");
  must(file, abrir, "api.fieldmotionStart(", "abrir inicia la invitación de Field Motion");
  mustNot(file, abrir, /await\s+(api\.start|ensureLead)\(/, "la creación del lead no puede bloquear ni retrasar el popup");
  mustNot(file, src, FORBIDDEN, "el cierre no debe depender de en_roster ni invite_complete");
}

// ---------- Servidor: lectura de invited en Field Motion ----------
{
  const file = "supabase/functions/fieldmotion-onboarding-status/index.ts";
  const src = read(file);
  must(file, src, 'readMcpResource(String(tokenData.access_token), "/members", { vendor: VENDOR_ID }),', "lista completa de /members");
  must(file, src, 'readMcpResource(String(tokenData.access_token), "/members", { vendor: VENDOR_ID, search: email }),', "búsqueda /members por email (sin esto invited queda null y el popup no cierra)");
  must(file, src, "?? searchMemberForEmail(searchData, normalizedEmail);", "fallback al miembro encontrado por email");
  must(file, src, "const invited = invitedFromSearch ?? invitedFromMember ?? member?.invited ?? nestedInvitation.invited ?? null;", "prioridad de fuentes de invited");
  must(file, src, 'const inviteComplete = invited === 0 || (typeof invited === "string" && invited.trim() === "0");', "regla del servidor: invited === 0");
  must(file, src, "      invited,", "la respuesta debe incluir invited");
}

// ---------- dist/ (antes de desplegar) ----------
if (process.argv.includes("--dist")) {
  const MIN_RULE = /invited===0\|\|\w+\.invited==="0"/;
  const MIN_FORBIDDEN = /en_roster|onRoster|invite_complete/;
  for (const file of ["dist/aitrainer/vincular/index.html", "dist/aitrainer/colaboradores/vincular/index.html"]) {
    const html = read(file);
    if (!html) continue;
    mustMatch(file, html, MIN_RULE, "bundle sin la regla invited === 0; corre `npm run build:vincular`");
    mustNot(file, html, MIN_FORBIDDEN, "bundle viejo; corre `npm run build:vincular`");
  }
  const obHtmlFile = "dist/aitrainer/onboarding/index.html";
  const obHtml = read(obHtmlFile);
  const jsRef = obHtml.match(/src="\/aitrainer\/onboarding\/(assets\/[^"]+\.js)"/);
  if (!jsRef) {
    errors.push(`${obHtmlFile}: no referencia el bundle assets/*.js`);
  } else {
    const jsFile = path.join("dist/aitrainer/onboarding", jsRef[1]).replace(/\\/g, "/");
    const js = read(jsFile);
    if (js) {
      mustMatch(jsFile, js, MIN_RULE, "bundle sin la regla invited === 0; corre `npm run build:onboarding`");
      mustNot(jsFile, js, MIN_FORBIDDEN, "bundle viejo; corre `npm run build:onboarding`");
      must(jsFile, js, "byp_verificacion", "bundle sin el popup de verificación");
    }
  }
}

if (errors.length) {
  console.error("\n✖ check-popup-lock: se rompió el cierre automático del popup (popup-perfecto-v1).\n");
  for (const e of errors) console.error("  - " + e);
  console.error("\nRestaura la lógica bloqueada (git show popup-perfecto-v1:<archivo>) en lugar de relajar este check. Ver AGENTS.md.\n");
  process.exit(1);
}
console.log(`✔ check-popup-lock: cierre del popup intacto (invited === 0)${process.argv.includes("--dist") ? " — fuente y dist" : ""}.`);
