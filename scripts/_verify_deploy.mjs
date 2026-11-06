/**
 * Verifica que el portal desplegado en produccion tenga:
 *   1. El fix de nombres verticales (.lead .meta b con overflow-wrap, no word-break)
 *   2. El fix de stand-by (lectura de out_activo / out_nombre)
 */
const BASE = process.argv[2] || "https://bypsolutionsbpo.com";
const PORTAL = `${BASE}/portal-app/`;

const html = await (await fetch(PORTAL)).text();
const cssRefs = [...html.matchAll(/assets\/index-[A-Za-z0-9_-]+\.css/g)].map((m) => m[0]);
const jsRefs = [...html.matchAll(/assets\/index-[A-Za-z0-9_-]+\.js/g)].map((m) => m[0]);

console.log(`Portal: ${PORTAL}`);
console.log(`CSS referenciado: ${cssRefs.join(", ")}`);
console.log(`JS  referenciado: ${jsRefs.join(", ")}`);

for (const ref of cssRefs) {
  const css = await (await fetch(`${BASE}/portal-app/${ref}`)).text();
  const leadB = css.match(/\.lead \.meta b\{[^}]*\}/g) || [];
  console.log(`\n[CSS] ${ref}`);
  console.log(`  .lead .meta b  -> ${leadB.join(" | ") || "NO ENCONTRADO"}`);
  const rotto = /word-break:break-word/.test(
    (css.match(/\.lead [^}]*\}/g) || []).join(" "),
  );
  console.log(`  word-break:break-word en .lead -> ${rotto ? "SIGUE (mal)" : "OK (eliminado)"}`);
}

for (const ref of jsRefs) {
  const js = await (await fetch(`${BASE}/portal-app/${ref}`)).text();
  const usaOut = js.includes("out_activo") && js.includes("out_nombre");
  const usaRpc = js.includes("rpc_get_agente_standby") && js.includes("rpc_toggle_agente_standby");
  console.log(`\n[JS] ${ref}`);
  console.log(`  lee out_activo/out_nombre -> ${usaOut ? "OK" : "NO (mal)"}`);
  console.log(`  llama los 2 RPC de stand-by -> ${usaRpc ? "OK" : "NO (mal)"}`);
}
