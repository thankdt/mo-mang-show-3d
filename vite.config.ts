import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const huyProxyTarget = env.VITE_HUY_PROXY_TARGET || process.env.VITE_HUY_PROXY_TARGET || 'http://127.0.0.1:4000';
  const remoteOriginHeaders = /^https:\/\//i.test(huyProxyTarget)
    ? { origin: new URL(huyProxyTarget).origin }
    : undefined;

  return {
  base: env.VITE_BASE_PATH || process.env.VITE_BASE_PATH || '/',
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
        target: huyProxyTarget,
        changeOrigin: true,
        secure: true,
        ...(remoteOriginHeaders ? { headers: remoteOriginHeaders } : {}),
      },
      '/socket.io': {
        target: huyProxyTarget,
        ws: true,
        changeOrigin: true,
        secure: true,
        ...(remoteOriginHeaders ? { headers: remoteOriginHeaders } : {}),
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
    modulePreload: {
      resolveDependencies(_filename, deps) {
        // Never preload heavy 3D engine / admin / modal chunks on initial HTML load
        // so Mobile (<1024px) paints the Show Picker & 2D Floorplan with ZERO Three.js download!
        return deps.filter(
          (dep) =>
            !/(^|\/)(three|r3f|drei|postfx|MoMangCanvas|PineForest|AdminPortal|SecondaryViews|BookingModal|SeatComparisonModal|socket\.io)-/.test(
              dep
            )
        );
      },
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Keep Vite's dynamic-import preload helper & shared Babel helpers in 'vendor'
          // so Rollup NEVER hoists them into 'drei' (which would force index.js to load 1MB of Three.js on mobile!)
          if (
            id.includes('vite/preload-helper') ||
            id.includes('commonjsHelpers') ||
            id.includes('/@babel/runtime/')
          ) {
            return 'vendor';
          }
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
  };
});
