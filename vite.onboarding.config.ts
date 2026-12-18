import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

const root = path.dirname(fileURLToPath(import.meta.url));
export default defineConfig({
  root: path.resolve(root, 'aitrainer/onboarding'),
  base: '/aitrainer/onboarding/',
  plugins: [react(), tailwindcss()],
  build: {
    emptyOutDir: false,
    outDir: path.resolve(root, 'dist/aitrainer/onboarding'),
    rollupOptions: { input: path.resolve(root, 'aitrainer/onboarding/index.html') },
  },
});
