/**
 * Shared Real-Time Seat State, Atomic Order Fulfillment & WebSocket Event Bus
 * Keeps 3D/2D Web Clients, Admin Dashboard (05), Counter Check-in (09), and Huy's Mobile Scanner App 100% synced!
 */
import crypto from 'node:crypto';
import { db, inferSeatMeta, upsertCustomer, VOUCHERS } from './db.mjs';
import { issueTicketsForOrder, serializeTicketRow } from './qrTickets.mjs';
import { sendOrderNotifications } from './notifications.mjs';

let broadcaster = () => {};

export function setBroadcaster(fn) {
  broadcaster = fn;
}

export function broadcastEvent(eventObj) {
  try {
    broadcaster({ ...eventObj, timestamp: Date.now() });
  } catch {
    // ignore socket errors
  }
}

export function purgeExpiredLocksAndOrders() {
  const now = Date.now();
  const expiredLocks = db
    .prepare('SELECT DISTINCT show_id FROM seat_locks WHERE expires_at <= ?')
    .all(now);
  if (expiredLocks.length > 0) {
    db.prepare('DELETE FROM seat_locks WHERE expires_at <= ?').run(now);
  }

  const expiredOrders = db
    .prepare("SELECT order_code, show_id FROM orders WHERE payment_status = 'pending' AND expires_at <= ?")
    .all(now);
  if (expiredOrders.length > 0) {
    const upd = db.prepare("UPDATE orders SET payment_status = 'expired' WHERE order_code = ?");
    for (const o of expiredOrders) {
      upd.run(o.order_code);
    }
  }

  const touchedShows = new Set([
    ...expiredLocks.map((r) => r.show_id),
    ...expiredOrders.map((r) => r.show_id),
  ]);
  for (const showId of touchedShows) {
    broadcastShowSeats(showId);
  }
  if (expiredOrders.length > 0) {
    broadcastEvent({ type: 'order_update', reason: 'expired' });
  }
}

/**
 * Canonical server-authoritative seat status map for a show:
 * 1. seat_overrides (admin locked = unavailable)
 * 2. active seat_locks (reserved)
 * 3. active paid tickets (sold)
 */
export function getShowSeatStatuses(showId) {
  purgeExpiredLocksAndOrders();
  const out = {};

  const overrides = db
    .prepare('SELECT seat_id, status FROM seat_overrides WHERE show_id = ?')
    .all(showId);
  for (const r of overrides) {
    if (r.status === 'unavailable') out[r.seat_id] = 'unavailable';
  }

  const locks = db
    .prepare('SELECT seat_id FROM seat_locks WHERE show_id = ? AND expires_at > ?')
    .all(showId, Date.now());
  for (const r of locks) {
    out[r.seat_id] = 'reserved';
  }

  const soldTickets = db
    .prepare("SELECT seat_id FROM tickets WHERE show_id = ? AND status != 'cancelled'")
    .all(showId);
  for (const r of soldTickets) {
    out[r.seat_id] = 'sold';
  }

  return out;
}

export function broadcastShowSeats(showId) {
  broadcastEvent({
    type: 'seat_update',
    showId,
    statuses: getShowSeatStatuses(showId),
  });
}

export function calculateOrderPricing(showRow, seatIds, voucherCode) {
  const tierPriceMap = {
    VVIP: showRow.price_vvip,
    VIP: showRow.price_vip,
    Standard: showRow.price_standard,
    Economy: showRow.price_economy,
  };
  let subtotal = 0;
  const lineItems = [];

  for (const seatId of seatIds) {
    const meta = inferSeatMeta(seatId);
    const override = db
      .prepare('SELECT tier_override FROM seat_overrides WHERE show_id = ? AND seat_id = ?')
      .get(showRow.id, seatId);
    const tier = override?.tier_override || meta.tier;
    const price = tierPriceMap[tier] ?? showRow.price_standard;
    subtotal += price;
    lineItems.push({ seatId, zoneLabel: meta.zoneLabel, tier, price });
  }

  let discount = 0;
  const normVoucher = voucherCode ? String(voucherCode).trim().toUpperCase() : null;
  const matchedVoucher = normVoucher && VOUCHERS[normVoucher] ? VOUCHERS[normVoucher] : null;
  if (matchedVoucher) {
    discount =
      matchedVoucher.type === 'percent'
        ? Math.round((subtotal * matchedVoucher.value) / 100)
        : matchedVoucher.value;
  }

  const total = Math.max(0, subtotal - discount);
  return {
    subtotal,
    discount,
    total,
    voucherCode: matchedVoucher ? matchedVoucher.code : null,
    lineItems,
  };
}

