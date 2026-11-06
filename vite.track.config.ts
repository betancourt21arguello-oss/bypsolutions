import path from "path";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Compiles the standalone activity tracker into dist/track/track.js so the
// browser can load it as a real JS module from /track/index.html.
// emptyOutDir: false preserves the existing dist/ contents.
export default defineConfig({
  build: {
    outDir: "dist/track",
    emptyOutDir: false,
    publicDir: false,
    rollupOptions: {
      input: path.resolve(__dirname, "src/track/track.ts"),
      output: {
        entryFileNames: "track.js",
      },
    },
  },
});
