/**
 * Individual Per-Seat Cryptographic QR E-Ticket Engine (Requirement 07 + 09 + Dev Huy's Mobile Scanner App)
 *
 * Compact JSON QR Payload (Version 1, ~125 bytes -> QR Version 5/6, ultra-fast night scanning!):
 * {
 *   "v": 1,
 *   "t": "TKT-MM26-A110-9F4K",
 *   "o": "MM26-8F4A2",
 *   "s": "6b1285f4293eb55cec12f656",
 *   "st": "A1-10",
 *   "sig": "a3f8c291e7b405d1"
 * }
 */
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { db, getActivePricePhaseForShow, getVietnamDateStr, inferSeatMeta } from './db.mjs';
import { BEVERAGE_BARCODE_PREFIX, getTicketBeverageCode } from './code128.mjs';

const DEFAULT_QR_SECRET = 'momang-show-qr-hmac-secret-change-on-vps-2026';
const QR_SECRET = process.env.QR_SIGNING_SECRET || DEFAULT_QR_SECRET;
if (process.env.NODE_ENV === 'production' && (!process.env.QR_SIGNING_SECRET || QR_SECRET === DEFAULT_QR_SECRET || QR_SECRET.length < 24)) {
  throw new Error('[SECURITY] NODE_ENV=production requires a strong QR_SIGNING_SECRET (>= 24 chars) in .env!');
}

export function signTicketPayload({ v = 1, t, o, s, st }) {
  return crypto
    .createHmac('sha256', QR_SECRET)
    .update(`${v}|${t}|${o}|${s}|${st}`)
    .digest('hex')
    .slice(0, 16);
}

export function buildSignedQrPayload({ ticketCode, orderCode, showId, seatId }) {
  const sig = signTicketPayload({ v: 1, t: ticketCode, o: orderCode, s: showId, st: seatId });
  const payloadObj = {
    v: 1,
    t: ticketCode,
    o: orderCode,
    s: showId,
    st: seatId,
    sig,
  };
  return {
    qrSignature: sig,
    qrPayload: JSON.stringify(payloadObj),
  };
}

/**
 * Parse and cryptographically validate a raw QR string scanned by Huy's Mobile App or Web Counter.
 * Supports:
 * 1. Compact signed JSON payload (standard issued QR)
 * 2. Bare ticket code (e.g. "TKT-MM26-A110-9F4K") for manual counter lookup
 */
export function parseQrInput(qrRaw) {
  const trimmed = String(qrRaw || '').trim();
  if (!trimmed) return { ok: false, reason: 'empty', error: 'Mã QR trống.' };

  if (trimmed.startsWith('{')) {
    try {
      const data = JSON.parse(trimmed);
      if (!data.t || !data.o || !data.s || !data.st || !data.sig) {
        return { ok: false, reason: 'malformed', error: 'Cấu trúc mã QR không hợp lệ.' };
      }
      const expected = signTicketPayload({
        v: data.v ?? 1,
        t: data.t,
        o: data.o,
        s: data.s,
        st: data.st,
      });
      const sigBuf = Buffer.from(String(data.sig));
      const expBuf = Buffer.from(expected);
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        return {
          ok: false,
          reason: 'invalid_signature',
          ticketCode: data.t,
          orderCode: data.o,
          showId: data.s,
          seatId: data.st,
          error: 'Chữ ký QR không hợp lệ — cảnh báo vé giả hoặc bị chỉnh sửa!',
        };
      }
      return {
        ok: true,
        mode: 'signed_qr',
        ticketCode: data.t,
        orderCode: data.o,
        showId: data.s,
        seatId: data.st,
        sig: data.sig,
      };
    } catch {
      return { ok: false, reason: 'malformed', error: 'Không thể giải mã JSON từ mã QR.' };
    }
  }

  // Beverage barcode (e.g. DRK-TKT-MM26-A110-9F4K)
  const upper = trimmed.toUpperCase();
  if (upper.startsWith(BEVERAGE_BARCODE_PREFIX)) {
    return {
      ok: true,
      mode: 'beverage_barcode',
      isBeverage: true,
      beverageCode: upper,
      ticketCode: upper.slice(BEVERAGE_BARCODE_PREFIX.length),
    };
  }

  // Fallback: manual ticketCode or 1D entry Code 128 barcode (e.g. TKT-...)
  return {
    ok: true,
    mode: 'ticket_code',
    isBeverage: false,
    ticketCode: upper,
  };
}

function generateTicketCode(seatId) {
  const cleanSeat = String(seatId || 'SEAT').replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const yr = String(new Date().getFullYear()).slice(-2);
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 5);
  return `TKT-MM${yr}-${cleanSeat}-${rand}`;
}

/**
 * Idempotently issues 1 individual Ticket + unique cryptographic QR per seat when an order becomes PAID.
 */
