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
      name: "fix-crm-html-output",
      writeBundle() {
        try {
          const candidates = [
            path.resolve(__dirname, "dist/aitrainer/crm/aitrainer/crm/index.html"),
            path.resolve(__dirname, "dist/aitrainer/crm/index.html"),
          ];
          for (const src of candidates) {
            if (!fs.existsSync(src)) continue;
            const dst = path.resolve(__dirname, "dist/aitrainer/crm/index.html");
            if (src === dst) break;
            fs.mkdirSync(path.dirname(dst), { recursive: true });
            if (fs.existsSync(dst)) fs.unlinkSync(dst);
            fs.renameSync(src, dst);
            console.log(`\n[fix-crm-html-output] moved CRM entry → ${dst}`);
            break;
          }
          const nested = path.resolve(__dirname, "dist/aitrainer/crm/aitrainer");
          if (fs.existsSync(nested)) fs.rmSync(nested, { recursive: true, force: true });
          const assets = path.resolve(__dirname, "dist/aitrainer/crm/assets");
          if (fs.existsSync(assets)) fs.rmSync(assets, { recursive: true, force: true });
        } catch (e) {
          console.warn("\n[fix-crm-html-output] failed:", e);
        }
      },
    } as any,
  ],
  base: "https://bypsolutionsbpo.com/aitrainer/crm/",
  build: {
    emptyOutDir: false,
    outDir: "dist/aitrainer/crm",
    rollupOptions: {
      input: path.resolve(__dirname, "aitrainer/crm/index.html"),
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
});
