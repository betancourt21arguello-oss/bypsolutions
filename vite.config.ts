import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const isFormBuild = mode === "form";
  const isCrmAdminBuild = mode === "crm-admin";
  const isCrmPortalBuild = mode === "crm-portal";
  const isPublicTrackBuild = mode === "public-track";

  const baseConfig = {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "src"),
      },
    },
    // Keep publicDir for non-single-file builds to serve static assets
    publicDir: "public", 
  };

  if (isFormBuild) {
    // Single-file build for form (already existing)
    return defineConfig({
      ...baseConfig,
      base: "./",
      plugins: [react(), tailwindcss(), viteSingleFile()],
      build: {
        emptyOutDir: false,
        rollupOptions: {
          input: path.resolve(__dirname, "form.html"),
        },
        outDir: "dist/form",
      },
      publicDir: false, // Public directory not needed for single-file build
    });
  }

  if (isCrmAdminBuild) {
    return defineConfig({
      ...baseConfig,
      base: "/crm/admin/", // Base URL for assets in the admin build
      publicDir: false,
      build: {
        emptyOutDir: false,
        rollupOptions: {
          input: path.resolve(__dirname, "crm/admin/index.html"),
        },
        outDir: "dist/crm/admin",
      },
    });
  }

  if (isCrmPortalBuild) {
    return defineConfig({
      ...baseConfig,
      base: "/crm/", // Base URL for assets in the client portal build
      publicDir: false,
      build: {
        emptyOutDir: false,
        rollupOptions: {
          input: path.resolve(__dirname, "crm/index.html"),
        },
        outDir: "dist/crm",
      },
    });
  }

  if (isPublicTrackBuild) {
    return defineConfig({
      ...baseConfig,
      base: "/track/", // Base URL for assets in the track build
      publicDir: false,
      build: {
        emptyOutDir: false,
        rollupOptions: {
          input: path.resolve(__dirname, "track.html"),
        },
        outDir: "dist/track",
      },
    });
  }

  // Default build (main landing page/quiz)
  return defineConfig({
    ...baseConfig,
    base: "/",
    build: {
      emptyOutDir: false,
    },
  });
});
