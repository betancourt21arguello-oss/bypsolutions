import path from "path";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig({
  plugins: [viteSingleFile()],
  base: './',
  build: {
    emptyOutDir: false,
    rollupOptions: {
      input: path.resolve(__dirname, "crm/index.html"),
    },
  },
});