/** Resolve seller attribution from ?ref= code or logged-in staff/agent user */
export function resolveSellerAttribution({ refCode, actorUser }) {
  let seller = null;
  if (refCode) {
    seller = db
      .prepare('SELECT * FROM users WHERE UPPER(ref_code) = UPPER(?) AND active = 1')
      .get(String(refCode).trim());
  }
  if (!seller && actorUser) {
    seller = actorUser;
  }
  if (!seller) {
    return { sellerUserId: null, agencyUserId: null, refCode: null, commissionRate: 0 };
  }
  const agencyUserId = seller.role === 'agency' ? seller.id : seller.agency_id ?? null;
  return {
    sellerUserId: seller.id,
    agencyUserId,
    refCode: seller.ref_code || null,
    commissionRate: Number(seller.commission_rate || 0),
  };
}

export function generateOrderCodes() {
  const yr = String(new Date().getFullYear()).slice(-2);
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 5);
  const orderCode = `MM${yr}-${suffix}`;
  // PayOS requires a safe positive unique integer <= 9007199254740991
  const payosOrderCode = Number(`${Date.now().toString().slice(-9)}${Math.floor(10 + Math.random() * 89)}`);
  return { orderCode, payosOrderCode };
}

export function serializeOrderWithDetails(orderRow) {
  if (!orderRow) return null;
  const show = db.prepare('SELECT * FROM shows WHERE id = ?').get(orderRow.show_id);
  const tickets = db
    .prepare('SELECT * FROM tickets WHERE order_code = ? ORDER BY seat_id ASC')
    .all(orderRow.order_code)
    .map(serializeTicketRow);
  const seller = orderRow.seller_user_id
    ? db.prepare('SELECT id, username, full_name, role, ref_code FROM users WHERE id = ?').get(orderRow.seller_user_id)
    : null;
  const agency = orderRow.agency_user_id
    ? db.prepare('SELECT id, username, full_name, role, ref_code FROM users WHERE id = ?').get(orderRow.agency_user_id)
    : null;
  const notifications = db
    .prepare('SELECT * FROM notification_logs WHERE order_code = ? ORDER BY id DESC')
    .all(orderRow.order_code);

  const seatIds = JSON.parse(orderRow.seat_ids_json || '[]');
  return {
    orderCode: orderRow.order_code,
    payosOrderCode: orderRow.payos_order_code,
    showId: orderRow.show_id,
    showTitle: show?.title || orderRow.show_id,
    showArtist: show?.artist || '',
    showDateLabel: show?.date_label || '',
    showTimeLabel: show?.time_label || '',
    seatIds,
    seatCount: orderRow.seat_count,
    customerName: orderRow.customer_name,
    customerPhone: orderRow.customer_phone,
    customerEmail: orderRow.customer_email || '',
    voucherCode: orderRow.voucher_code || null,
    subtotal: orderRow.subtotal,
    discount: orderRow.discount,
    total: orderRow.total,
    paymentStatus: orderRow.payment_status,
    paymentMethod: orderRow.payment_method,
    payosCheckoutUrl: orderRow.payos_checkout_url || '',
    payosQrCode: orderRow.payos_qr_code || '',
    payosReference: orderRow.payos_reference || '',
    paidAt: orderRow.paid_at || null,
    expiresAt: orderRow.expires_at,
    seller: seller
      ? { id: seller.id, username: seller.username, fullName: seller.full_name, role: seller.role, refCode: seller.ref_code }
      : null,
    agency: agency
      ? { id: agency.id, username: agency.username, fullName: agency.full_name, role: agency.role, refCode: agency.ref_code }
      : null,
    refCode: orderRow.ref_code || null,
    commissionAmount: orderRow.commission_amount || 0,
    source: orderRow.source,
    notes: orderRow.notes || '',
    createdAt: orderRow.created_at,
    isDemoOrder: false,
    // Backward-compatible summary QR payload + full per-seat individual QR tickets array!
    qrPayload: tickets[0]?.qrPayload || JSON.stringify({ code: orderRow.order_code, show: orderRow.show_id, seats: seatIds }),
    tickets,
    notifications,
  };
}

