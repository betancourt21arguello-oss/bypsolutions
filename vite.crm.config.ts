import path from "path";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "fix-crm-html-output",
      writeBundle() {
        try {
          const src = path.resolve(__dirname, "dist/aitrainer/crm/aitrainer/crm/index.html");
          const dst = path.resolve(__dirname, "dist/aitrainer/crm/index.html");
          if (fs.existsSync(src)) {
            fs.mkdirSync(path.dirname(dst), { recursive: true });
            fs.renameSync(src, dst);
            try { fs.rmdirSync(path.dirname(src)); } catch {}
            console.log("\n[fix-crm-html-output] moved CRM entry to dist/aitrainer/crm/index.html");
          }
        } catch (e) {
          console.warn("\n[fix-crm-html-output] failed:", e);
        }
      },
    } as any,
  ],
  base: "https://bypsolutionsbpo.com/aitrainer/crm/",
  publicDir: path.resolve(__dirname, "aitrainer/media"),
  build: {
    emptyOutDir: false,
    outDir: "dist/aitrainer/crm",
    rollupOptions: {
      input: path.resolve(__dirname, "aitrainer/crm/index.html"),
      output: {
        assetFileNames: "assets/[name].[ext]",
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
});
