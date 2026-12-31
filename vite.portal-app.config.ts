import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/**
 * Subrutas del portal que necesitan un index.html en disco.
 *
 * Cada entrada produce dist/portal-app/<ruta>/index.html. Si agregas una
 * seccion nueva, agregala aqui; si no, abrirla por URL va a servir la landing.
 *
 * Vacio: la seccion "Pagos" (admindata) se elimino del portal, asi que su ruta
 * ya no se publica. Sin esta lista, /portal-app/admindata sirve la landing.
 */
const RUTAS_CON_ARCHIVO: string[] = ['admin', 'onboarding', 'envios'];

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Serve and bundle favicon.ico without enabling publicDir (which would clobber
// the built index.html with the stray public/index.html).
function faviconPlugin() {
  const faviconSrc = path.resolve(__dirname, "portal-app/public/favicon.ico");
  let outDir = "";
  return {
    name: "portal-favicon",
    configResolved(cfg) {
      outDir = cfg.build.outDir;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url === "/favicon.ico" && fs.existsSync(faviconSrc)) {
          res.setHeader("Content-Type", "image/x-icon");
          fs.createReadStream(faviconSrc).pipe(res);
          return;
        }
        next();
      });
    },
    closeBundle() {
      if (!outDir || !fs.existsSync(faviconSrc)) return;
      try {
        fs.mkdirSync(outDir, { recursive: true });
        fs.copyFileSync(faviconSrc, path.join(outDir, "favicon.ico"));
      } catch (e) {
        console.warn("favicon copy skipped:", e);
      }
    },
  };
}

// Copy PWA assets (manifest, service worker, icons) to the build output.
// publicDir is disabled, so these must be copied manually.
function pwaAssetsPlugin() {
  const pwaSrc = path.resolve(__dirname, "portal-app/public");
  let outDir = "";
  return {
    name: "portal-pwa-assets",
    configResolved(cfg) {
      outDir = cfg.build.outDir;
    },
    closeBundle() {
      if (!outDir) return;
      const copyFile = (src, dest) => {
        if (!fs.existsSync(src)) return;
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.copyFileSync(src, dest);
      };
      const copyDir = (srcDir, destDir) => {
        if (!fs.existsSync(srcDir)) return;
        fs.mkdirSync(destDir, { recursive: true });
        for (const entry of fs.readdirSync(srcDir)) {
          const srcPath = path.join(srcDir, entry);
          const destPath = path.join(destDir, entry);
          if (fs.statSync(srcPath).isDirectory()) {
            copyDir(srcPath, destPath);
          } else {
            fs.copyFileSync(srcPath, destPath);
          }
        }
      };

      // Manifest + service worker
      copyFile(path.join(pwaSrc, "manifest.webmanifest"), path.join(outDir, "manifest.webmanifest"));
      copyFile(path.join(pwaSrc, "sw.js"), path.join(outDir, "sw.js"));

      // Cloudflare Pages custom headers (cache rules).
      copyFile(path.join(pwaSrc, "_headers"), path.join(outDir, "_headers"));
      // Materials usados por el portal. Se copian también en builds individuales:
      // con emptyOutDir no podemos depender del paso copy-for-deploy de la raíz.
      for (const material of ["comerciales.mp4", "comerciales.png", "poste.png"]) {
        copyFile(path.join(pwaSrc, "materials", material), path.join(outDir, "materials", material));
      }
      // PWA icons (android + ios)
      const iconsSrc = path.join(pwaSrc, "materials/iconspwa");
      const iconsDest = path.join(outDir, "icons");
      copyDir(path.join(iconsSrc, "android"), path.join(iconsDest, "android"));
      copyDir(path.join(iconsSrc, "ios"), path.join(iconsDest, "ios"));

      // Rutas con archivo fisico propio.
      //
      // En produccion las reglas de `_redirects` NO se estan aplicando: toda
      // subruta cae en `/* -> /index.html` y sirve la landing. Ya ocurre con
      // /aitrainer/apply (ver la nota larga en scripts/copy-apply.js), asi que
      // se aplica el mismo rodeo: escribir el index real en disco.
      //
      // La SPA elige la seccion leyendo window.location.pathname (App.tsx), de
      // modo que este index es identico al de la raiz: lo que importa es que la
      // ruta sirva el portal y no la landing.
      const indexPath = path.join(outDir, "index.html");
      for (const ruta of RUTAS_CON_ARCHIVO) {
        const destino = path.join(outDir, ruta, "index.html");
        fs.mkdirSync(path.dirname(destino), { recursive: true });
        copyFile(indexPath, destino);
      }
    },
  };
}

export default defineConfig({
  root: path.resolve(__dirname, "portal-app"),
  plugins: [react(), tailwindcss(), faviconPlugin(), pwaAssetsPlugin()],
  base: "/portal-app/",
  publicDir: false,
  build: {
    // Este outDir es exclusivo del portal. Limpiarlo evita que un deploy
    // conserve bundles de una versión anterior junto al index.html nuevo.
    emptyOutDir: true,
    outDir: path.resolve(__dirname, "dist/portal-app"),
    rollupOptions: {
      input: path.resolve(__dirname, "portal-app/index.html"),
    },
  },
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      '@': path.resolve(__dirname, 'portal-app/src'),
    },
  },
});
