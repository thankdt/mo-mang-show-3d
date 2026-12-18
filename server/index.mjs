/**
 * Mơ Màng Show Tam Đảo — Full Commercial Ticketing, PayOS, Zalo OA/Gmail, Admin CMS & Mobile Check-in Server
 * Ready for both Local Demo (paired with Vite HMR) and Production VPS (serves built dist/ + API + WebSocket).
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';

// Load local .env if present (zero extra dependency required!)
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

import { DB_PATH } from './db.mjs';
import { purgeExpiredLocksAndOrders, setBroadcaster } from './orderService.mjs';
import { createPublicRouter } from './routes/publicRoutes.mjs';
import { createAdminRouter } from './routes/adminRoutes.mjs';
import { createCheckinRouter } from './routes/checkinRoutes.mjs';

const PORT = Number(process.env.PORT || 4001);
const HOST = process.env.HOST || '0.0.0.0';

const app = express();
app.use(cors());
app.use(express.json({ limit: '4mb' }));

// Mount modular API routers
app.use('/api', createPublicRouter());
app.use('/api/admin', createAdminRouter());
app.use('/api', createCheckinRouter());

// Always return clean JSON for any unhandled API errors (never HTML stack pages)
app.use('/api', (err, _req, res, _next) => {
  console.error('[API Error]', err);
  res.status(500).json({ ok: false, error: err?.message || 'Lỗi máy chủ nội bộ.' });
});

// In VPS production mode (when dist/ exists), serve the SPA frontend directly from Express too!
const DIST_DIR = path.join(ROOT_DIR, 'dist');
if (fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  app.use(express.static(DIST_DIR, { maxAge: '7d', index: false }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/ws')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

setBroadcaster((eventObj) => {
  const payload = JSON.stringify(eventObj);
  for (const client of wss.clients) {
    if (client.readyState === 1) {
      client.send(payload);
    }
  }
});

// Background sweep releasing expired holds & unpaid pending orders every 10s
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
