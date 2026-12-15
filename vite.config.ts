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
        manualChunks: {
          icons: ['lucide-react'],
          three: ['three'],
          r3f: ['@react-three/fiber', 'zustand'],
          drei: ['@react-three/drei'],
          postfx: ['@react-three/postprocessing', 'postprocessing'],
        },
      },
    },
  },
});
