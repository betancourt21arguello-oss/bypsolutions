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
      name: "fix-crm-portal-html-output",
      writeBundle() {
        try {
          const src = path.resolve(__dirname, "dist/crm/portal/crm-portal/index.html");
          const dst = path.resolve(__dirname, "dist/crm/portal/index.html");
          if (fs.existsSync(src)) {
            fs.mkdirSync(path.dirname(dst), { recursive: true });
            fs.renameSync(src, dst);
            try { fs.rmdirSync(path.dirname(src)); } catch {}
            console.log("\n[fix-crm-portal-html-output] moved CRM portal entry to dist/crm/portal/index.html");
          }
        } catch (e) {
          console.warn("\n[fix-crm-portal-html-output] failed:", e);
        }
      },
    } as any,
  ],
  base: "https://bypsolutionsbpo.com/crm/portal/",
  build: {
    emptyOutDir: false,
    outDir: "dist/crm/portal",
    rollupOptions: {
      input: path.resolve(__dirname, "crm-portal/index.html"),
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
});