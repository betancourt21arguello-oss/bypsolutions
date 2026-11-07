import fs from "fs";
const env = fs.readFileSync(new URL("../.env", import.meta.url), "utf8");
const SUPABASE_URL = env.split(/\r?\n/).find(l => l.startsWith("VITE_SUPABASE_URL="))?.split("=").slice(1).join("=").trim();
const SUPABASE_ANON_KEY = env.split(/\r?\n/).find(l => l.startsWith("VITE_SUPABASE_ANON_KEY="))?.split("=").slice(1).join("=").trim();
const SUPABASE_TOKEN = env.split(/\r?\n/).find(l => l.startsWith("SUPABASE_ACCESS_TOKEN="))?.split("=").slice(1).join("=").trim();
const APPLY_BASE = "https://bypsolutionsbpo.com/aitrainer/apply";
const PROJECT_REF = "gqairkxdsezjodrlvsue";
async function getEquipo() {
  const res = await fetch(SUPABASE_URL + "/rest/v1/rpc/get_podio_equipo", {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + SUPABASE_ANON_KEY },
  });
  return res.json();
}
async function getRecruits() {
  const res = await fetch(SUPABASE_URL + "/rest/v1/rpc/get_podio_recruits", {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + SUPABASE_ANON_KEY },
  });
  return res.json();
}
async function getRecruiters() {
  const res = await fetch("https://api.supabase.com/v1/projects/" + PROJECT_REF + "/database/query", {
    method: "POST",
    headers: { Authorization: "Bearer " + SUPABASE_TOKEN, "Content-Type": "application/json" },
    body: JSON.stringify({ query: "SELECT id, full_name, alias FROM public.recruiters ORDER BY full_name" }),
  });
  return res.json();
}
function norm(s) { return (s || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " "); }
function tokens(s) { return norm(s).split(" ").filter(t => t.length > 0); }
// Recruit name tokens (len>=2) must appear in order inside equipo name tokens
function isOrderedSubset(eqTok, rcTok) {
  if (rcTok.length < 2 || rcTok.length > eqTok.length) return false;
  let i = 0;
  for (let k = 0; k < rcTok.length; k++) {
    const t = rcTok[k];
    if (k === 0) {
      // El primer token del recruit puede ser prefijo del primer token del equipo (p.ej. Walesk -> Waleska)
      let found = false;
      while (i < eqTok.length) {
        if (eqTok[i] === t) { found = true; i++; break; }
        const minLen = Math.min(eqTok[i].length, t.length);
        if (i === 0 && minLen >= 4 && eqTok[i].slice(0, minLen) === t.slice(0, minLen)) { found = true; i++; break; }
        i++;
      }
      if (!found) return false;
    } else {
      while (i < eqTok.length && eqTok[i] !== t) i++;
      if (i >= eqTok.length) return false;
      i++;
    }
  }
  return true;
}
function findRecruit(recruits, nombre) {
  const eqTok = tokens(nombre);
  const candidates = recruits.filter(r => isOrderedSubset(eqTok, tokens(r.full_name)));
  if (candidates.length === 0) return null;
  // Si hay alguna coincidencia exacta normalizada, es la misma persona (puede haber filas duplicadas)
  const exact = candidates.filter(r => norm(r.full_name) === norm(nombre));
  if (exact.length >= 1) return exact[0];
  if (candidates.length === 1) return candidates[0];
  // Fallback: primer token con prefijo compartido + apellido exacto (p.ej. "Walesk" vs "Waleska")
  const first = eqTok[0], last = eqTok[eqTok.length - 1];
  const fb = recruits.filter(r => {
    const t = tokens(r.full_name);
    if (t.length !== 2) return false;
    if (t[1] !== last) return false;
    if (t[0] !== first) {
      const minLen = Math.min(t[0].length, first.length);
      if (minLen < 4) return false;
      if (t[0].slice(0, minLen) !== first.slice(0, minLen)) return false;
    }
    return true;
  });
  if (fb.length === 1) return fb[0];
  return null; // ambiguo: varias personas con mismo nombre + apellido
}
function getAlias(recruiters, supervisor) {
  const n = norm(supervisor);
  const byName = recruiters.find(r => norm(r.full_name).includes(n.split(" ")[0]) || n.includes(norm(r.full_name).split(" ")[0]));
  if (byName) return byName.alias;
  if (n.includes("carian") || n.includes("silvera")) return "carian";
  if (n.includes("doris") || n.includes("otalvaro")) return "doris";
  if (n.includes("francisco") || n.includes("campos")) return "francisco";
  if (n.includes("daniela") || n.includes("paez")) return "daniela";
  return "daniela";
}
function firstTwo(name) {
  const parts = (name || "").trim().split(/\s+/);
  if (parts.length <= 2) return parts.join(" ");
  return parts[0] + " " + parts[1].charAt(0);
}
async function main() {
  const [equipo, recruits, recruiters] = await Promise.all([getEquipo(), getRecruits(), getRecruiters()]);
  console.log("Equipo:", equipo.length, "| Recruits:", recruits.length, "| Recruiters:", recruiters.length);
  const lines = [];
  lines.push("=".repeat(70));
  lines.push("URLs DE REFERENCIA PARA CADA MIEMBRO DEL EQUIPO");
  lines.push("=" .repeat(70));
  lines.push("Base: " + APPLY_BASE);
  lines.push("Generado: " + new Date().toISOString().slice(0, 16));
  lines.push("Total miembros del equipo: " + equipo.length);
  lines.push("");
  lines.push("Formato: ?reclutador=<alias>&referido=<uuid>");
  lines.push("- reclutador: alias del supervisor/celula (redirige al portal tras registro)");
  lines.push("- referido: UUID del miembro en tabla recruits (para bono $20 al referidor)");
  lines.push("");
  lines.push("=".repeat(70));
  lines.push("");
  let ok = 0, noRecruit = 0;
  const bySup = {};
  for (const m of equipo) {
    const s = (m.supervisor || "Sin supervisor").trim();
    if (!bySup[s]) bySup[s] = [];
    bySup[s].push(m);
  }
  for (const sup of Object.keys(bySup).sort()) {
    const alias = getAlias(recruiters, sup);
    lines.push("--- Célula " + sup.split(" ")[0] + (sup.toLowerCase() !== "sin supervisor" ? " (reclutador: " + alias + ")" : " (sin supervisor - reclutador default: " + alias + ")") + " ---");
    lines.push("");
    for (const m of [...bySup[sup]].sort((a, b) => a.nombre.localeCompare(b.nombre))) {
      const r = findRecruit(recruits, m.nombre);
      if (r) {
        const url = APPLY_BASE + "?reclutador=" + encodeURIComponent(alias) + "&referido=" + encodeURIComponent(r.id);
        lines.push("  " + firstTwo(m.nombre));
        lines.push("    " + url);
        lines.push("");
        ok++;
      } else {
        lines.push("  " + firstTwo(m.nombre));
        lines.push("    [sin registro en recruits - no se puede generar URL de referido]");
        lines.push("");
        noRecruit++;
      }
    }
  }
  lines.push("");
  lines.push("=".repeat(70));
  lines.push("RESUMEN: URLs generadas: " + ok + " | Sin registro en recruits: " + noRecruit);
  lines.push("=" .repeat(70));
  fs.writeFileSync(new URL("../aitrainer/podio/apply-urls.txt", import.meta.url), lines.join("\n"), "utf8");
  console.log("Txt generado: aitrainer/podio/apply-urls.txt");
  const urlMap = {};
  for (const m of equipo) {
    const r = findRecruit(recruits, m.nombre);
    if (r) {
      const alias = getAlias(recruiters, (m.supervisor || "").trim());
      urlMap[m.nombre] = APPLY_BASE + "?reclutador=" + encodeURIComponent(alias) + "&referido=" + encodeURIComponent(r.id);
    }
  }
  const dataDir = new URL("../aitrainer/podio/src/data", import.meta.url);
  fs.mkdirSync(dataDir, { recursive: true });
  const jsonPath = dataDir.href.replace(/\/$/, "") + "/applyUrls.json";
  fs.writeFileSync(new URL(jsonPath), JSON.stringify(urlMap, null, 2), "utf8");
  console.log("JSON generado: aitrainer/podio/src/data/applyUrls.json (", Object.keys(urlMap).length, " entradas )");
}
main().catch(console.error);



