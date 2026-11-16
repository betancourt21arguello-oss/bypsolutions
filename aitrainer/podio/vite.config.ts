import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';
import fs from 'fs';

const VERSION = Date.now().toString();

const versionPlugin = {
  name: 'version-plugin',
  closeBundle: async () => {
    const outDir = path.resolve(__dirname, 'dist');
    const publicDir = path.resolve(__dirname, 'public');

    // Copy public/ to dist/
    if (fs.existsSync(publicDir)) {
      fs.cpSync(publicDir, outDir, { recursive: true, force: true });
    }

    // Replace __BUILD_VERSION__ in sw.js
    const swPath = path.join(outDir, 'sw.js');
    if (fs.existsSync(swPath)) {
      let sw = fs.readFileSync(swPath, 'utf-8');
      sw = sw.replace(/__BUILD_VERSION__/g, VERSION);
      fs.writeFileSync(swPath, sw);
    }

    // Replace __BUILD_VERSION__ in index.html (SW registration URL)
    const htmlPath = path.join(outDir, 'index.html');
    if (fs.existsSync(htmlPath)) {
      let html = fs.readFileSync(htmlPath, 'utf-8');
      html = html.replace(/__BUILD_VERSION__/g, VERSION);
      fs.writeFileSync(htmlPath, html);
    }

    // Generate version.json for cache-busting checks
    fs.writeFileSync(
      path.join(outDir, 'version.json'),
      JSON.stringify({ version: VERSION, builtAt: new Date().toISOString() })
    );
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss(), versionPlugin],
  base: '/aitrainer/podio/',
  // Leer .env de la raiz del repo (allí viven VITE_SUPABASE_URL /
  // VITE_SUPABASE_ANON_KEY). Sin esto, Vite lee el .env de aitrainer/podio/
  // que esta vacio y las variables quedan sin inyectar en el bundle.
  envDir: path.resolve(__dirname, '../..'),
  resolve: {
    dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  optimizeDeps: {
    include: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
  },
  build: {
    sourcemap: false,
    minify: 'esbuild',
    cssCodeSplit: true,
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (id.includes('node_modules')) {
            if (id.includes('react') || id.includes('react-dom')) return 'vendor-react';
            if (id.includes('lucide-react')) return 'vendor-lucide';
            if (id.includes('@supabase')) return 'vendor-supabase';
            if (id.includes('canvas-confetti') || id.includes('framer-motion')) return 'vendor-animation';
            return 'vendor';
          }
        },
      },
    },
  },
});
