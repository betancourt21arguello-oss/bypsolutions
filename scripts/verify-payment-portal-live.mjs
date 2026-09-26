/**
 * Comprobacion de que el portal de metodo de pago se sirve bien.
 *
 * Comprueba tres cosas, porque las tres se han roto alguna vez:
 *   1. `/aitrainer/apply/` sirve el bundle del formulario.
 *   2. `/aitrainer/apply/addpaymentmethod/` sirve ese MISMO bundle (no la
 *      landing, que es lo que pasaba cuando la regla de `_redirects` no se
 *      aplicaba).
 *   3. El bundle lleva dentro la logica de ruteo y el copy del portal, para
 *      que un deploy con un bundle viejo se detecte aqui y no cuando un
 *      candidato abra el link.
 *
 *   node scripts/verify-payment-portal-live.mjs
 */
const BASE = "https://bypsolutionsbpo.com/aitrainer/apply";
const ID = "ffd04122-c03d-4456-bc36-f0c931c65c18";
const TOKEN =
  "6b7f190baaa7862e1a12904aa5ea25648d7e575621d2f98997820e353b6e73e2";

let failed = false;
const check = (ok, label, detail = "") => {
  console.log(`${ok ? "[OK]  " : "[FALLO]"} ${label}${detail ? " -> " + detail : ""}`);
  if (!ok) failed = true;
};

async function get(url) {
  const res = await fetch(url, { redirect: "follow" });
  return { status: res.status, url: res.url, text: await res.text() };
}

const form = await get(`${BASE}/`);
check(form.status === 200, "el formulario responde 200", String(form.status));
check(!form.text.includes("Premium AI-Powered BPO"), "el formulario NO es la landing");

const portal = await get(`${BASE}/addpaymentmethod/?id=${ID}&t=${TOKEN}`);
check(portal.status === 200, "el portal responde 200", String(portal.status));
check(
  !portal.text.includes("Premium AI-Powered BPO"),
  "el portal NO cae en la landing (era el bug reportado)"
);
check(
  portal.text.includes("addpaymentmethod"),
  "el portal sirve el bundle con la ruta addpaymentmethod"
);

// El bundle debe traer la logica de ruteo y el copy del portal. Si esto falla,
// el deploy subio un bundle viejo y el portal abriria el formulario entero.
for (const [needle, label] of [
  ['endsWith("/addpaymentmethod")', "logica de ruteo del portal"],
  ["Binance ID", "campo Binance ID"],
  ["Guardar mi Binance ID", "boton de guardar"],
  ["Enlace no v", "pantalla de enlace invalido"],
  ["Pago mensual", "reglas de pago mensual"],
]) {
  check(portal.text.includes(needle), `el bundle incluye: ${label}`, needle);
}

// Un link sin token no debe devolver el bundle con datos: el portal tiene que
// mostrar "Enlace no valido". Aqui solo comprobamos que la pagina carga (el
// texto lo decide JS), asi que basta con que responda 200.
const sinToken = await get(`${BASE}/addpaymentmethod/?id=${ID}`);
check(
  sinToken.status === 200 && !sinToken.text.includes("Premium AI-Powered BPO"),
  "un link sin token tambien carga el portal (que mostrara 'Enlace no valido')",
  String(sinToken.status)
);

console.log(failed ? "\nRESULTADO: FALLO" : "\nRESULTADO: TODO CORRECTO");
process.exit(failed ? 1 : 0);
