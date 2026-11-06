import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from "fs";
import { writeApplyBuildMeta } from "./apply-build-meta.js";

// Moves the freshly-built dist/apply.html into dist/aitrainer/apply/index.html
// so the page is served from the clean /aitrainer/apply/ path.
// This is the deploy-critical step: if it's skipped (or run as part of the big
// copy-for-deploy.js that can fail on other apps), the live page keeps serving
// a stale bundle. Run it via `npm run build:apply`.

const applySrc = "dist/apply.html";
const applyDst = "dist/aitrainer/apply/index.html";

try {
  if (!existsSync(applySrc)) {
    console.error(
      `copy-apply: ${applySrc} not found. Run the vite apply build first ` +
        `(vite build --config vite.apply.config.ts).`
    );
    process.exit(1);
  }
  // ---------------------------------------------------------------------
  // Build ID + version.json: base del auto-update del formulario.
  // ---------------------------------------------------------------------
  // El helper calcula el hash del HTML, inyecta los metas y escribe
  // version.json. Lo comparte con copy-for-deploy.js para que un build
  // completo tambien active el auto-update.
  const rawHtml = readFileSync(applySrc, "utf8");
  writeApplyBuildMeta(rawHtml, applyDst);
  rmSync(applySrc, { force: true });

  // Also deploy the favicon alongside the page so the <link rel="icon"> resolves.
  const faviconSrc = "aitrainer/favicon.ico";
  const faviconDst = "dist/aitrainer/apply/favicon.ico";
  copyFileSync(faviconSrc, faviconDst);
  console.log(`copy-apply: copied ${faviconSrc} -> ${faviconDst}`);

  // ---------------------------------------------------------------------
  // Portal de metodo de pago: /aitrainer/apply/addpaymentmethod
  // ---------------------------------------------------------------------
  // Se copia el MISMO bundle en `addpaymentmethod/index.html` a proposito,
  // aunque parezca redundante. No es por estetica:
  //
  // `public/_redirects` tiene la regla
  //     /aitrainer/apply/*  ->  /aitrainer/apply/index.html  (200)
  // pero en produccion NO se estaba aplicando: cualquier subruta de CUALQUIER
  // app (tambien /portal-app/x o /crm/x, que nunca se tocaron) caia en la
  // regla `/* -> /index.html` y servia la landing. Es un problema preexistente
  // del proyecto, no de este cambio.
  //
  // Un archivo real en disco no depende de que `_redirects` se respete: lo
  // sirve Cloudflare siempre. Por eso esta copia es la garantia de que el
  // portal existe, y no una preferencia.
  //
  // El mismo bundle sirve para las dos rutas porque `main.tsx` decide que
  // pintar leyendo `location.pathname` (termina en "/addpaymentmethod").
  const paymentDir = "dist/aitrainer/apply/addpaymentmethod";
  const paymentDst = `${paymentDir}/index.html`;
  mkdirSync(paymentDir, { recursive: true });
  copyFileSync(applyDst, paymentDst);
  console.log(`copy-apply: copied ${applyDst} -> ${paymentDst}`);

  // ---------------------------------------------------------------------
  // Ya NO se publica el PDF en blanco del contrato.
  // ---------------------------------------------------------------------
  // Antes se copiaba `CONTRATO DE COMODATO - ENTRENADORES (1).pdf` a
  // `contrato-comodato-headmount.pdf` para que el paso 6 tuviera un link "Abrir
  // el contrato en PDF". Ese link se elimino el 2026-10-01 (pedido explicito):
  // el candidato lee el contrato en la pantalla y ya no se le entrega ningun
  // archivo, ni el PDF en blanco ni el firmado.
  //
  // Por que NO se borra el archivo del repo: `aitrainer/apply/CONTRATO DE
  // COMODATO - ENTRENADORES (1).pdf` es el documento original que el cliente
  // aprobo. Aunque hoy no se sirva, es la referencia de la redaccion vigente y
  // hay que conservarla para reimprimir o comparar contra una version firmada.
  // Lo que se dejo de hacer es publicarlo.
  //
  // Si alguna vez hay que volver a exponerlo, se copia aqui y se enlaza desde
  // donde corresponda; no se reactiva por casualidad.
} catch (e) {
  console.error(`copy-apply failed:`, e.message);
  process.exit(1);
}