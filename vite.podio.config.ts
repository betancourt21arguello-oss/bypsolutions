import path from "path";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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
