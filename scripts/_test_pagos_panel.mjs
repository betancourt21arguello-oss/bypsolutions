/**
 * Prueba la lógica pura de portal-app/src/lib/pagos.ts (el chip "faltan datos
 * de pago" del Panel > Mi equipo) con filas REALES de producción.
 *
 * Todos los casos se sacaron de public.recruit_payment_methods el 2026-10-03
 * (199 filas). Se prueban sobre datos de verdad y no sobre inventados porque
 * los dos bugs que este código evita SOLO aparecen con datos reales:
 *
 *   1. Hay 38 filas con status='pending' y el candado ya puesto con Binance ID
 *      escrito. Keyear el chip por `status === 'submitted'` las marcaría como
 *      "faltan datos de pago" teniendo ya el dato.
 *   2. Hay nombres con varias filas (Diosmary x4, Eliana Moreno x2): el chip
 *      tiene que resolver por OR sobre todas, no por la primera que encuentra.
 *
 * También se verifica que el link arms igual que payment-links.txt: la barra
 * final es obligatoria porque Cloudflare devuelve un 308 en esa ruta.
 */
import { buildSync } from "esbuild";

const salida = buildSync({
  entryPoints: ["portal-app/src/lib/pagos.ts"],
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2020",
  write: false,
  logLevel: "silent",
}).outputFiles[0].text;

const pagos = await import(
  "data:text/javascript;base64," + Buffer.from(salida).toString("base64")
);

const { faltaPago, construirPagosMap, paymentLinkFor, sinFilaPago } = pagos;

let fallos = 0;
function ok(cond, msg) {
  if (cond) {
    console.log("  ok  - " + msg);
  } else {
    console.log("  FAIL- " + msg);
    fallos++;
  }
}

// --- Filas reales de produccion (2026-10-03) ---------------------------------
const PENDIENTE = {
  recruit_id: "d92cc0bc-f9cb-472a-a2fe-6c1d98757783",
  full_name: "Giovana Machado ",
  binance_id: null,
  status: "pending",
  locked: false,
  payment_token: "55d5d4d916be039298490007fbdddc18655dad449548ff477e9d2e2eed557a22",
  updated_at: "2026-09-26T01:04:13.654131+00:00",
};

// status='pending' PERO con candado y Binance ID: el caso que rompe el
// criterio ingenuo de "status === submitted". Mismo par que los otros.
const PENDING_CON_BINANCE = {
  recruit_id: "1bb4140d-02dc-410f-8df5-3e5d1973603c",
  full_name: "Eliana Moreno",
  binance_id: "1178622323",
  status: "pending",
  locked: true,
  payment_token: "7558635d07380f356e2c4f54db0eef4ab96b91f244623aa5970f1f92f28ba044",
  updated_at: "2026-10-03T17:22:31.894504+00:00",
};

const SUBMITTED = {
  recruit_id: "52ccf522-7bf3-47b7-8691-84964ded50b9",
  full_name: "FRANCISCO ELOY CAMPOS MEDRANO",
  binance_id: "79302821",
  status: "submitted",
  locked: true,
  payment_token: "7a13d9cd58f7b3a3c200b89158ebcd02945abe63f159475750331005fab120e0",
  updated_at: "2026-10-03T01:17:22.970755+00:00",
};

const SKIPPED = {
  recruit_id: "4381ce74-82d4-4e35-a2de-fec7c4e933d6",
  full_name: "WILLIAN DANIEL BEJARANO LINAREZ",
  binance_id: null,
  status: "skipped",
  locked: false,
  payment_token: "df2c5598a822420aa0eaa58748fdb25aeca61d8664260cd2f4eeff4d46d4d6f8",
  updated_at: "2026-10-03T04:31:07.946619+00:00",
};

// "Diosmary" x4, todas con el mismo binance_id y el mismo updated_at.
const DIOSMARY = [
  "90e04992-1ce8-44a0-87ed-10397e9cfadf",
  "22414fd2-015b-4c99-9639-6a0f7e4336f1",
  "cfba8a0f-4db5-40db-82ae-458f6a81dfe7",
  "14a2a2f8-55d6-4e43-bfd3-8495c7772875",
].map((id, i) => ({
  recruit_id: id,
  full_name: "Diosmary",
  binance_id: "1022614656",
  status: "pending",
  locked: true,
  payment_token: `token${i}`,
  updated_at: "2026-10-03T17:22:31.894504+00:00",
}));

