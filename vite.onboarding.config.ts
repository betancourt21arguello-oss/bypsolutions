import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { defineConfig } from 'vite';

const root = path.dirname(fileURLToPath(import.meta.url));
export default defineConfig({
  root: path.resolve(root, 'aitrainer/onboarding'),
  base: './',
  plugins: [react(), tailwindcss(), viteSingleFile()],
  build: {
    emptyOutDir: false,
    outDir: path.resolve(root, 'dist/aitrainer/onboarding'),
    rollupOptions: { input: path.resolve(root, 'aitrainer/onboarding/index.html') },
  },
});
