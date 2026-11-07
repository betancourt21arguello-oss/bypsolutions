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
      name: "fix-manual-html-output",
      writeBundle() {
        try {
          const src = path.resolve(
            __dirname,
            "dist/aitrainer/manual/aitrainer/manual/index.html",
          );
          const dst = path.resolve(__dirname, "dist/aitrainer/manual/index.html");
          if (fs.existsSync(src)) {
            fs.mkdirSync(path.dirname(dst), { recursive: true });
            fs.renameSync(src, dst);
            try { fs.rmdirSync(path.dirname(src)); } catch {}
            console.log("\n[fix-manual-html-output] moved manual entry to dist/aitrainer/manual/index.html");
          }
        } catch (e) {
          console.warn("\n[fix-manual-html-output] failed:", e);
        }
      },
    } as any,
  ],
  base: "./",
  build: {
    emptyOutDir: true,
    outDir: "dist/aitrainer/manual",
    rollupOptions: {
      input: path.resolve(__dirname, "aitrainer/manual/index.html"),
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "aitrainer/manual/src"),
    },
  },
});