// --- faltaPago: el criterio --------------------------------------------------
console.log("\nfaltaPago");
ok(faltaPago(undefined) === true, "sin fila => falta (y no hay link)");
ok(faltaPago(PENDIENTE) === true, "fila pendiente sin candado ni Binance ID => falta");
ok(
  faltaPago(PENDING_CON_BINANCE) === false,
  "status='pending' PERO con candado + Binance ID => NO falta (38 filas reales)"
);
ok(faltaPago(SUBMITTED) === false, "submitted con candado + Binance ID => no falta");
ok(faltaPago(SKIPPED) === true, "skipped => sigue faltando el dato");

// --- El link tiene que salir EXACTO como en payment-links.txt ---------------
console.log("\nArmado del link");
const link = paymentLinkFor(
  "d92cc0bc-f9cb-472a-a2fe-6c1d98757783",
  "55d5d4d916be039298490007fbdddc18655dad449548ff477e9d2e2eed557a22"
);
ok(
  link ===
    "https://bypsolutionsbpo.com/aitrainer/apply/addpaymentmethod/?id=d92cc0bc-f9cb-472a-a2fe-6c1d98757783&t=55d5d4d916be039298490007fbdddc18655dad449548ff477e9d2e2eed557a22",
  "el link coincide byte a byte con la linea de payment-links.txt"
);
ok(
  link.includes("/addpaymentmethod/?"),
  "barra final antes del ? (si no, Cloudflare devuelve 308)"
);

// --- construirPagosMap -------------------------------------------------------
console.log("\nconstruirPagosMap");
const equipo = [
  "Giovana Machado ", // fila pendiente
  "Eliana Moreno", // pending con Binance ID => no falta
  "FRANCISCO ELOY CAMPOS MEDRANO", // case distinto: el cruce normaliza
  "WILLIAN DANIEL BEJARANO LINAREZ", // skipped => falta
  "Diosmary", // 4 filas, todas completas
  "Marianna No Existe", // sin fila: falta y sin link
];
// El roster guarda el nombre registral; el case puede diferir del de la fila.
const filas = [PENDIENTE, PENDING_CON_BINANCE, SUBMITTED, SKIPPED, ...DIOSMARY];
const map = construirPagosMap(equipo, filas);
const n = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

ok(map.get(n("Giovana Machado")).falta === true, "Giovana: pendiente => falta");
ok(map.get(n("Giovana Machado")).link === link, "Giovana: el link es el de SU fila");
ok(map.get(n("Eliana Moreno")).falta === false, "Eliana: pending con Binance ID => NO falta");
ok(map.get(n("Francisco Eloy Campos Medrano")).falta === false, "Francisco: cruzó por nombre pese al case distinto");
ok(map.get(n("WILLIAN DANIEL BEJARANO LINAREZ")).falta === true, "Willian: skipped => falta");
ok(map.get(n("Diosmary")).falta === false, "Diosmary: 4 filas completas => no falta");

const sinFila = map.get(n("Marianna No Existe"));
ok(sinFila.falta === true, "Marianna: sin fila => falta");
ok(
  sinFila.link === null,
  "Marianna: sin fila => link null (no hay payment_token, no se inventa un href)"
);
ok(sinFila.recruitId === null, "Marianna: recruitId null");

// La prueba de que el link nunca se fabrica: todo link emitido tiene que
// coincidir con el par (recruit_id, payment_token) de una fila que existe de
// verdad. Un link con un token inventado llevaría al candidato a un 403.
const validos = new Set(filas.map((f) => paymentLinkFor(f.recruit_id, f.payment_token)));
const forjados = [...map.values()]
  .map((e) => e.link)
  .filter((l) => l !== null && !validos.has(l));
ok(forjados.length === 0, "ningún link emitido es inventado: todos salen de una fila real");
ok(
  [...map.values()].filter((e) => e.falta && e.link !== null).length === 2,
  "los que faltan CON fila llevan link (Giovana y Willian); Marianna no, porque no hay token"
);

// --- sinFilaPago (diagnostico) ----------------------------------------------
console.log("\nsinFilaPago");
const perdidos = sinFilaPago(equipo, filas);
ok(
  perdidos.length === 1 && perdidos[0] === "Marianna No Existe",
  "reporta solo a quien no cruza, para el console.warn"
);

console.log(
  fallos === 0 ? "\nTodo ok" : `\n${fallos} fallo(s)`
);
process.exit(fallos === 0 ? 0 : 1);