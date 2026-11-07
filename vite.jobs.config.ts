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
      name: "fix-jobs-html-output",
      writeBundle() {
        try {
          const src = path.resolve(
            __dirname,
            "dist/aitrainer/jobs/aitrainer/jobs/index.html",
          );
          const dst = path.resolve(__dirname, "dist/aitrainer/jobs/index.html");
          if (fs.existsSync(src)) {
            fs.mkdirSync(path.dirname(dst), { recursive: true });
            fs.renameSync(src, dst);
            try { fs.rmdirSync(path.dirname(src)); } catch {}
            console.log("\n[fix-jobs-html-output] moved jobs entry to dist/aitrainer/jobs/index.html");
          }
        } catch (e) {
          console.warn("\n[fix-jobs-html-output] failed:", e);
        }
      },
    } as any,
  ],
  base: "./",
  build: {
    emptyOutDir: true,
    outDir: "dist/aitrainer/jobs",
    rollupOptions: {
      input: path.resolve(__dirname, "aitrainer/jobs/index.html"),
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "aitrainer/jobs/src"),
    },
  },
});