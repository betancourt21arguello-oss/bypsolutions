import path from "path";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Build del portal "Informe Diario de Rendimiento" -> dist/aitrainer/informediario/
 *
 * Mismo patron que vite.podio.config.ts: bundle autocontenido (viteSingleFile)
 * para que sea un solo index.html servible por Cloudflare Pages, base relativa
 * (funciona igual en /aitrainer/informediario/ que en file://) y outDir propio
 * para no pisar el resto del deploy.
 */
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    viteSingleFile(),
    {
      name: "fix-informediario-html-output",
      writeBundle() {
        // El favicon tiene que quedar junto al index.html para que resuelva el
        // <link rel="icon"> cuando se sirve desde /aitrainer/informediario/.
        try {
          const dir = path.resolve(__dirname, "dist/aitrainer/informediario");
          fs.mkdirSync(dir, { recursive: true });
          fs.copyFileSync(
            path.resolve(__dirname, "favicon.ico"),
            path.resolve(dir, "favicon.ico")
          );
        } catch (e) {
          console.warn("\n[fix-informediario-html-output] favicon copy failed:", e);
        }
        // Defensa contra el anidamiento dist/aitrainer/informediario/aitrainer/...:
        // si un build previo dejo la entrada anidada, se sube a la raiz del outDir.
        try {
          const nestedDir = path.resolve(__dirname, "dist/aitrainer/informediario/aitrainer");
          const src = path.resolve(nestedDir, "informediario/index.html");
          const dst = path.resolve(__dirname, "dist/aitrainer/informediario/index.html");
          if (fs.existsSync(src)) {
            fs.mkdirSync(path.dirname(dst), { recursive: true });
            try {
              fs.renameSync(src, dst);
            } catch {
              // renameSync necesita permiso de BORRADO sobre el destino, y ese
              // archivo puede venir con una ACL restrictiva. Copiar encima si
              // esta permitido, asi que se usa como respaldo.
              fs.copyFileSync(src, dst);
              try { fs.rmSync(src, { force: true }); } catch {}
            }
            try { fs.rmSync(nestedDir, { recursive: true, force: true }); } catch {}
            console.log("\n[fix-informediario-html-output] entrada anidada movida a dist/aitrainer/informediario/index.html");
          }
        } catch (e) {
          console.warn("\n[fix-informediario-html-output] failed:", e);
        }
      },
    } as any,
  ],
  base: "./",
  publicDir: false,
  build: {
    // emptyOutDir desactivado a proposito, igual que en el podio: un
    // favicon.ico previo en el outDir puede quedar con una ACL que impide
    // BORRARLO (solo escribir) y el build moriria en EPERM.
    emptyOutDir: false,
    outDir: "dist/aitrainer/informediario",
    rollupOptions: {
      input: path.resolve(__dirname, "aitrainer/informediario/index.html"),
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "aitrainer/informediario/src"),
    },
  },
});
