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
      name: "fix-bps-el-aicap-2608-html-output",
      writeBundle() {
        try {
          const src = path.resolve(
            __dirname,
            "dist/aitrainer/BPS-EL-AICAP-2608/aitrainer/BPS-EL-AICAP-2608/index.html",
          );
          const dst = path.resolve(__dirname, "dist/aitrainer/BPS-EL-AICAP-2608/index.html");
          if (fs.existsSync(src)) {
            fs.mkdirSync(path.dirname(dst), { recursive: true });
            fs.renameSync(src, dst);
            try { fs.rmdirSync(path.dirname(src)); } catch {}
            console.log("\n[fix-bps-el-aicap-2608-html-output] moved BPS-EL-AICAP-2608 entry to dist/aitrainer/BPS-EL-AICAP-2608/index.html");
          }
        } catch (e) {
          console.warn("\n[fix-bps-el-aicap-2608-html-output] failed:", e);
        }
      },
    } as any,
  ],
  base: "./",
  build: {
    emptyOutDir: true,
    outDir: "dist/aitrainer/BPS-EL-AICAP-2608",
    rollupOptions: {
      input: path.resolve(__dirname, "aitrainer/BPS-EL-AICAP-2608/index.html"),
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "aitrainer/BPS-EL-AICAP-2608/src"),
    },
  },
});
