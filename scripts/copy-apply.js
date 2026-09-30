import { copyFileSync, existsSync, mkdirSync, renameSync, rmSync } from "fs";
import { dirname } from "path";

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
  mkdirSync(dirname(applyDst), { recursive: true });
  rmSync(applyDst, { force: true });
  renameSync(applySrc, applyDst);
  console.log(`copy-apply: moved ${applySrc} -> ${applyDst}`);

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
  // Contrato de comodato en PDF (el documento en blanco, sin firmar)
  // ---------------------------------------------------------------------
  // El paso 6 del formulario ya genera el PDF firmado en el navegador del
  // candidato, asi que este archivo NO es necesario para que el flujo
  // funcione. Se copia igual, y con un nombre sin espacios ni parentesis, por
  // dos razones:
  //
  //   1. El nombre de origen tiene un "(1)" y espacios, que es como vuelve de
  //      un editor de texto y como se rompe en un enlace o un `Content-Type`
  //      mal armado. Se publica como `contrato-comodato-headmount.pdf`.
  //   2. Queda disponible el documento en blanco, que es lo que se necesita
  //      para reimprimir, para enviar por otro canal o para comparar contra la
  //      version firmada sin abrir un PDF generado.
  const contractSrc = "aitrainer/apply/CONTRATO DE COMODATO - ENTRENADORES (1).pdf";
  const contractDst = "dist/aitrainer/apply/contrato-comodato-headmount.pdf";
  if (existsSync(contractSrc)) {
    copyFileSync(contractSrc, contractDst);
    console.log(`copy-apply: copied ${contractSrc} -> ${contractDst}`);
  } else {
    // No es fatal: el paso 6 genera el suyo. Solo avisa, para que nadie pase
    // semanas buscando un enlace roto sin saber por que.
    console.warn(`copy-apply: AVISO, no existe ${contractSrc} (el PDF en blanco no se publicara).`);
  }
} catch (e) {
  console.error(`copy-apply failed:`, e.message);
  process.exit(1);
}