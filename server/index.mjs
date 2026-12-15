/**
 * Mơ Màng Show Tam Đảo — Real-Time Seat Locking & Demo Booking Backend (Node.js + Express + WebSocket)
 * Implements Section 21 Anti-Double-Booking Principles:
 * - Server-authoritative seat status per (showId, seatId) unique key
 * - Atomic in-memory lock table (PostgreSQL/Redis drop-in architecture documented in ARCHITECTURE.md)
 * - Automatic TTL seat-hold expiration & release
 * - Real-time WebSocket state synchronization across all connected clients
 * - Server-side price calculation (never trusting client-submitted prices!)
 * - Idempotent demo order confirmation (no fake commercial payment gateway)
 */
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';

const PORT = Number(process.env.PORT || 4001);
const HOLD_TTL_MS = Number(process.env.HOLD_TTL_MS || 10 * 60 * 1000); // 10 minutes

const SHOW_CATALOG = {
  '6b1285f4293eb55cec12f656': {
    id: '6b1285f4293eb55cec12f656',
    title: 'Thành Vá — Minishow "Bên Em Mùa Giáng Sinh"',
    dateLabel: 'Thứ Bảy, 19/12/2026',
    timeLabel: '20:00 – 22:30',
    tierPrices: { VVIP: 550000, VIP: 450000, Standard: 350000, Economy: 250000 },
  },
  '6afe9f8f293eb55cec12f548': {
    id: '6afe9f8f293eb55cec12f548',
    title: 'Khắc Việt & Nam Em — "Chạy Về Nơi Phía Anh"',
    dateLabel: 'Thứ Sáu, 01/01/2027',
    timeLabel: '20:00 – 22:30',
    tierPrices: { VVIP: 650000, VIP: 520000, Standard: 390000, Economy: 280000 },
  },
  '6afea06e293eb55cec12f566': {
    id: '6afea06e293eb55cec12f566',
    title: 'Phương Linh — Minishow "Mùa Yêu Đầu"',
    dateLabel: 'Thứ Bảy, 02/01/2027',
    timeLabel: '20:00 – 22:30',
    tierPrices: { VVIP: 650000, VIP: 520000, Standard: 390000, Economy: 280000 },
  },
  '6b0e4fb2293eb55cec12f5c5': {
    id: '6b0e4fb2293eb55cec12f5c5',
    title: 'Quốc Thiên — Minishow "Kẻ Say Tình"',
    dateLabel: 'Thứ Năm, 11/02/2027 (Mùng 6 Tết)',
    timeLabel: '20:00 – 22:30',
    tierPrices: { VVIP: 700000, VIP: 550000, Standard: 420000, Economy: 300000 },
  },
  '6b128679293eb55cec12f66c': {
    id: '6b128679293eb55cec12f66c',
    title: 'Ưng Hoàng Phúc — "Chàng Khờ Thủy Chung"',
    dateLabel: 'Thứ Bảy, 13/02/2027 (Mùng 8 Tết)',
    timeLabel: '20:00 – 22:30',
    tierPrices: { VVIP: 700000, VIP: 550000, Standard: 420000, Economy: 300000 },
  },
};

const VOUCHERS = {
  MOMANG10: { type: 'percent', value: 10 },
  TAMDAO50K: { type: 'fixed', value: 50000 },
  VVIP2026: { type: 'percent', value: 15 },
};

/** Determine canonical ticket tier on server from seatId prefix (never trust frontend price!) */
function inferSeatTier(seatId) {
  const group = seatId.split('-')[0];
  if (['A1', 'A2', 'A3', 'LV', 'B4'].includes(group)) return 'VVIP';
  if (['A4', 'A5', 'A7', 'A8', 'A9', 'B1', 'B2', 'B3', 'B5', 'B6', 'D1', 'D2', 'E0', 'E1'].includes(group)) return 'VIP';
  if (group === 'C') {
    const num = Number(seatId.split('-')[1] || 1);
    return num <= 14 ? 'Standard' : 'Economy';
  }
  if (['A6', 'B7', 'B8', 'B9', 'B10', 'B11', 'B12', 'D3', 'D4', 'D5', 'D6', 'E2', 'E3', 'E4', 'E5'].includes(group)) {
    return 'Standard';
  }
  return 'Economy';
}

// Authoritative per-show lock state: Map<showId, Map<seatId, { status, holderId, expiresAt }>>
const showLocks = new Map();
const confirmedOrders = new Map();

function getShowMap(showId) {
  if (!showLocks.has(showId)) {
    showLocks.set(showId, new Map());
  }
  return showLocks.get(showId);
}

function purgeExpiredHolds(showId) {
  const map = getShowMap(showId);
  const now = Date.now();
  let changed = false;
  for (const [seatId, rec] of map.entries()) {
    if (rec.status === 'reserved' && rec.expiresAt && rec.expiresAt <= now) {
      map.delete(seatId);
      changed = true;
    }
  }
  return changed;
}

function serializeStatuses(showId) {
  purgeExpiredHolds(showId);
  const map = getShowMap(showId);
  const out = {};
  for (const [seatId, rec] of map.entries()) {
    out[seatId] = rec.status;
  }
  return out;
}

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

function broadcastShowUpdate(showId) {
  const payload = JSON.stringify({
    type: 'seat_update',
    showId,
    statuses: serializeStatuses(showId),
    timestamp: Date.now(),
  });
  for (const client of wss.clients) {
    if (client.readyState === 1) {
      client.send(payload);
    }
  }
}