/**
 * Idempotently finalize a PAID order (called by PayOS Webhook, PayOS Sandbox Simulate, or Admin Manual Confirm):
 * 1. Atomic DB lock & seat-conflict verification
 * 2. Update order payment_status -> 'paid' + customer spend rollup
 * 3. Issue 1 unique cryptographic QR ticket per seat (Requirement 07)
 * 4. Remove temporary seat_locks & broadcast WebSocket real-time updates
 * 5. Trigger automated Gmail & Zalo OA e-ticket delivery (Requirement 08)
 */
export async function finalizePaidOrder(orderCode, { reference = '', paymentMethod = null, triggerNotifications = true } = {}) {
  const order = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
  if (!order) return { ok: false, error: 'Không tìm thấy đơn đặt vé.' };

  if (order.payment_status === 'paid') {
    // Idempotent webhook safety!
    const tickets = issueTicketsForOrder(orderCode);
    return { ok: true, alreadyPaid: true, order: serializeOrderWithDetails(order), tickets };
  }

  if (order.payment_status === 'cancelled') {
    return { ok: false, error: 'Đơn đặt vé đã bị hủy trước đó.' };
  }

  const seatIds = JSON.parse(order.seat_ids_json || '[]');
  const now = new Date().toISOString();

  try {
    db.exec('BEGIN IMMEDIATE');
    // Double-check no seat was already sold to another order
    for (const seatId of seatIds) {
      const taken = db
        .prepare("SELECT ticket_code, order_code FROM tickets WHERE show_id = ? AND seat_id = ? AND status != 'cancelled'")
        .get(order.show_id, seatId);
      if (taken && taken.order_code !== orderCode) {
        db.exec('ROLLBACK');
        return { ok: false, error: `Ghế ${seatId} đã được bán cho đơn ${taken.order_code}.` };
      }
    }

    db.prepare(`
      UPDATE orders
      SET payment_status = 'paid',
          payment_method = COALESCE(?, payment_method),
          payos_reference = CASE WHEN ? != '' THEN ? ELSE payos_reference END,
          paid_at = ?
      WHERE order_code = ?
    `).run(paymentMethod, reference, reference, now, orderCode);

    // Issue individual signed QR ticket for each seat inside the same ACID transaction
    issueTicketsForOrder(orderCode);

    // Clear temporary locks for these seats
    const delLock = db.prepare('DELETE FROM seat_locks WHERE show_id = ? AND seat_id = ?');
    for (const seatId of seatIds) {
      delLock.run(order.show_id, seatId);
    }

    // Update customer aggregate spend
    upsertCustomer({
      fullName: order.customer_name,
      phone: order.customer_phone,
      email: order.customer_email,
      addPaidAmount: order.total,
      incrementOrder: true,
    });

    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    return { ok: false, error: err.message || 'Lỗi xác nhận đơn hàng.' };
  }

  // Broadcast real-time seat + order updates to all connected 3D/2D clients & Admin Dashboards
  broadcastShowSeats(order.show_id);
  broadcastEvent({
    type: 'order_update',
    action: 'paid',
    orderCode,
    showId: order.show_id,
    total: order.total,
    seatCount: order.seat_count,
  });

  // Automated Gmail & Zalo OA e-ticket dispatch (Requirement 08)
  let notifications = [];
  if (triggerNotifications) {
    notifications = await sendOrderNotifications(orderCode);
  }

  const fresh = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
  return {
    ok: true,
    alreadyPaid: false,
    order: serializeOrderWithDetails(fresh),
    notifications,
  };
}

export function cancelOrderAndReleaseSeats(orderCode, reason = '') {
  const order = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
  if (!order) return { ok: false, error: 'Không tìm thấy đơn đặt vé.' };

  const seatIds = JSON.parse(order.seat_ids_json || '[]');
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`
      UPDATE orders
      SET payment_status = 'cancelled',
          notes = CASE WHEN ? != '' THEN trim(notes || ' | Hủy: ' || ?) ELSE notes END
      WHERE order_code = ?
    `).run(reason, reason, orderCode);

    db.prepare("UPDATE tickets SET status = 'cancelled' WHERE order_code = ?").run(orderCode);

    const delLock = db.prepare('DELETE FROM seat_locks WHERE show_id = ? AND seat_id = ?');
    for (const seatId of seatIds) {
      delLock.run(order.show_id, seatId);
    }
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    return { ok: false, error: err.message };
  }

  broadcastShowSeats(order.show_id);
  broadcastEvent({ type: 'order_update', action: 'cancelled', orderCode, showId: order.show_id });
  const fresh = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
  return { ok: true, order: serializeOrderWithDetails(fresh) };
}
