/**
 * Shared Real-Time Seat State, Atomic Order Fulfillment, Batch Serialization & Scoped WebSocket Event Bus
 * - Audience-scoped broadcasts: 'public' (seat_update, shows_update) vs 'staff' (checkin_update, order_update, notification_update)
 * - Non-blocking background Gmail/Zalo OA delivery with automatic retry (PayOS webhooks reply in < 20ms!)
 * - Batch order serializer (5 SQL queries for 200 orders instead of 1,001 N+1 queries!)
 */
import crypto from 'node:crypto';
import { db, inferSeatMeta, rollbackCustomerSpend, upsertCustomer, VOUCHERS } from './db.mjs';
import { issueTicketsForOrder, serializeTicketRow } from './qrTickets.mjs';
import { sendOrderNotifications } from './notifications.mjs';

let broadcaster = () => {};

export function setBroadcaster(fn) {
  broadcaster = fn;
}

/**
 * Broadcast an event over WebSocket.
 * @param {object} eventObj
 * @param {'public' | 'staff'} audience - 'staff' events are sent ONLY to JWT-authenticated staff sockets!
 */
export function broadcastEvent(eventObj, audience = 'staff') {
  try {
    broadcaster({ ...eventObj, timestamp: Date.now() }, audience);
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
    broadcastEvent({ type: 'order_update', reason: 'expired' }, 'staff');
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
  broadcastEvent(
    {
      type: 'seat_update',
      showId,
      statuses: getShowSeatStatuses(showId),
    },
    'public'
  );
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
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 6);
  const orderCode = `MM${yr}-${suffix}`;
  // PayOS requires a safe positive unique integer <= 9007199254740991
  const payosOrderCode = Number(`${Date.now().toString().slice(-9)}${Math.floor(100 + Math.random() * 899)}`);
  const viewToken = crypto.randomBytes(16).toString('hex');
  return { orderCode, payosOrderCode, viewToken };
}

function assembleOrderDto(orderRow, { show, tickets, seller, agency, notifications, includeViewToken = false }) {
  const seatIds = JSON.parse(orderRow.seat_ids_json || '[]');
  return {
    orderCode: orderRow.order_code,
    payosOrderCode: orderRow.payos_order_code,
    ...(includeViewToken && orderRow.view_token ? { viewToken: orderRow.view_token } : {}),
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
    qrPayload: tickets[0]?.qrPayload || JSON.stringify({ code: orderRow.order_code, show: orderRow.show_id, seats: seatIds }),
    tickets,
    notifications,
  };
}

/**
 * Eliminates N+1 SQL queries (5 queries total for 200 orders instead of 1,001!).
 */
export function serializeOrdersBatch(orderRows, { includeViewToken = false } = {}) {
  if (!orderRows || orderRows.length === 0) return [];
  const orderCodes = orderRows.map((o) => o.order_code);
  const showIds = Array.from(new Set(orderRows.map((o) => o.show_id)));
  const userIds = Array.from(
    new Set(
      orderRows
        .flatMap((o) => [o.seller_user_id, o.agency_user_id])
        .filter((id) => id !== null && id !== undefined)
    )
  );

  const showsMap = new Map(
    db
      .prepare(`SELECT * FROM shows WHERE id IN (${showIds.map(() => '?').join(',')})`)
      .all(...showIds)
      .map((s) => [s.id, s])
  );

  const usersMap = new Map();
  if (userIds.length > 0) {
    const uRows = db
      .prepare(`SELECT id, username, full_name, role, ref_code FROM users WHERE id IN (${userIds.map(() => '?').join(',')})`)
      .all(...userIds);
    for (const u of uRows) usersMap.set(u.id, u);
  }

  const ticketsByOrder = new Map();
  const tRows = db
    .prepare(`SELECT * FROM tickets WHERE order_code IN (${orderCodes.map(() => '?').join(',')}) ORDER BY seat_id ASC`)
    .all(...orderCodes);
  for (const t of tRows) {
    const arr = ticketsByOrder.get(t.order_code) || [];
    arr.push(serializeTicketRow(t));
    ticketsByOrder.set(t.order_code, arr);
  }

  const notifsByOrder = new Map();
  const nRows = db
    .prepare(`SELECT * FROM notification_logs WHERE order_code IN (${orderCodes.map(() => '?').join(',')}) ORDER BY id DESC`)
    .all(...orderCodes);
  for (const n of nRows) {
    const arr = notifsByOrder.get(n.order_code) || [];
    arr.push(n);
    notifsByOrder.set(n.order_code, arr);
  }

  return orderRows.map((row) =>
    assembleOrderDto(row, {
      show: showsMap.get(row.show_id) || null,
      tickets: ticketsByOrder.get(row.order_code) || [],
      seller: row.seller_user_id ? usersMap.get(row.seller_user_id) || null : null,
      agency: row.agency_user_id ? usersMap.get(row.agency_user_id) || null : null,
      notifications: notifsByOrder.get(row.order_code) || [],
      includeViewToken,
    })
  );
}

export function serializeOrderWithDetails(orderRow, opts = {}) {
  if (!orderRow) return null;
  return serializeOrdersBatch([orderRow], opts)[0] || null;
}