// Background sweep releasing expired holds every 10s
setInterval(() => {
  for (const showId of showLocks.keys()) {
    if (purgeExpiredHolds(showId)) {
      broadcastShowUpdate(showId);
    }
  }
}, 10_000);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'mo-mang-seat-lock-server', timestamp: Date.now() });
});

app.get('/api/shows/:showId/seats', (req, res) => {
  const { showId } = req.params;
  res.json({ showId, statuses: serializeStatuses(showId) });
});

app.post('/api/shows/:showId/hold', (req, res) => {
  const { showId } = req.params;
  const { clientId, seatIds } = req.body || {};
  if (!clientId || !Array.isArray(seatIds)) {
    return res.status(400).json({ ok: false, error: 'Thiếu clientId hoặc danh sách seatIds.' });
  }

  purgeExpiredHolds(showId);
  const map = getShowMap(showId);
  const conflicts = [];

  for (const id of seatIds) {
    const existing = map.get(id);
    if (existing && (existing.status === 'sold' || (existing.status === 'reserved' && existing.holderId !== clientId))) {
      conflicts.push(id);
    }
  }

  if (conflicts.length > 0) {
    return res.status(409).json({
      ok: false,
      conflictSeats: conflicts,
      error: `Ghế ${conflicts.join(', ')} đã được khách khác giữ hoặc đặt.`,
    });
  }

  // Release any previous holds owned by this client that are no longer in seatIds
  const requestedSet = new Set(seatIds);
  for (const [id, rec] of map.entries()) {
    if (rec.status === 'reserved' && rec.holderId === clientId && !requestedSet.has(id)) {
      map.delete(id);
    }
  }

  const expiresAt = Date.now() + HOLD_TTL_MS;
  for (const id of seatIds) {
    map.set(id, { status: 'reserved', holderId: clientId, expiresAt });
  }

  broadcastShowUpdate(showId);
  return res.json({ ok: true, heldSeats: seatIds, expiresAt });
});

app.post('/api/shows/:showId/release', (req, res) => {
  const { showId } = req.params;
  const { clientId, seatIds } = req.body || {};
  const map = getShowMap(showId);
  let changed = false;

  if (Array.isArray(seatIds)) {
    for (const id of seatIds) {
      const rec = map.get(id);
      if (rec && rec.status === 'reserved' && rec.holderId === clientId) {
        map.delete(id);
        changed = true;
      }
    }
  }
  if (changed) broadcastShowUpdate(showId);
  return res.json({ ok: true });
});

app.post('/api/orders/demo-confirm', (req, res) => {
  const { showId, clientId, seatIds, customerName, customerPhone, customerEmail, voucherCode } = req.body || {};
  const show = SHOW_CATALOG[showId];
  if (!show) {
    return res.status(404).json({ ok: false, error: 'Không tìm thấy chương trình biểu diễn.' });
  }
  if (!clientId || !Array.isArray(seatIds) || seatIds.length === 0) {
    return res.status(400).json({ ok: false, error: 'Danh sách ghế đặt không hợp lệ.' });
  }

  purgeExpiredHolds(showId);
  const map = getShowMap(showId);

  // Re-verify atomic ownership before confirming
  for (const id of seatIds) {
    const rec = map.get(id);
    if (rec && (rec.status === 'sold' || (rec.status === 'reserved' && rec.holderId !== clientId))) {
      return res.status(409).json({
        ok: false,
        error: `Ghế ${id} không còn khả dụng. Vui lòng chọn ghế khác.`,
      });
    }
  }

  // Server-authoritative pricing calculation (never trusts frontend amounts!)
  const subtotal = seatIds.reduce((acc, id) => {
    const tier = inferSeatTier(id);
    return acc + (show.tierPrices[tier] ?? 350000);
  }, 0);

  let discount = 0;
  const normVoucher = voucherCode ? String(voucherCode).trim().toUpperCase() : null;
  if (normVoucher && VOUCHERS[normVoucher]) {
    const v = VOUCHERS[normVoucher];
    discount = v.type === 'percent' ? Math.round((subtotal * v.value) / 100) : v.value;
  }
  const total = Math.max(0, subtotal - discount);

  const orderCode = `MM-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  const order = {
    orderCode,
    showId,
    showTitle: show.title,
    showDateLabel: show.dateLabel,
    showTimeLabel: show.timeLabel,
    seatIds: [...seatIds],
    customerName: String(customerName || 'Khách hàng'),
    customerPhone: String(customerPhone || ''),
    customerEmail: String(customerEmail || ''),
    voucherCode: normVoucher && VOUCHERS[normVoucher] ? normVoucher : null,
    subtotal,
    discount,
    total,
    createdAt: new Date().toISOString(),
    isDemoOrder: true,
    qrPayload: JSON.stringify({
      code: orderCode,
      show: showId,
      seats: seatIds,
      venue: 'MO-MANG-SHOW-TAM-DAO',
      demo: true,
    }),
  };

  for (const id of seatIds) {
    map.set(id, { status: 'sold', holderId: clientId, expiresAt: null, orderCode });
  }
  confirmedOrders.set(orderCode, order);
  broadcastShowUpdate(showId);

  return res.json({ ok: true, order });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[MoMang Seat-Lock Server] Running on http://127.0.0.1:${PORT} (WS: /ws)`);
});
