import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Montaje histórico de la app: https://bypsolutionsbpo.com/aitrainer/app/
 * El mismo código se compila también en la raíz del subdominio propio
 * (https://app.bypsolutionsbpo.com/) con vite.app-subdomain.config.ts; en ese
 * caso manifest y sw.js se reescriben de `/aitrainer/app/` a `/` al copiarse.
 * Ver docs/app-subdominio.md.
 */
const DEFAULT_BASE_PATH = "/aitrainer/app/";

function rewriteBase(content: string, basePath: string) {
  if (basePath === DEFAULT_BASE_PATH) return content;
  return content.split(DEFAULT_BASE_PATH).join(basePath);
}

function copyFileSafe(src: string, dest: string) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

function copyDirSafe(srcDir: string, destDir: string) {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir)) {
    const srcPath = path.join(srcDir, entry);
    const destPath = path.join(destDir, entry);
    if (fs.statSync(srcPath).isDirectory()) {
      copyDirSafe(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

/**
 * Copia manifest, service worker e iconos PWA reutilizando el set oficial de
 * portal-app (sin duplicar binarios en el repositorio).
 */
function pwaAssetsPlugin(BASE_PATH: string) {
  const appPublic = path.resolve(__dirname, "aitrainer/app/public");
  const sharedPublic = path.resolve(__dirname, "portal-app/public");
  const sharedIcons = path.join(sharedPublic, "materials/iconspwa");
  const faviconSrc = path.join(sharedPublic, "favicon.ico");
  const logoSrc = path.join(sharedIcons, "android/launchericon-192x192.png");
  let outDir = "";

  function copyTextWithBase(src: string, dest: string) {
    if (!fs.existsSync(src)) return;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, rewriteBase(fs.readFileSync(src, "utf8"), BASE_PATH));
  }

  return {
    name: "aitrainer-app-pwa-assets",
    configResolved(cfg: { build: { outDir: string } }) {
      outDir = cfg.build.outDir;
    },
    configureServer(server: {
      middlewares: {
        use: (
          fn: (
            req: { url?: string },
            res: { setHeader: (k: string, v: string) => void; end: (data?: string) => void },
            next: () => void,
          ) => void,
        ) => void;
      };
    }) {
      server.middlewares.use((req, res, next) => {
        const cleanUrl = (req.url || "").split("?")[0];
        const rel = cleanUrl.startsWith(BASE_PATH) ? cleanUrl.slice(BASE_PATH.length) : cleanUrl.replace(/^\//, "");
        if (rel === "favicon.ico" && fs.existsSync(faviconSrc)) {
          res.setHeader("Content-Type", "image/x-icon");
          fs.createReadStream(faviconSrc).pipe(res as unknown as NodeJS.WritableStream);
          return;
        }
        if (rel === "logo.png" && fs.existsSync(logoSrc)) {
          res.setHeader("Content-Type", "image/png");
          fs.createReadStream(logoSrc).pipe(res as unknown as NodeJS.WritableStream);
          return;
        }
        if (rel === "manifest.webmanifest") {
          const p = path.join(appPublic, "manifest.webmanifest");
          if (fs.existsSync(p)) {
            res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
            res.end(rewriteBase(fs.readFileSync(p, "utf8"), BASE_PATH));
            return;
          }
        }
        if (rel === "sw.js") {
          const p = path.join(appPublic, "sw.js");
          if (fs.existsSync(p)) {
            res.setHeader("Content-Type", "application/javascript; charset=utf-8");
            res.end(rewriteBase(fs.readFileSync(p, "utf8"), BASE_PATH));
            return;
          }
        }
        if (rel.startsWith("icons/")) {
          const candidate = path.resolve(sharedIcons, rel.slice("icons/".length));
          if (candidate.startsWith(sharedIcons) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
            res.setHeader("Content-Type", "image/png");
            fs.createReadStream(candidate).pipe(res as unknown as NodeJS.WritableStream);
            return;
          }
        }
        next();
      });
    },
    closeBundle() {
      if (!outDir) return;
      copyTextWithBase(path.join(appPublic, "manifest.webmanifest"), path.join(outDir, "manifest.webmanifest"));
      copyTextWithBase(path.join(appPublic, "sw.js"), path.join(outDir, "sw.js"));
      copyFileSafe(faviconSrc, path.join(outDir, "favicon.ico"));
      copyFileSafe(logoSrc, path.join(outDir, "logo.png"));
      copyDirSafe(path.join(sharedIcons, "android"), path.join(outDir, "icons/android"));
      copyFileSafe(path.join(sharedIcons, "ios/152.png"), path.join(outDir, "icons/ios/152.png"));
      copyFileSafe(path.join(sharedIcons, "ios/167.png"), path.join(outDir, "icons/ios/167.png"));
      copyFileSafe(path.join(sharedIcons, "ios/180.png"), path.join(outDir, "icons/ios/180.png"));
    },
  };
}

export interface AppConfigOptions {
  basePath: string;
  outDir: string;
}

export function createAppConfig({ basePath, outDir }: AppConfigOptions) {
  const apiProxyTarget = process.env.VITE_APP_API_PROXY || "";

  return defineConfig({
    root: path.resolve(__dirname, "aitrainer/app"),
    base: basePath,
    publicDir: false,
    plugins: [react(), tailwindcss(), pwaAssetsPlugin(basePath)],
    server: {
      host: "0.0.0.0",
      port: 5178,
      allowedHosts: true,
      proxy: apiProxyTarget
        ? {
            [`${basePath}api`]: {
              target: apiProxyTarget,
              changeOrigin: true,
            },
          }
        : undefined,
    },
    preview: {
      host: "0.0.0.0",
      port: 4178,
      allowedHosts: true,
    },
    build: {
      emptyOutDir: true,
      outDir,
      rollupOptions: {
        input: path.resolve(__dirname, "aitrainer/app/index.html"),
      },
    },
    resolve: {
      dedupe: ["react", "react-dom"],
      alias: {
        "@": path.resolve(__dirname, "aitrainer/app/src"),
      },
    },
  });
}

export default createAppConfig({
  basePath: process.env.APP_BASE_PATH || DEFAULT_BASE_PATH,
  outDir: path.resolve(__dirname, "dist/aitrainer/app"),
});
