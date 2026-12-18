/**
 * Public Storefront, Authentication & PayOS Webhook Routes (Requirements 01, 02, 06, 07, 08)
 */
import express from 'express';
import { db, serializeShowRow, upsertCustomer, verifyPassword } from '../db.mjs';
import { extractBearerUser, requireAuth, sanitizeUser, signToken } from '../auth.mjs';
import { createPayOSPayment, getPayOSConfig, verifyPayOSWebhookSignature } from '../payos.mjs';
import {
  broadcastShowSeats,
  calculateOrderPricing,
  finalizePaidOrder,
  generateOrderCodes,
  getShowSeatStatuses,
  purgeExpiredLocksAndOrders,
  resolveSellerAttribution,
  serializeOrderWithDetails,
} from '../orderService.mjs';

const HOLD_TTL_MS = Number(process.env.HOLD_TTL_MS || 10 * 60 * 1000);
const TOTAL_VENUE_SEATS = 876;

export function createPublicRouter() {
  const router = express.Router();

  // Health & system capabilities
  router.get('/health', (_req, res) => {
    const payos = getPayOSConfig();
    res.json({
      ok: true,
      service: 'mo-mang-show-platform',
      payosMode: payos.isLive ? 'live' : 'sandbox',
      timestamp: Date.now(),
    });
  });

  // =========================================================================
  // AUTHENTICATION (Shared across Admin Portal, Agencies/Sales/CTV & Huy's Mobile App)
  // =========================================================================
  router.post('/auth/login', (req, res) => {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ ok: false, error: 'Vui lòng nhập tên đăng nhập và mật khẩu.' });
    }
    const row = db
      .prepare('SELECT * FROM users WHERE LOWER(username) = LOWER(?)')
      .get(String(username).trim());
    if (!row || !verifyPassword(password, row.password_hash)) {
      return res.status(401).json({ ok: false, error: 'Sai tên đăng nhập hoặc mật khẩu.' });
    }
    if (!row.active) {
      return res.status(403).json({ ok: false, error: 'Tài khoản này đang bị tạm khóa.' });
    }
    const token = signToken(row);
    return res.json({ ok: true, token, user: sanitizeUser(row) });
  });

  router.get('/auth/me', requireAuth(), (req, res) => {
    res.json({ ok: true, user: sanitizeUser(req.user) });
  });

  // =========================================================================
  // PUBLIC SHOWS & REFERRAL LOOKUP
  // =========================================================================
  router.get('/shows', (_req, res) => {
    purgeExpiredLocksAndOrders();
    const rows = db.prepare('SELECT * FROM shows ORDER BY created_at ASC').all();
    const shows = rows.map((row) => {
      const s = serializeShowRow(row);
      const soldCount = db
        .prepare("SELECT COUNT(*) as c FROM tickets WHERE show_id = ? AND status != 'cancelled'")
        .get(row.id).c;
      const lockedCount = db
        .prepare('SELECT COUNT(*) as c FROM seat_locks WHERE show_id = ? AND expires_at > ?')
        .get(row.id, Date.now()).c;
      return {
        ...s,
        soldCount,
        lockedCount,
        availableCount: Math.max(0, TOTAL_VENUE_SEATS - soldCount - lockedCount),
      };
    });
    res.json({ ok: true, shows });
  });

  router.get('/ref/:refCode', (req, res) => {
    const ref = String(req.params.refCode || '').trim();
    const row = db
      .prepare('SELECT id, full_name, role, ref_code FROM users WHERE UPPER(ref_code) = UPPER(?) AND active = 1')
      .get(ref);
    if (!row) return res.status(404).json({ ok: false, error: 'Mã giới thiệu không tồn tại.' });
    res.json({
      ok: true,
      seller: {
        id: row.id,
        fullName: row.full_name,
        role: row.role,
        refCode: row.ref_code,
      },
    });
  });

  // =========================================================================
  // LIVE SEAT AVAILABILITY & ATOMIC TEMPORARY SEAT HOLD
  // =========================================================================
  router.get('/shows/:showId/seats', (req, res) => {
    const { showId } = req.params;
    const overrides = db
      .prepare('SELECT seat_id, status, tier_override, note FROM seat_overrides WHERE show_id = ?')
      .all(showId);
    res.json({
      ok: true,
      showId,
      statuses: getShowSeatStatuses(showId),
      overrides,
    });
  });

  router.post('/shows/:showId/hold', (req, res) => {
    const { showId } = req.params;
    const { clientId, seatIds } = req.body || {};
    if (!clientId || !Array.isArray(seatIds)) {
      return res.status(400).json({ ok: false, error: 'Thiếu clientId hoặc danh sách seatIds.' });
    }

    purgeExpiredLocksAndOrders();
    const now = Date.now();
    const conflicts = [];

    for (const seatId of seatIds) {
      const ov = db
        .prepare('SELECT status FROM seat_overrides WHERE show_id = ? AND seat_id = ?')
        .get(showId, seatId);
      if (ov && ov.status === 'unavailable') {
        conflicts.push(seatId);
        continue;
      }
      const sold = db
        .prepare("SELECT ticket_code FROM tickets WHERE show_id = ? AND seat_id = ? AND status != 'cancelled'")
        .get(showId, seatId);
      if (sold) {
        conflicts.push(seatId);
        continue;
      }
      const lock = db
        .prepare('SELECT holder_id, expires_at FROM seat_locks WHERE show_id = ? AND seat_id = ?')
        .get(showId, seatId);
      if (lock && lock.expires_at > now && lock.holder_id !== clientId) {
        conflicts.push(seatId);
      }
    }

    if (conflicts.length > 0) {
      return res.status(409).json({
        ok: false,
        conflictSeats: conflicts,
        error: `Ghế ${conflicts.join(', ')} đã được khách khác giữ hoặc bán.`,
      });
    }

    const expiresAt = now + HOLD_TTL_MS;
    db.exec('BEGIN IMMEDIATE');
    try {
      // Release old holds owned by this client for this show that aren't tied to an active pending order
      const prevLocks = db
        .prepare('SELECT seat_id FROM seat_locks WHERE show_id = ? AND holder_id = ? AND order_code IS NULL')
        .all(showId, clientId);
      const reqSet = new Set(seatIds);
      const del = db.prepare('DELETE FROM seat_locks WHERE show_id = ? AND seat_id = ? AND holder_id = ?');
      for (const p of prevLocks) {
        if (!reqSet.has(p.seat_id)) del.run(showId, p.seat_id, clientId);
      }

      const upsert = db.prepare(`
        INSERT INTO seat_locks (show_id, seat_id, holder_id, order_code, expires_at)
        VALUES (?, ?, ?, NULL, ?)
        ON CONFLICT(show_id, seat_id) DO UPDATE SET holder_id = excluded.holder_id, expires_at = excluded.expires_at
      `);
      for (const seatId of seatIds) {
        upsert.run(showId, seatId, clientId, expiresAt);
      }
      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      return res.status(500).json({ ok: false, error: err.message });
    }

    broadcastShowSeats(showId);
    return res.json({ ok: true, heldSeats: seatIds, expiresAt });
  });

  router.post('/shows/:showId/release', (req, res) => {
    const { showId } = req.params;
    const { clientId, seatIds } = req.body || {};
    if (Array.isArray(seatIds) && seatIds.length > 0 && clientId) {
      const del = db.prepare(
        'DELETE FROM seat_locks WHERE show_id = ? AND seat_id = ? AND holder_id = ? AND order_code IS NULL'
      );
      for (const id of seatIds) {
        del.run(showId, id, clientId);
      }
      broadcastShowSeats(showId);
    }
    return res.json({ ok: true });
  });

  // =========================================================================
  // CREATE ORDER + PAYOS AUTOMATIC VIETQR CHECKOUT (Requirement 06)
  // =========================================================================
  router.post('/orders', async (req, res) => {
    const {
      showId,
      clientId,
      seatIds,
      customerName,
      customerPhone,
      customerEmail,
      voucherCode,
      refCode,
    } = req.body || {};

    const show = db.prepare('SELECT * FROM shows WHERE id = ?').get(showId);
    if (!show) return res.status(404).json({ ok: false, error: 'Không tìm thấy suất diễn.' });
    if (show.status !== 'open') {
      return res.status(400).json({ ok: false, error: 'Suất diễn này hiện đang tạm đóng bán vé.' });
    }
    if (!Array.isArray(seatIds) || seatIds.length === 0) {
      return res.status(400).json({ ok: false, error: 'Vui lòng chọn ít nhất 1 ghế.' });
    }
    if (!String(customerName || '').trim() || !String(customerPhone || '').trim()) {
      return res.status(400).json({ ok: false, error: 'Vui lòng nhập họ tên và số điện thoại.' });
    }

    purgeExpiredLocksAndOrders();
    const now = Date.now();
    const actorUser = extractBearerUser(req);

    // Verify all seats are free or held by this client
    for (const seatId of seatIds) {
      const ov = db
        .prepare('SELECT status FROM seat_overrides WHERE show_id = ? AND seat_id = ?')
        .get(showId, seatId);
      if (ov && ov.status === 'unavailable') {
        return res.status(409).json({ ok: false, error: `Ghế ${seatId} hiện đang bị khóa nội bộ.` });
      }
      const sold = db
        .prepare("SELECT ticket_code FROM tickets WHERE show_id = ? AND seat_id = ? AND status != 'cancelled'")
        .get(showId, seatId);
      if (sold) {
        return res.status(409).json({ ok: false, error: `Ghế ${seatId} đã được bán. Vui lòng chọn ghế khác.` });
      }
      const lock = db
        .prepare('SELECT holder_id, expires_at FROM seat_locks WHERE show_id = ? AND seat_id = ?')
        .get(showId, seatId);
      if (lock && lock.expires_at > now && clientId && lock.holder_id !== clientId) {
        return res.status(409).json({ ok: false, error: `Ghế ${seatId} đang được khách khác giữ chỗ.` });
      }
    }

    const pricing = calculateOrderPricing(show, seatIds, voucherCode);
    const { orderCode, payosOrderCode } = generateOrderCodes();
    const expiresAt = now + HOLD_TTL_MS;
    const attribution = resolveSellerAttribution({ refCode, actorUser });
    const commissionAmount = Math.round((pricing.total * attribution.commissionRate) / 100);
    const customerId = upsertCustomer({
      fullName: customerName,
      phone: customerPhone,
      email: customerEmail || '',
    });

    // Generate PayOS v2 payment request / VietQR checkout
    const payosPayment = await createPayOSPayment({
      payosOrderCode,
      orderCode,
      amount: pricing.total,
      description: `${orderCode} MOMANG`,
      buyerName: customerName,
      buyerEmail: customerEmail,
      buyerPhone: customerPhone,
      items: pricing.lineItems.map((it) => ({
        name: `Ve ${it.seatId} (${it.tier})`,
        quantity: 1,
        price: it.price,
      })),
      expiredAtSec: Math.floor(expiresAt / 1000),
    });

    const createdAt = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(`
        INSERT INTO orders (
          order_code, payos_order_code, show_id, customer_id,
          customer_name, customer_phone, customer_email,
          seat_ids_json, seat_count, voucher_code, subtotal, discount, total,
          payment_status, payment_method, payos_checkout_url, payos_qr_code, payos_payment_link_id,
          expires_at, seller_user_id, agency_user_id, ref_code, commission_amount, source, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'payos', ?, ?, ?, ?, ?, ?, ?, ?, 'web', ?)
      `).run(
        orderCode,
        payosOrderCode,
        showId,
        customerId,
        String(customerName).trim(),
        String(customerPhone).trim(),
        String(customerEmail || '').trim(),
        JSON.stringify(seatIds),
        seatIds.length,
        pricing.voucherCode,
        pricing.subtotal,
        pricing.discount,
        pricing.total,
        payosPayment.checkoutUrl || '',
        payosPayment.qrCode || '',
        payosPayment.paymentLinkId || '',
        expiresAt,
        attribution.sellerUserId,
        attribution.agencyUserId,
        attribution.refCode,
        commissionAmount,
        createdAt
      );

      const lockStmt = db.prepare(`
        INSERT INTO seat_locks (show_id, seat_id, holder_id, order_code, expires_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(show_id, seat_id) DO UPDATE SET holder_id = excluded.holder_id, order_code = excluded.order_code, expires_at = excluded.expires_at
      `);
      for (const seatId of seatIds) {
        lockStmt.run(showId, seatId, clientId || orderCode, orderCode, expiresAt);
      }
      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      return res.status(500).json({ ok: false, error: err.message });
    }

    broadcastShowSeats(showId);
    const orderRow = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
    return res.json({
      ok: true,
      order: serializeOrderWithDetails(orderRow),
      payment: {
        provider: 'payos',
        mode: payosPayment.mode,
        allowSimulation: getPayOSConfig().allowSimulation,
        checkoutUrl: payosPayment.checkoutUrl,
        qrCode: payosPayment.qrCode,
        qrImageUrl: payosPayment.qrImageUrl,
        bankInfo: payosPayment.bankInfo,
        expiresAt,
      },
    });
  });

  // Poll order status & retrieve individual per-seat QR tickets once PAID
  router.get('/orders/:orderCode', (req, res) => {
    purgeExpiredLocksAndOrders();
    const row = db
      .prepare('SELECT * FROM orders WHERE order_code = ?')
      .get(String(req.params.orderCode || '').trim().toUpperCase());
    if (!row) return res.status(404).json({ ok: false, error: 'Không tìm thấy đơn hàng.' });
    return res.json({ ok: true, order: serializeOrderWithDetails(row) });
  });

  // =========================================================================
  // PAYOS WEBHOOK (REAL PRODUCTION AUTO-RECONCILIATION — Requirement 06)
  // Configure URL in my.payos.vn: https://your-domain.vn/api/payments/payos/webhook
  // =========================================================================
  router.post('/payments/payos/webhook', async (req, res) => {
    const body = req.body || {};
    // PayOS sends a verification ping when saving webhook URL in dashboard
    if (body?.data?.orderCode === 123 && body?.data?.description === 'Ma giao dich thu nghiem') {
      return res.json({ success: true, message: 'PayOS webhook verified' });
    }

    const sigCheck = verifyPayOSWebhookSignature(body);
    if (!sigCheck.valid) {
      return res.status(401).json({ success: false, error: sigCheck.reason });
    }

    const data = body.data || {};
    const payosOrderCode = Number(data.orderCode);
    const isPaidCode = body.code === '00' && (data.code === '00' || body.success === true);
    if (!isPaidCode || !payosOrderCode) {
      return res.json({ success: true, ignored: true });
    }

    const order = db
      .prepare('SELECT * FROM orders WHERE payos_order_code = ?')
      .get(payosOrderCode);
    if (!order) {
      return res.status(404).json({ success: false, error: 'Không khớp đơn hàng với payosOrderCode.' });
    }

    // Verify paid amount >= order total (anti-underpayment guard!)
    if (typeof data.amount === 'number' && data.amount < order.total) {
      return res.status(400).json({
        success: false,
        error: `Số tiền thanh toán (${data.amount}) nhỏ hơn giá trị đơn (${order.total}).`,
      });
    }

    const result = await finalizePaidOrder(order.order_code, {
      reference: data.reference || data.paymentLinkId || `PAYOS-${payosOrderCode}`,
      paymentMethod: 'payos',
      triggerNotifications: true,
    });

    if (!result.ok) {
      return res.status(409).json({ success: false, error: result.error });
    }

    return res.json({
      success: true,
      orderCode: order.order_code,
      alreadyPaid: result.alreadyPaid,
      ticketsIssued: result.order?.tickets?.length || 0,
    });
  });

  // Sandbox PayOS Webhook Simulator (for testing full PayOS -> QR -> Gmail/Zalo OA -> Dashboard flow locally!)
  router.post('/payments/payos/simulate', async (req, res) => {
    const cfg = getPayOSConfig();
    if (!cfg.allowSimulation) {
      return res.status(403).json({ ok: false, error: 'Chế độ mô phỏng PayOS đã tắt trên môi trường Production.' });
    }
    const { orderCode } = req.body || {};
    const order = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
    if (!order) return res.status(404).json({ ok: false, error: 'Không tìm thấy đơn hàng.' });

    const result = await finalizePaidOrder(order.order_code, {
      reference: `PAYOS-SIM-${Date.now().toString(36).toUpperCase()}`,
      paymentMethod: 'payos',
      triggerNotifications: true,
    });
    if (!result.ok) return res.status(409).json(result);
    return res.json(result);
  });

  // Backward-compatible instant demo endpoint (creates & immediately finalizes with real per-seat QR tickets!)
  router.post('/orders/demo-confirm', async (req, res) => {
    const { showId, clientId, seatIds, customerName, customerPhone, customerEmail, voucherCode, refCode } =
      req.body || {};
    const show = db.prepare('SELECT * FROM shows WHERE id = ?').get(showId);
    if (!show) return res.status(404).json({ ok: false, error: 'Không tìm thấy chương trình biểu diễn.' });
    if (!Array.isArray(seatIds) || seatIds.length === 0) {
      return res.status(400).json({ ok: false, error: 'Danh sách ghế đặt không hợp lệ.' });
    }

    const pricing = calculateOrderPricing(show, seatIds, voucherCode);
    const { orderCode, payosOrderCode } = generateOrderCodes();
    const attribution = resolveSellerAttribution({ refCode, actorUser: extractBearerUser(req) });
    const commissionAmount = Math.round((pricing.total * attribution.commissionRate) / 100);
    const customerId = upsertCustomer({
      fullName: customerName || 'Khách hàng',
      phone: customerPhone || `090${Date.now().toString().slice(-7)}`,
      email: customerEmail || '',
    });

    db.prepare(`
      INSERT INTO orders (
        order_code, payos_order_code, show_id, customer_id,
        customer_name, customer_phone, customer_email,
        seat_ids_json, seat_count, voucher_code, subtotal, discount, total,
        payment_status, payment_method, expires_at,
        seller_user_id, agency_user_id, ref_code, commission_amount, source, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'payos', ?, ?, ?, ?, ?, 'web', ?)
    `).run(
      orderCode,
      payosOrderCode,
      showId,
      customerId,
      String(customerName || 'Khách hàng'),
      String(customerPhone || ''),
      String(customerEmail || ''),
      JSON.stringify(seatIds),
      seatIds.length,
      pricing.voucherCode,
      pricing.subtotal,
      pricing.discount,
      pricing.total,
      Date.now() + HOLD_TTL_MS,
      attribution.sellerUserId,
      attribution.agencyUserId,
      attribution.refCode,
      commissionAmount,
      new Date().toISOString()
    );

    const finalized = await finalizePaidOrder(orderCode, {
      reference: `DEMO-${clientId || 'WEB'}`,
      paymentMethod: 'payos',
      triggerNotifications: true,
    });
    return res.status(finalized.ok ? 200 : 409).json(finalized);
  });

  return router;
}
