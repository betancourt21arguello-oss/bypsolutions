import path from "path";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VERSION = Date.now().toString();

const PODIO_ROOT = path.resolve(__dirname, "aitrainer/podio");
const OUT_DIR = path.resolve(__dirname, "dist/aitrainer/podio");

const podioVersionPlugin = {
  name: "podio-version-plugin",
  writeBundle() {
    const outDir = OUT_DIR;
    const publicDir = path.resolve(__dirname, "aitrainer/podio/public");

    // Copy public/ (sw.js) to outDir
    if (fs.existsSync(publicDir)) {
      fs.cpSync(publicDir, outDir, { recursive: true, force: true });
    }

    // Replace __BUILD_VERSION__ in sw.js
    const swPath = path.join(outDir, "sw.js");
    if (fs.existsSync(swPath)) {
      let sw = fs.readFileSync(swPath, "utf-8");
      sw = sw.replace(/__BUILD_VERSION__/g, VERSION);
      fs.writeFileSync(swPath, sw);
    }

    // Replace __BUILD_VERSION__ in index.html (SW registration URL)
    const htmlPath = path.join(outDir, "index.html");
    if (fs.existsSync(htmlPath)) {
      let html = fs.readFileSync(htmlPath, "utf-8");
      html = html.replace(/__BUILD_VERSION__/g, VERSION);
      fs.writeFileSync(htmlPath, html);
    }

    // Generate version.json for cache-busting checks
    fs.writeFileSync(
      path.join(outDir, "version.json"),
      JSON.stringify({ version: VERSION, builtAt: new Date().toISOString() })
    );
  },
};

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "fix-podio-html-output",
      writeBundle() {
        // Copy the site favicon next to the built index.html so the
        // <link rel="icon"> resolves when served from /aitrainer/podio/.
        try {
          fs.mkdirSync(path.resolve(__dirname, "dist/aitrainer/podio"), { recursive: true });
          fs.copyFileSync(
            path.resolve(__dirname, "favicon.ico"),
            path.resolve(__dirname, "dist/aitrainer/podio/favicon.ico")
          );
        } catch (e) {
          console.warn("\n[fix-podio-html-output] favicon copy failed:", e);
        }
        // El HTML debe quedar junto a assets/ en la MISMA carpeta: si se
        // emitiera un nivel mas profundo, las rutas relativas del HTML
        // ("../../assets/...") apuntarian fuera de /aitrainer/podio/.
        const entry = path.resolve(OUT_DIR, "index.html");
        if (!fs.existsSync(entry)) {
          console.warn(
            "\n[fix-podio-html-output] index.html no se genero en " + OUT_DIR
          );
        }
      },
    } as any,
    podioVersionPlugin,
    {
      name: "prune-podio-stale-assets",
      // `emptyOutDir` esta desactivado (ACL del favicon.ico), asi que los
      // chunks con hash de builds anteriores se acumulan en assets/ y se
      // despliegan como archivos muertos. Se purga lo que no pertenece a este
      // bundle: son nombres con hash, nunca se reutilizan.
      writeBundle(_options: any, bundle: Record<string, any>) {
        const assetsDir = path.join(OUT_DIR, "assets");
        if (!fs.existsSync(assetsDir)) return;
        const actuales = new Set(
          Object.keys(bundle)
            .filter((name) => name.startsWith("assets/"))
            .map((name) => name.slice("assets/".length))
        );
        for (const entry of fs.readdirSync(assetsDir)) {
          if (actuales.has(entry)) continue;
          const full = path.join(assetsDir, entry);
          try {
            fs.rmSync(full, { force: true, recursive: true });
            console.log("[prune-podio-stale-assets] eliminado:", entry);
          } catch (e) {
            console.warn("[prune-podio-stale-assets] no se pudo eliminar:", entry, e);
          }
        }
      },
    } as any,
  ],
  base: "./",
  publicDir: false,
  // `root` + `outDir` absolutos: el HTML se emite directamente en
  // dist/aitrainer/podio/ (junto a assets/) en vez de en una subcarpeta
  // anidada, de modo que las rutas relativas del HTML resuelven bien.
  root: PODIO_ROOT,
  // El .env vive en la raiz del repo, no en aitrainer/podio/. Sin envDir
  // explicito, Vite lo buscaria en `root` y las variables VITE_SUPABASE_*
  // quedarian vacias en el bundle.
  envDir: __dirname,
  build: {
    // emptyOutDir desactivado a propósito: un favicon.ico previo en
    // dist/aitrainer/podio quedó con una ACL que impide BORRARLO (solo se puede
    // escribir). Con emptyOutDir el build moría en EPERM. La salida nueva
    // se escribe encima sin necesidad de vaciar.
    emptyOutDir: false,
    outDir: OUT_DIR,
    assetsDir: "assets",
    cssCodeSplit: true,
    sourcemap: false,
    minify: "esbuild",
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: path.resolve(PODIO_ROOT, "index.html"),
      output: {
        // Chunks vendor separados: el navegador los descarga en paralelo y
        // puede cachearlos de forma independiente entre despliegues.
        manualChunks: (id: string) => {
          if (id.includes("node_modules")) {
            if (id.includes("react") || id.includes("react-dom")) return "vendor-react";
            if (id.includes("lucide-react")) return "vendor-lucide";
            if (id.includes("@supabase")) return "vendor-supabase";
            if (id.includes("canvas-confetti") || id.includes("framer-motion")) {
              return "vendor-animation";
            }
            return "vendor";
          }
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "aitrainer/podio/src"),
    },
  },
});
