import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: process.env.VITE_BASE_PATH || '/',
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // Allow constrained or automated environments to disable hot reload.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching with HMR to reduce idle CPU usage in those environments.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
