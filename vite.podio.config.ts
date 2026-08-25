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
        try {
          const nestedDir = path.resolve(__dirname, "dist/aitrainer/podio/aitrainer");
          const src = path.resolve(nestedDir, "podio/index.html");
          const dst = path.resolve(__dirname, "dist/aitrainer/podio/index.html");
          if (fs.existsSync(src)) {
            fs.mkdirSync(path.dirname(dst), { recursive: true });
            fs.renameSync(src, dst);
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
    emptyOutDir: true,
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
