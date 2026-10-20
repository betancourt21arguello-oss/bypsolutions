import path from "path";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VERSION = Date.now().toString();

const podioVersionPlugin = {
  name: "podio-version-plugin",
  writeBundle() {
    const outDir = path.resolve(__dirname, "dist/aitrainer/podio");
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
    viteSingleFile(),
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
        try {
          const nestedDir = path.resolve(__dirname, "dist/aitrainer/podio/aitrainer");
          const src = path.resolve(nestedDir, "podio/index.html");
          const dst = path.resolve(__dirname, "dist/aitrainer/podio/index.html");
          if (fs.existsSync(src)) {
            fs.mkdirSync(path.dirname(dst), { recursive: true });
            // renameSync necesita permiso de BORRADO sobre el destino, y ese
            // archivo puede venir con una ACL restrictiva (solo escritura).
            // Copiar encima SÍ está permitido, así que se usa como respaldo.
            try {
              fs.renameSync(src, dst);
            } catch {
              fs.copyFileSync(src, dst);
              try { fs.rmSync(src, { force: true }); } catch {}
            }
            try { fs.rmSync(nestedDir, { recursive: true, force: true }); } catch {}
            console.log("\n[fix-podio-html-output] moved podio entry to dist/aitrainer/podio/index.html");
          }
        } catch (e) {
          console.warn("\n[fix-podio-html-output] failed:", e);
        }
      },
    } as any,
    podioVersionPlugin,
  ],
  base: "./",
  publicDir: false,
  build: {
    // emptyOutDir desactivado a propósito: un favicon.ico previo en
    // dist/aitrainer/podio quedó con una ACL que impide BORRARLO (solo se puede
    // escribir). Con emptyOutDir el build moría en EPERM. La salida nueva
    // (index.html autocontenido) se escribe encima sin necesidad de vaciar.
    emptyOutDir: false,
    outDir: "dist/aitrainer/podio",
    rollupOptions: {
      input: path.resolve(__dirname, "aitrainer/podio/index.html"),
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "aitrainer/podio/src"),
    },
  },
});
