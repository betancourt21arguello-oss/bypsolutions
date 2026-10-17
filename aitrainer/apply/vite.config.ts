import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

const rootDir = path.resolve(__dirname, '../../');

export default defineConfig({
  plugins: [react()],
  base: '/aitrainer/apply/',
  build: {
    outDir: path.resolve(rootDir, 'dist/aitrainer/apply'),
    rollupOptions: {
      input: path.resolve(__dirname, 'index.html'),
    },
  },
  optimizeDeps: {
    include: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'clsx', 'lucide-react'],
  },
});