/** Fire-and-forget notification dispatch so PayOS webhooks respond in < 20ms without blocking on Gmail SMTP! */
export function queueOrderNotifications(orderCode) {
  setImmediate(async () => {
    try {
      const results = await sendOrderNotifications(orderCode);
      broadcastEvent({ type: 'notification_update', orderCode, results }, 'staff');
    } catch (err) {
      console.error('[NotifyQueue] Error for', orderCode, err.message);
    }
  });
}

/**
 * Idempotently finalize a PAID order:
 * - Guards against late payment on expired orders whose seats were already locked/taken by another customer!
 * - Non-blocking background Gmail & Zalo OA dispatch when `backgroundNotify = true` (PayOS webhook fast path!).
 */
export async function finalizePaidOrder(
  orderCode,
  { reference = '', paymentMethod = null, triggerNotifications = true, backgroundNotify = false } = {}
) {
  const order = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
  if (!order) return { ok: false, error: 'Không tìm thấy đơn đặt vé.' };

  if (order.payment_status === 'paid') {
    const tickets = issueTicketsForOrder(orderCode);
    return { ok: true, alreadyPaid: true, order: serializeOrderWithDetails(order, { includeViewToken: true }), tickets };
  }

  if (order.payment_status === 'cancelled') {
    return { ok: false, error: 'Đơn đặt vé đã bị hủy trước đó.' };
  }

  const seatIds = JSON.parse(order.seat_ids_json || '[]');
  const now = new Date().toISOString();
  const nowMs = Date.now();

  try {
    db.exec('BEGIN IMMEDIATE');
    // Verify no seat was sold to another order OR actively locked by another customer's checkout
    for (const seatId of seatIds) {
      const taken = db
        .prepare("SELECT ticket_code, order_code FROM tickets WHERE show_id = ? AND seat_id = ? AND status != 'cancelled'")
        .get(order.show_id, seatId);
      if (taken && taken.order_code !== orderCode) {
        db.prepare(
          "UPDATE orders SET notes = trim(notes || ' | [CONFLICT_NEEDS_REFUND] Thanh toán trễ, ghế ' || ? || ' đã bán cho ' || ?) WHERE order_code = ?"
        ).run(seatId, taken.order_code, orderCode);
        db.exec('COMMIT');
        return { ok: false, conflictNeedsRefund: true, error: `Ghế ${seatId} đã được bán cho đơn ${taken.order_code}.` };
      }

      if (order.payment_status === 'expired') {
        const otherLock = db
          .prepare('SELECT order_code, expires_at FROM seat_locks WHERE show_id = ? AND seat_id = ? AND expires_at > ?')
          .get(order.show_id, seatId, nowMs);
        if (otherLock && otherLock.order_code !== orderCode) {
          db.prepare(
            "UPDATE orders SET notes = trim(notes || ' | [CONFLICT_NEEDS_REFUND] Đơn hết hạn, ghế ' || ? || ' đang được khách khác giữ') WHERE order_code = ?"
          ).run(seatId, orderCode);
          db.exec('COMMIT');
          return { ok: false, conflictNeedsRefund: true, error: `Đơn đã hết hạn và ghế ${seatId} đang được khách khác giữ.` };
        }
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

    issueTicketsForOrder(orderCode);

    const delLock = db.prepare('DELETE FROM seat_locks WHERE show_id = ? AND seat_id = ?');
    for (const seatId of seatIds) {
      delLock.run(order.show_id, seatId);
    }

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

  broadcastShowSeats(order.show_id);
  broadcastEvent(
    {
      type: 'order_update',
      action: 'paid',
      orderCode,
      showId: order.show_id,
      total: order.total,
      seatCount: order.seat_count,
    },
    'staff'
  );

  let notifications = [];
  if (triggerNotifications) {
    if (backgroundNotify) {
      queueOrderNotifications(orderCode);
    } else {
      notifications = await sendOrderNotifications(orderCode);
    }
  }

  const fresh = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
  return {
    ok: true,
    alreadyPaid: false,
    order: serializeOrderWithDetails(fresh, { includeViewToken: true }),
    notifications,
  };
}

export function cancelOrderAndReleaseSeats(orderCode, reason = '') {
  const order = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
  if (!order) return { ok: false, error: 'Không tìm thấy đơn đặt vé.' };
  if (order.payment_status === 'cancelled') {
    return { ok: true, order: serializeOrderWithDetails(order) };
  }

  const wasPaid = order.payment_status === 'paid';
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

    const delLock = db.prepare('DELETE FROM seat_locks WHERE show_id = ? AND seat_id = ? AND (order_code = ? OR order_code IS NULL)');
    for (const seatId of seatIds) {
      delLock.run(order.show_id, seatId, orderCode);
    }

    // Roll back CRM customer totals if cancelling a previously paid order!
    if (wasPaid) {
      rollbackCustomerSpend({ phone: order.customer_phone, subtractPaidAmount: order.total });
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
  broadcastEvent({ type: 'order_update', action: 'cancelled', orderCode, showId: order.show_id }, 'staff');
  const fresh = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
  return { ok: true, order: serializeOrderWithDetails(fresh) };
}
