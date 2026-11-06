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
      name: "fix-recruitment-admin-html-output",
      writeBundle() {
        try {
          const src = path.resolve(__dirname, "dist/aitrainer/recruitment-admin/aitrainer/recruitment-admin/index.html");
          const dst = path.resolve(__dirname, "dist/aitrainer/recruitment-admin/index.html");
          if (fs.existsSync(src)) {
            fs.mkdirSync(path.dirname(dst), { recursive: true });
            fs.renameSync(src, dst);
            try { fs.rmdirSync(path.dirname(src)); } catch {}
            console.log("\n[fix-recruitment-admin-html-output] moved admin entry to dist/aitrainer/recruitment-admin/index.html");
          }
        } catch (e) {
          console.warn("\n[fix-recruitment-admin-html-output] failed:", e);
        }
      },
    } as any,
  ],
  base: "./",
  build: {
    emptyOutDir: false,
    outDir: "dist/aitrainer/recruitment-admin",
    rollupOptions: {
      input: path.resolve(__dirname, "aitrainer/recruitment-admin/index.html"),
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "aitrainer/recruitment-admin"),
    },
  },
});