export function issueTicketsForOrder(orderCode) {
  const existing = db
    .prepare("SELECT * FROM tickets WHERE order_code = ? AND status != 'cancelled' ORDER BY seat_id ASC")
    .all(orderCode);
  if (existing.length > 0) {
    return existing.map(serializeTicketRow);
  }

  const order = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
  if (!order) throw new Error(`Order ${orderCode} not found`);

  const show = db.prepare('SELECT * FROM shows WHERE id = ?').get(order.show_id);
  const seatIds = JSON.parse(order.seat_ids_json || '[]');
  const now = new Date().toISOString();

  // Resolve price phase from order creation date (VN UTC+7) so midnight phase cutovers never mismatch order subtotal!
  const orderCreatedMs = Date.parse(order.created_at || '');
  const orderYmd = Number.isFinite(orderCreatedMs) ? getVietnamDateStr(orderCreatedMs) : getVietnamDateStr();
  const activePhase = show ? getActivePricePhaseForShow(show.id, orderYmd) : null;
  const tierPriceMap = {
    VVIP: activePhase?.price_vvip ?? show?.price_vvip ?? 550000,
    VIP: activePhase?.price_vip ?? show?.price_vip ?? 450000,
    Standard: activePhase?.price_standard ?? show?.price_standard ?? 350000,
    Economy: activePhase?.price_economy ?? show?.price_economy ?? 250000,
  };
  const isZeroCostOrder =
    order.payment_method === 'complimentary_vip' ||
    order.payment_method === 'voucher_100' ||
    Number(order.total || 0) === 0;

  const insTicket = db.prepare(`
    INSERT INTO tickets (
      ticket_code, beverage_code, beverage_total, beverage_redeemed,
      order_code, show_id, seat_id, zone_label, tier, price,
      customer_name, customer_phone, customer_email, qr_payload, qr_signature, status, created_at
    ) VALUES (?, ?, 1, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'valid', ?)
  `);

  const issued = [];
  for (const seatId of seatIds) {
    const meta = inferSeatMeta(seatId);
    const override = db
      .prepare('SELECT tier_override, price_override FROM seat_overrides WHERE show_id = ? AND seat_id = ?')
      .get(order.show_id, seatId);
    const tier = override?.tier_override || meta.tier;
    const baseSeatPrice =
      override?.price_override != null && Number(override.price_override) > 0
        ? Number(override.price_override)
        : (tierPriceMap[tier] ?? 350000);
    const price = isZeroCostOrder ? 0 : baseSeatPrice;
    const ticketCode = generateTicketCode(seatId);
    const beverageCode = getTicketBeverageCode(ticketCode);
    const { qrPayload, qrSignature } = buildSignedQrPayload({
      ticketCode,
      orderCode: order.order_code,
      showId: order.show_id,
      seatId,
    });

    insTicket.run(
      ticketCode,
      beverageCode,
      order.order_code,
      order.show_id,
      seatId,
      meta.zoneLabel,
      tier,
      price,
      order.customer_name,
      order.customer_phone,
      order.customer_email || '',
      qrPayload,
      qrSignature,
      now
    );

    issued.push({
      ticketCode,
      beverageCode,
      orderCode: order.order_code,
      showId: order.show_id,
      seatId,
      zoneLabel: meta.zoneLabel,
      tier,
      price,
      beverageTotal: 1,
      beverageRedeemed: 0,
      beverageRemaining: 1,
      beverageRedeemedAt: null,
      beverageRedeemedByName: null,
      beverageStation: null,
      beverageNote: null,
      customerName: order.customer_name,
      customerPhone: order.customer_phone,
      customerEmail: order.customer_email || '',
      qrPayload,
      qrSignature,
      status: 'valid',
      checkedInAt: null,
      checkedInByName: null,
      checkedInDevice: null,
      gateName: null,
      createdAt: now,
    });
  }

  return issued;
}

export function serializeTicketRow(row) {
  if (!row) return null;
  const beverageTotal = Math.max(1, Number(row.beverage_total ?? 1));
  const beverageRedeemed = Math.max(0, Number(row.beverage_redeemed ?? 0));
  const beverageRemaining = Math.max(0, beverageTotal - beverageRedeemed);
  return {
    ticketCode: row.ticket_code,
    beverageCode: getTicketBeverageCode(row.ticket_code, row.beverage_code),
    orderCode: row.order_code,
    showId: row.show_id,
    seatId: row.seat_id,
    zoneLabel: row.zone_label,
    tier: row.tier,
    price: row.price,
    beverageTotal,
    beverageRedeemed,
    beverageRemaining,
    beverageRedeemedAt: row.beverage_redeemed_at || null,
    beverageRedeemedByName: row.beverage_redeemed_by_name || null,
    beverageStation: row.beverage_station || null,
    beverageNote: row.beverage_note || null,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    customerEmail: row.customer_email || '',
    qrPayload: row.qr_payload,
    qrSignature: row.qr_signature,
    status: row.status,
    checkedInAt: row.checked_in_at || null,
    checkedInBy: row.checked_in_by || null,
    checkedInByName: row.checked_in_by_name || null,
    checkedInDevice: row.checked_in_device || null,
    gateName: row.gate_name || null,
    createdAt: row.created_at,
  };
}

export async function renderQrPngBuffer(qrPayload) {
  return QRCode.toBuffer(qrPayload, {
    type: 'png',
    width: 320,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#0B121D', light: '#FFFFFF' },
  });
}

export async function renderQrDataUrl(qrPayload) {
  return QRCode.toDataURL(qrPayload, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#0B121D', light: '#FFFFFF' },
  });
}
