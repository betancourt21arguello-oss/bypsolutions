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
      name: "fix-entrena-la-ia-hoy-html-output",
      writeBundle() {
        try {
          const src = path.resolve(
            __dirname,
            "dist/aitrainer/entrena-la-ia-hoy/aitrainer/entrena-la-ia-hoy/index.html",
          );
          const dst = path.resolve(__dirname, "dist/aitrainer/entrena-la-ia-hoy/index.html");
          if (fs.existsSync(src)) {
            fs.mkdirSync(path.dirname(dst), { recursive: true });
            fs.renameSync(src, dst);
            try { fs.rmdirSync(path.dirname(src)); } catch {}
            console.log("\n[fix-entrena-la-ia-hoy-html-output] moved entrena-la-ia-hoy entry to dist/aitrainer/entrena-la-ia-hoy/index.html");
          }
        } catch (e) {
          console.warn("\n[fix-entrena-la-ia-hoy-html-output] failed:", e);
        }
      },
    } as any,
  ],
  base: "./",
  build: {
    emptyOutDir: false,
    outDir: "dist/aitrainer/entrena-la-ia-hoy",
    rollupOptions: {
      input: path.resolve(__dirname, "aitrainer/entrena-la-ia-hoy/index.html"),
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "aitrainer/entrena-la-ia-hoy"),
    },
  },
});
