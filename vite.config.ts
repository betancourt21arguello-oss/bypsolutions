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

  const baseConfig = {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "src"),
      },
    },
  };

  if (isFormBuild) {
    // Single-file build for form — output to root as form.html
    return defineConfig({
      ...baseConfig,
      base: "./",
      plugins: [react(), tailwindcss(), viteSingleFile()],
      build: {
        rollupOptions: {
          input: path.resolve(__dirname, "form.html"),
        },
        outDir: "dist",
      },
      publicDir: false,
    });
  }

  return defineConfig({
    ...baseConfig,
    base: "/",
  });
});