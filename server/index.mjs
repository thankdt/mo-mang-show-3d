/**
 * Mơ Màng Show Tam Đảo — Production-Hardened Commercial Ticketing, PayOS, Zalo OA/Gmail, Admin CMS & Mobile Check-in Server
 * - Security headers + configurable CORS whitelist
 * - Audience-scoped WebSocket (/ws?token=<jwt> for staff events; public sockets ONLY get seat/show availability!)
 * - Serves built dist/ directly on VPS single-process PM2 deploy
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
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

import { DB_PATH, db, serializeShowRow } from './db.mjs';
import { extractUserFromTokenString } from './auth.mjs';
import { buildCorsOptions, securityHeadersMiddleware } from './security.mjs';
import { purgeExpiredLocksAndOrders, setBroadcaster } from './orderService.mjs';
import { createPublicRouter } from './routes/publicRoutes.mjs';
import { createAdminRouter } from './routes/adminRoutes.mjs';
import { createCheckinRouter } from './routes/checkinRoutes.mjs';
import { createOgPreviewSystem } from './og/ogMiddleware.mjs';

const PORT = Number(process.env.PORT || 4001);
const HOST = process.env.HOST || '0.0.0.0';

const app = express();
app.set('trust proxy', 1);
app.use(securityHeadersMiddleware);
app.use(cors(buildCorsOptions()));
app.use(express.json({ limit: '5mb' }));

// Serve uploaded show posters directly in both dev & production VPS modes
const UPLOADS_DIR = path.join(ROOT_DIR, 'public', 'images', 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
app.use('/images/uploads', express.static(UPLOADS_DIR, { maxAge: '7d' }));

// Mount modular API routers
app.use('/api', createPublicRouter());
app.use('/api/admin', createAdminRouter());
app.use('/api', createCheckinRouter());

// Always return clean JSON for any unhandled API errors (never HTML stack pages)
app.use('/api', (err, _req, res, _next) => {
  console.error('[API Error]', err);
  res.status(500).json({ ok: false, error: err?.message || 'Lỗi máy chủ nội bộ.' });
});

// Lightweight built-in gzip compression for static assets & JSON APIs (cuts 6.6MB local/VPS payload -> ~1.2MB!)
const COMPRESSIBLE_RE = /text\/|javascript|json|svg\+xml|model\/gltf-binary|wasm/i;
app.use((req, res, next) => {
  const accept = String(req.headers['accept-encoding'] || '');
  if (!accept.includes('gzip') || req.method === 'HEAD' || req.path.startsWith('/ws')) return next();

  const origEnd = res.end.bind(res);
  const origWrite = res.write.bind(res);
  const chunks = [];
  let bypassed = false;

  const shouldCompress = () => {
    if (res.headersSent) return false;
    const ct = String(res.getHeader('content-type') || '');
    const ce = res.getHeader('content-encoding');
    return !ce && COMPRESSIBLE_RE.test(ct);
  };

  res.write = (chunk, encoding, cb) => {
    if (bypassed) return origWrite(chunk, encoding, cb);
    if (!shouldCompress()) {
      bypassed = true;
      return origWrite(chunk, encoding, cb);
    }
    if (chunk) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, typeof encoding === 'string' ? encoding : 'utf8'));
    }
    const done = typeof encoding === 'function' ? encoding : cb;
    if (typeof done === 'function') done();
    return true;
  };

  res.end = (chunk, encoding, cb) => {
    if (bypassed) return origEnd(chunk, encoding, cb);
    const done = typeof chunk === 'function' ? chunk : typeof encoding === 'function' ? encoding : cb;
    if (!shouldCompress()) {
      bypassed = true;
      return origEnd(chunk, encoding, cb);
    }
    if (chunk && typeof chunk !== 'function') {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, typeof encoding === 'string' ? encoding : 'utf8'));
    }
    const raw = Buffer.concat(chunks);
    if (raw.length < 1024) {
      res.setHeader('Content-Length', raw.length);
      return origEnd(raw, done);
    }
    zlib.gzip(raw, { level: 6 }, (err, gz) => {
      if (err) return origEnd(raw, done);
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Length', gz.length);
      origEnd(gz, done);
    });
    return res;
  };
  next();
});

// Dynamic Open Graph preview routes (/og/show/:slug.jpg, /og/blog/:slug.jpg) + SPA HTML meta injection
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const ogSystem = createOgPreviewSystem({
  rootDir: ROOT_DIR,
  publicOrigin: process.env.PUBLIC_BASE_URL || 'https://momangshow.vn',
  apiBaseUrl: process.env.OG_API_BASE_URL || process.env.VITE_API_URL || '',
  internalMediaOrigin: process.env.OG_INTERNAL_MEDIA_ORIGIN || '',
  htmlPaths: [path.join(DIST_DIR, 'index.html'), path.join(ROOT_DIR, 'index.html')],
  localShowLookup(slugOrId) {
    const needle = String(slugOrId || '').trim().toLowerCase();
    if (!needle) return null;
    const row = db
      .prepare('SELECT * FROM shows WHERE LOWER(slug) = ? OR LOWER(id) = ? LIMIT 1')
      .get(needle, needle);
    return row ? serializeShowRow(row) : null;
  },
});

app.use('/og', ogSystem.router);

// In VPS production mode (when dist/ exists), serve the SPA frontend directly from Express too!
if (fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  app.use('/assets', express.static(path.join(DIST_DIR, 'assets'), { maxAge: '365d', immutable: true }));
  app.use(express.static(DIST_DIR, { maxAge: '7d', index: false }));
  app.get('*', ogSystem.handleSpaHtmlRequest);
}

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

// Authenticate staff/admin WebSocket clients via ?token=<JWT> so PII/check-in events NEVER leak to public visitors!
wss.on('connection', (ws, req) => {
  try {
    const url = new URL(req.url || '/ws', 'http://localhost');
    const token = url.searchParams.get('token') || '';
    const authUser = token ? extractUserFromTokenString(token) : null;
    ws.isStaff = Boolean(authUser);
    ws.staffRole = authUser?.role || null;
  } catch {
    ws.isStaff = false;
    ws.staffRole = null;
  }
});

setBroadcaster((eventObj, audience = 'staff') => {
  const payload = JSON.stringify(eventObj);
  for (const client of wss.clients) {
    if (client.readyState !== 1) continue;
    if (audience === 'staff' && !client.isStaff) continue;
    client.send(payload);
  }
});

// Run initial lifecycle & lock sweep on startup, then every 10s
try {
  purgeExpiredLocksAndOrders();
} catch (err) {
  console.error('[Startup Sweep] Error:', err.message);
}
setInterval(() => {
  try {
    purgeExpiredLocksAndOrders();
  } catch (err) {
    console.error('[Sweep] Error:', err.message);
  }
}, 10_000);

server.listen(PORT, HOST, () => {
  console.log(`[MoMang Platform Server] Listening on http://${HOST}:${PORT} (WS: /ws)`);
  console.log(`[MoMang Platform Server] SQLite DB: ${DB_PATH}`);
});
