import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import postcss from 'postcss';

export default defineConfig({
  plugins: [react()],
  css: {
    postcss: {
      plugins: [
        postcss.plugin('tailwind', () => {
          // Custom postcss plugin if needed
        }),
      ],
      postcssOptions: {
        plugins: [
          require('tailwindcss')('./tailwind.config.cjs'),
          require('autoprefixer')(),
        ],
      },
    },
  },
});