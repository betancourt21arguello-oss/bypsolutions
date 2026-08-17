import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Serve and bundle favicon.ico without enabling publicDir (which would clobber
// the built index.html with the stray public/index.html).
function faviconPlugin() {
  const faviconSrc = path.resolve(__dirname, "portal-app/public/favicon.ico");
  let outDir = "";
  return {
    name: "portal-favicon",
    configResolved(cfg) {
      outDir = cfg.build.outDir;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url === "/favicon.ico" && fs.existsSync(faviconSrc)) {
          res.setHeader("Content-Type", "image/x-icon");
          fs.createReadStream(faviconSrc).pipe(res);
          return;
        }
        next();
      });
    },
    closeBundle() {
      if (!outDir || !fs.existsSync(faviconSrc)) return;
      try {
        fs.mkdirSync(outDir, { recursive: true });
        fs.copyFileSync(faviconSrc, path.join(outDir, "favicon.ico"));
      } catch (e) {
        console.warn("favicon copy skipped:", e);
      }
    },
  };
}

export default defineConfig({
  root: path.resolve(__dirname, "portal-app"),
  plugins: [react(), tailwindcss(), faviconPlugin()],
  base: "/portal-app/",
  publicDir: false,
  build: {
    emptyOutDir: false,
    outDir: path.resolve(__dirname, "dist/portal-app"),
    rollupOptions: {
      input: path.resolve(__dirname, "portal-app/index.html"),
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "portal-app/src"),
    },
  },
});
