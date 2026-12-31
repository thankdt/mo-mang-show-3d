/**
 * Standalone Ultra-Lightweight OG Preview Sidecar Server for VPS + Caddy (`momangshow.vn`)
 * - Dedicated process (~35MB RAM, zero SQLite/PayOS/WS overhead) listening on 127.0.0.1:4002
 * - Serves:
 *   1. GET /og/show/:slug.jpg -> Auto-composed 1200x630 JPEG poster card (RAM + disk cached)
 *   2. GET /og/blog/:slug.jpg -> Auto-composed 1200x630 JPEG blog cover card
 *   3. GET /og/health & /og/inspect -> Health check & QA inspection
 *   4. GET /* -> dist/index.html with dynamically injected Open Graph / Twitter Card meta tags
 *
 * Caddy forwards ONLY `/og/*` and social/search crawler User-Agents (Zalo, Facebook, Messenger,
 * Telegram, WhatsApp, iMessage, Twitter, Googlebot...) to this sidecar — real ticket buyers
 * keep hitting static dist/ directly from Caddy at 0ms extra latency!
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createOgPreviewSystem } from './og/ogMiddleware.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

// Load .env if present (without overriding existing process.env)
const ENV_PATH = path.join(ROOT_DIR, '.env');
if (fs.existsSync(ENV_PATH)) {
  const lines = fs.readFileSync(ENV_PATH, 'utf-8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const k = line.slice(0, eq).trim();
    const v = line.slice(eq + 1).trim();
    if (process.env[k] === undefined) {
      process.env[k] = v;
    }
  }
}

const PORT = Number(process.env.OG_PORT || 4002);
const HOST = process.env.OG_HOST || '127.0.0.1';
const PUBLIC_ORIGIN = process.env.PUBLIC_BASE_URL || 'https://momangshow.vn';
const OG_API_BASE_URL = process.env.OG_API_BASE_URL || process.env.VITE_API_URL || `${PUBLIC_ORIGIN.replace(/\/+$/, '')}/api/v1`;
const DIST_INDEX_PATH = process.env.OG_INDEX_HTML_PATH
  ? path.resolve(process.env.OG_INDEX_HTML_PATH)
  : path.join(ROOT_DIR, 'dist', 'index.html');

export function createStandaloneOgApp(overrides = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const ogSystem = createOgPreviewSystem({
    rootDir: ROOT_DIR,
    publicOrigin: overrides.publicOrigin || PUBLIC_ORIGIN,
    apiBaseUrl: overrides.apiBaseUrl || OG_API_BASE_URL,
    internalMediaOrigin: overrides.internalMediaOrigin ?? process.env.OG_INTERNAL_MEDIA_ORIGIN ?? '',
    htmlPaths: overrides.htmlPaths || [DIST_INDEX_PATH, path.join(ROOT_DIR, 'index.html')],
    fetchImpl: overrides.fetchImpl,
    cacheDir: overrides.cacheDir,
    allowedHosts: overrides.allowedHosts,
  });

  app.use('/og', ogSystem.router);
  app.get('*', ogSystem.handleSpaHtmlRequest);

  app.use((err, _req, res, _next) => {
    console.error('[OG Server Error]', err?.message || err);
    res.status(500).type('text/plain').send('Internal OG server error');
  });

  return { app, ogSystem };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const { app } = createStandaloneOgApp();
  const server = http.createServer(app);
  server.listen(PORT, HOST, () => {
    console.log(`[MoMang OG Server] Listening on http://${HOST}:${PORT}`);
    console.log(`[MoMang OG Server] Public origin: ${PUBLIC_ORIGIN} | Upstream API: ${OG_API_BASE_URL}`);
  });
}
