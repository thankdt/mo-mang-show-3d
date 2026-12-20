import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  base: './',
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api/v1': {
        target: process.env.VITE_HUY_PROXY_TARGET || 'http://127.0.0.1:4000',
        changeOrigin: true,
      },
      '/socket.io': {
        target: process.env.VITE_HUY_PROXY_TARGET || 'http://127.0.0.1:4000',
        ws: true,
        changeOrigin: true,
      },
      '/api': {
        target: 'http://127.0.0.1:4001',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://127.0.0.1:4001',
        ws: true,
      },
    },
  },
  build: {
    target: 'es2020',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (
            id.includes('/react/') ||
            id.includes('/react-dom/') ||
            id.includes('/scheduler/') ||
            id.includes('/use-sync-external-store/') ||
            id.includes('/zustand/') ||
            id.includes('/clsx/')
          ) {
            return 'vendor';
          }
          if (id.includes('/lucide-react/')) return 'icons';
          if (id.includes('/@react-three/postprocessing/') || id.includes('/postprocessing/')) {
            return 'postfx';
          }
          if (id.includes('/@react-three/drei/') || id.includes('/three-stdlib/') || id.includes('/maath/')) {
            return 'drei';
          }
          if (id.includes('/@react-three/fiber/')) return 'r3f';
          if (id.includes('/three/')) return 'three';
          return undefined;
        },
      },
    },
  },
});
