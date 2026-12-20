/**
 * Public Storefront, Authentication & PayOS Webhook Routes (Production-Hardened P0 + P1)
 * - Rate-limited login (non-blocking async scrypt!), hold & checkout endpoints
 * - Atomic BEGIN IMMEDIATE lock BEFORE PayOS API call (eliminates check-then-act race condition!)
 * - Canonical 876-seat validation + deduplication + max 10 seats/order
 * - Protected GET /api/orders/:orderCode via viewToken or authorized staff JWT (eliminates IDOR!)
 * - Locked demo-confirm strictly behind sandbox allowSimulation & non-production guard!
 */
import express from 'express';
import {
  db,
  normalizeAndValidateSeatIds,
  serializeShowRow,
  upsertCustomer,
  verifyPasswordAsync,
} from '../db.mjs';
import { extractBearerUser, getVisibleSellerIds, requireAuth, sanitizeUser, signToken } from '../auth.mjs';
import { createPayOSPayment, getPayOSConfig, verifyPayOSWebhookSignature } from '../payos.mjs';
import { createRateLimiter } from '../security.mjs';
import {
  broadcastShowSeats,
  calculateCommissionBreakdown,
  calculateOrderPricing,
  cancelOrderAndReleaseSeats,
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

  // Production-grade IP rate limiters
  const loginLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 30,
    keyPrefix: 'login',
    message: 'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng chờ vài phút.',
  });
  const holdLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 40,
    keyPrefix: 'hold',
    message: 'Thao tác giữ ghế quá nhanh. Vui lòng thử lại sau ít giây.',
  });
  const orderCreateLimiter = createRateLimiter({
    windowMs: 10 * 60 * 1000,
    max: 20,
    keyPrefix: 'order_create',
    message: 'Bạn đã tạo quá nhiều đơn trong 10 phút. Vui lòng hoàn tất đơn hiện tại.',
  });
  const orderLookupLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 60,
    keyPrefix: 'order_lookup',
  });

  // Health & system capabilities
  router.get('/health', (_req, res) => {
    const payos = getPayOSConfig();
    res.json({
      ok: true,
      service: 'mo-mang-show-platform',
      payosMode: payos.isLive ? 'live' : 'sandbox',
      env: process.env.NODE_ENV || 'development',
      timestamp: Date.now(),
    });
  });

  // =========================================================================
  // AUTHENTICATION (Async non-blocking scrypt + rate limited!)
  // =========================================================================
  router.post('/auth/login', loginLimiter, async (req, res) => {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ ok: false, error: 'Vui lòng nhập tên đăng nhập và mật khẩu.' });
    }
    const row = db
      .prepare('SELECT * FROM users WHERE LOWER(username) = LOWER(?)')
      .get(String(username).trim());
    const valid = row ? await verifyPasswordAsync(password, row.password_hash) : false;
    if (!row || !valid) {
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
  // PUBLIC SHOWS & REFERRAL LOOKUP (Single batched SQL counts — zero N+1!)
  // =========================================================================
  router.get('/shows', (_req, res) => {
    purgeExpiredLocksAndOrders();
    const rows = db.prepare('SELECT * FROM shows ORDER BY created_at ASC').all();
    const nowMs = Date.now();
    const soldRows = db
      .prepare("SELECT show_id, COUNT(*) as c FROM tickets WHERE status != 'cancelled' GROUP BY show_id")
      .all();
    const lockRows = db
      .prepare(`
        SELECT sl.show_id, COUNT(*) as c
        FROM seat_locks sl
        WHERE sl.expires_at > ?
          AND NOT EXISTS (
            SELECT 1 FROM tickets t WHERE t.show_id = sl.show_id AND t.seat_id = sl.seat_id AND t.status != 'cancelled'
          )
        GROUP BY sl.show_id
      `)
      .all(nowMs);
    const ovRows = db
      .prepare(`
        SELECT so.show_id, COUNT(*) as c
        FROM seat_overrides so
        WHERE so.status = 'unavailable'
          AND NOT EXISTS (
            SELECT 1 FROM tickets t WHERE t.show_id = so.show_id AND t.seat_id = so.seat_id AND t.status != 'cancelled'
          )
          AND NOT EXISTS (
            SELECT 1 FROM seat_locks sl WHERE sl.show_id = so.show_id AND sl.seat_id = so.seat_id AND sl.expires_at > ?
          )
        GROUP BY so.show_id
      `)
      .all(nowMs);

    const soldMap = new Map(soldRows.map((r) => [r.show_id, Number(r.c)]));
    const lockMap = new Map(lockRows.map((r) => [r.show_id, Number(r.c)]));
    const ovMap = new Map(ovRows.map((r) => [r.show_id, Number(r.c)]));

    const shows = rows.map((row) => {
      const s = serializeShowRow(row);
      const soldCount = soldMap.get(row.id) || 0;
      const lockedCount = lockMap.get(row.id) || 0;
      const unavailableCount = ovMap.get(row.id) || 0;
      return {
        ...s,
        soldCount,
        lockedCount,
        unavailableCount,
        availableCount: Math.max(0, TOTAL_VENUE_SEATS - soldCount - lockedCount - unavailableCount),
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
  // LIVE SEAT AVAILABILITY & ATOMIC TEMPORARY SEAT HOLD (Conflict checks INSIDE BEGIN IMMEDIATE!)
  // =========================================================================
  router.get('/shows/:showId/seats', (req, res) => {
    const { showId } = req.params;
    const overrides = db
      .prepare('SELECT seat_id, status, tier_override, price_override, note FROM seat_overrides WHERE show_id = ?')
      .all(showId);
    res.json({
      ok: true,
      showId,
      statuses: getShowSeatStatuses(showId),
      overrides,
    });
  });

  // Live DB Voucher Validation (per-show, per-tier, date window, quota, affiliate!)
  router.post('/vouchers/validate', orderLookupLimiter, (req, res) => {
    const { showId, seatIds: rawSeatIds, voucherCode, customerPhone = '' } = req.body || {};
    const show = db.prepare('SELECT * FROM shows WHERE id = ?').get(showId);
    if (!show) return res.status(404).json({ ok: false, error: 'Không tìm thấy suất diễn.' });
    const seatCheck = normalizeAndValidateSeatIds(rawSeatIds || [], { maxSeats: 20 });
    if (!seatCheck.ok) return res.status(400).json({ ok: false, error: seatCheck.error });

    const pricing = calculateOrderPricing(show, seatCheck.seatIds, voucherCode, { customerPhone });
    if (!pricing.voucherValid || !pricing.voucherCode) {
      return res.status(400).json({
        ok: false,
        valid: false,
        error: pricing.voucherError || 'Mã giảm giá không hợp lệ.',
      });
    }
    return res.json({
      ok: true,
      valid: true,
      voucherCode: pricing.voucherCode,
      voucherLabel: pricing.voucherLabel,
      subtotal: pricing.subtotal,
      discount: pricing.discount,
      total: pricing.total,
      activePhaseName: pricing.activePhaseName,
    });
  });

  router.post('/shows/:showId/hold', holdLimiter, (req, res) => {
    const { showId } = req.params;
    const { clientId, seatIds: rawSeatIds } = req.body || {};
    if (!clientId || !Array.isArray(rawSeatIds)) {
      return res.status(400).json({ ok: false, error: 'Thiếu clientId hoặc danh sách seatIds.' });
    }

    // Allow empty array to clear all holds for this client
    let seatIds = [];
    if (rawSeatIds.length > 0) {
      const validated = normalizeAndValidateSeatIds(rawSeatIds, { maxSeats: 10 });
      if (!validated.ok) return res.status(400).json({ ok: false, error: validated.error });
      seatIds = validated.seatIds;
    }

    purgeExpiredLocksAndOrders();
    const now = Date.now();
    const expiresAt = now + HOLD_TTL_MS;

    db.exec('BEGIN IMMEDIATE');
    try {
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
        db.exec('ROLLBACK');
        return res.status(409).json({
          ok: false,
          conflictSeats: conflicts,
          error: `Ghế ${conflicts.join(', ')} đã được khách khác giữ hoặc bán.`,
        });
      }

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
        del.run(showId, String(id).trim().toUpperCase(), clientId);
      }
      broadcastShowSeats(showId);
    }
    return res.json({ ok: true });
  });

  // =========================================================================
  // CREATE ORDER + PAYOS VIETQR (Atomic pre-lock BEFORE calling PayOS API!)
  // =========================================================================
  router.post('/orders', orderCreateLimiter, async (req, res) => {
    const {
      showId,
      clientId,
      seatIds: rawSeatIds,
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
    const seatCheck = normalizeAndValidateSeatIds(rawSeatIds, { maxSeats: 10 });
    if (!seatCheck.ok) return res.status(400).json({ ok: false, error: seatCheck.error });
    const seatIds = seatCheck.seatIds;

    const cleanName = String(customerName || '').trim();
    const cleanPhone = String(customerPhone || '').trim();
    const cleanEmail = String(customerEmail || '').trim();
    if (cleanName.length < 2 || cleanPhone.replace(/\D/g, '').length < 9) {
      return res.status(400).json({ ok: false, error: 'Vui lòng nhập họ tên và số điện thoại hợp lệ (tối thiểu 9 số).' });
    }

    purgeExpiredLocksAndOrders();
    const now = Date.now();
    const actorUser = extractBearerUser(req);
    const { orderCode, payosOrderCode, viewToken } = generateOrderCodes();
    const expiresAt = now + HOLD_TTL_MS;
    const lockOwner = clientId || orderCode;

    // PHASE 1: Atomically verify & reserve seats BEFORE async PayOS network request!
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const seatId of seatIds) {
        const ov = db
          .prepare('SELECT status FROM seat_overrides WHERE show_id = ? AND seat_id = ?')
          .get(showId, seatId);
        if (ov && ov.status === 'unavailable') {
          db.exec('ROLLBACK');
          return res.status(409).json({ ok: false, error: `Ghế ${seatId} hiện đang bị khóa nội bộ.` });
        }
        const sold = db
          .prepare("SELECT ticket_code FROM tickets WHERE show_id = ? AND seat_id = ? AND status != 'cancelled'")
          .get(showId, seatId);
        if (sold) {
          db.exec('ROLLBACK');
          return res.status(409).json({ ok: false, error: `Ghế ${seatId} đã được bán. Vui lòng chọn ghế khác.` });
        }
        const lock = db
          .prepare('SELECT holder_id, order_code, expires_at FROM seat_locks WHERE show_id = ? AND seat_id = ?')
          .get(showId, seatId);
        if (lock && lock.expires_at > now && lock.holder_id !== lockOwner) {
          db.exec('ROLLBACK');
          return res.status(409).json({ ok: false, error: `Ghế ${seatId} đang được khách khác giữ chỗ.` });
        }
      }

      const lockStmt = db.prepare(`
        INSERT INTO seat_locks (show_id, seat_id, holder_id, order_code, expires_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(show_id, seat_id) DO UPDATE SET holder_id = excluded.holder_id, order_code = excluded.order_code, expires_at = excluded.expires_at
      `);
      for (const seatId of seatIds) {
        lockStmt.run(showId, seatId, lockOwner, orderCode, expiresAt);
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

    // PHASE 2: Compute server-authoritative pricing (active price phase + seat overrides + live DB voucher) & call PayOS API v2
    const pricing = calculateOrderPricing(show, seatIds, voucherCode, { customerPhone: cleanPhone });
    if (voucherCode && String(voucherCode).trim() && !pricing.voucherValid) {
      db.prepare('DELETE FROM seat_locks WHERE show_id = ? AND order_code = ?').run(showId, orderCode);
      broadcastShowSeats(showId);
      return res.status(400).json({ ok: false, error: pricing.voucherError || 'Mã giảm giá không hợp lệ.' });
    }

    const payosCfg = getPayOSConfig();
    const isZeroVoucherOrder = pricing.total === 0;
    if (!isZeroVoucherOrder && pricing.total < 2000 && payosCfg.isLive) {
      db.prepare('DELETE FROM seat_locks WHERE show_id = ? AND order_code = ?').run(showId, orderCode);
      broadcastShowSeats(showId);
      return res.status(400).json({
        ok: false,
        error: `Giá trị thanh toán qua PayOS tối thiểu là 2.000đ (hiện tại ${pricing.total.toLocaleString('vi-VN')}đ).`,
      });
    }

    let payosPayment = null;
    if (!isZeroVoucherOrder) {
      payosPayment = await createPayOSPayment({
        payosOrderCode,
        orderCode,
        viewToken,
        amount: pricing.total,
        description: `${orderCode} MOMANG`,
        buyerName: cleanName,
        buyerEmail: cleanEmail,
        buyerPhone: cleanPhone,
        items: pricing.lineItems.map((it) => ({
          name: `Ve ${it.seatId} (${it.tier})`,
          quantity: 1,
          price: it.price,
        })),
        expiredAtSec: Math.floor(expiresAt / 1000),
      });

      // Roll back our atomic pre-locks cleanly if Live PayOS rejected the request!
      if (!payosPayment.ok) {
        db.prepare('DELETE FROM seat_locks WHERE show_id = ? AND order_code = ?').run(showId, orderCode);
        broadcastShowSeats(showId);
        return res.status(502).json({ ok: false, error: payosPayment.error || 'Lỗi khởi tạo PayOS.' });
      }
    }

    // PHASE 3: Persist order row with dynamic multi-tier commission breakdown (Direct + Agency Override!)
    const attribution = resolveSellerAttribution({
      refCode,
      actorUser,
      affiliateUserId: pricing.affiliateUserId,
    });
    const comm = calculateCommissionBreakdown({
      showId,
      lineItems: pricing.lineItems,
      subtotal: pricing.subtotal,
      total: pricing.total,
      attribution,
    });
    const customerId = upsertCustomer({ fullName: cleanName, phone: cleanPhone, email: cleanEmail });

    db.prepare(`
      INSERT INTO orders (
        order_code, payos_order_code, show_id, customer_id,
        customer_name, customer_phone, customer_email,
        seat_ids_json, seat_count, voucher_code, voucher_id, subtotal, discount, total,
        payment_status, payment_method, payos_checkout_url, payos_qr_code, payos_payment_link_id,
        expires_at, seller_user_id, agency_user_id, ref_code,
        commission_amount, seller_commission_amount, agency_override_amount,
        commission_rate_applied, agency_rate_applied, commission_rule_summary,
        source, view_token, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'web', ?, ?)
    `).run(
      orderCode,
      payosOrderCode,
      showId,
      customerId,
      cleanName,
      cleanPhone,
      cleanEmail,
      JSON.stringify(seatIds),
      seatIds.length,
      pricing.voucherCode,
      pricing.voucherId,
      pricing.subtotal,
      pricing.discount,
      pricing.total,
      isZeroVoucherOrder ? 'voucher_100' : 'payos',
      payosPayment?.checkoutUrl || '',
      payosPayment?.qrCode || '',
      payosPayment?.paymentLinkId || '',
      expiresAt,
      attribution.sellerUserId,
      attribution.agencyUserId,
      attribution.refCode,
      comm.totalCommissionAmount,
      comm.sellerCommissionAmount,
      comm.agencyOverrideAmount,
      comm.sellerRateApplied,
      comm.agencyRateApplied,
      comm.ruleSummary,
      viewToken,
      new Date().toISOString()
    );

    // 100%-discount voucher (0đ): bypass PayOS & immediately finalize + issue signed QR tickets!
    if (isZeroVoucherOrder) {
      const finalized = await finalizePaidOrder(orderCode, {
        reference: `VOUCHER100-${pricing.voucherCode || 'FREE'}`,
        paymentMethod: 'voucher_100',
        triggerNotifications: true,
        backgroundNotify: true,
      });
      if (!finalized.ok) {
        return res.status(409).json(finalized);
      }
      return res.json({
        ok: true,
        instantPaid: true,
        order: finalized.order,
        payment: null,
      });
    }

    broadcastShowSeats(showId);
    const orderRow = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
    return res.json({
      ok: true,
      order: serializeOrderWithDetails(orderRow, { includeViewToken: true }),
      payment: {
        provider: 'payos',
        mode: payosPayment.mode,
        allowSimulation: payosCfg.allowSimulation && process.env.NODE_ENV !== 'production',
        checkoutUrl: payosPayment.checkoutUrl,
        qrCode: payosPayment.qrCode,
        qrImageUrl: payosPayment.qrImageUrl,
        bankInfo: payosPayment.bankInfo,
        expiresAt,
      },
    });
  });

  // Protected Order Lookup (Requires opaque viewToken OR authenticated staff JWT — closes IDOR SEC-3!)
  router.get('/orders/:orderCode', orderLookupLimiter, (req, res) => {
    purgeExpiredLocksAndOrders();
    const row = db
      .prepare('SELECT * FROM orders WHERE order_code = ?')
      .get(String(req.params.orderCode || '').trim().toUpperCase());
    if (!row) return res.status(404).json({ ok: false, error: 'Không tìm thấy đơn hàng.' });

    const providedToken = String(req.query.token || req.headers['x-order-token'] || '').trim();
    const staffUser = extractBearerUser(req);
    let authorized = Boolean(providedToken && row.view_token && providedToken === row.view_token);

    if (!authorized && staffUser) {
      const visible = getVisibleSellerIds(staffUser);
      if (
        visible === null ||
        staffUser.role === 'checkin' ||
        (row.seller_user_id && visible.includes(row.seller_user_id)) ||
        (row.agency_user_id && visible.includes(row.agency_user_id))
      ) {
        authorized = true;
      }
    }

    if (!authorized) {
      return res.status(403).json({ ok: false, error: 'Thiếu mã xác thực đơn hàng hợp lệ.' });
    }
    return res.json({ ok: true, order: serializeOrderWithDetails(row, { includeViewToken: true }) });
  });

  // Customer cancels their own PENDING PayOS order to release held seats immediately
  router.post('/orders/:orderCode/cancel-pending', orderLookupLimiter, (req, res) => {
    const orderCode = String(req.params.orderCode || '').trim().toUpperCase();
    const token = String(req.body?.viewToken || req.query.token || '').trim();
    const row = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
    if (!row) return res.status(404).json({ ok: false, error: 'Không tìm thấy đơn hàng.' });
    if (!token || row.view_token !== token) {
      return res.status(403).json({ ok: false, error: 'Mã xác thực đơn hàng không hợp lệ.' });
    }
    if (row.payment_status !== 'pending') {
      return res.status(400).json({ ok: false, error: 'Chỉ có thể hủy đơn đang chờ thanh toán.' });
    }
    const out = cancelOrderAndReleaseSeats(orderCode, 'Khách chủ động hủy giữ chỗ');
    return res.json(out);
  });

  // =========================================================================
  // PAYOS WEBHOOK (FAST < 20ms RESPONSE — Non-blocking Gmail/Zalo OA Queue!)
  // =========================================================================
  router.post('/payments/payos/webhook', async (req, res) => {
    const body = req.body || {};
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

    const order = db.prepare('SELECT * FROM orders WHERE payos_order_code = ?').get(payosOrderCode);
    if (!order) {
      return res.status(404).json({ success: false, error: 'Không khớp đơn hàng với payosOrderCode.' });
    }

    if (typeof data.amount === 'number' && data.amount < order.total) {
      return res.status(400).json({
        success: false,
        error: `Số tiền thanh toán (${data.amount}) nhỏ hơn giá trị đơn (${order.total}).`,
      });
    }

    // backgroundNotify: true -> replies 200 OK to PayOS in < 20ms while Gmail & Zalo OA send in background!
    const result = await finalizePaidOrder(order.order_code, {
      reference: data.reference || data.paymentLinkId || `PAYOS-${payosOrderCode}`,
      paymentMethod: 'payos',
      triggerNotifications: true,
      backgroundNotify: true,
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

  // Sandbox PayOS Webhook Simulator (Disabled automatically when NODE_ENV=production or ALLOW_PAYMENT_SIMULATION=false!)
  router.post('/payments/payos/simulate', async (req, res) => {
    const cfg = getPayOSConfig();
    if (!cfg.allowSimulation || process.env.NODE_ENV === 'production') {
      return res.status(403).json({ ok: false, error: 'Chế độ mô phỏng PayOS đã tắt trên môi trường Production.' });
    }
    const { orderCode, viewToken } = req.body || {};
    const order = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
    if (!order) return res.status(404).json({ ok: false, error: 'Không tìm thấy đơn hàng.' });
    if (viewToken && order.view_token && viewToken !== order.view_token) {
      return res.status(403).json({ ok: false, error: 'Mã xác thực đơn hàng không khớp.' });
    }

    const result = await finalizePaidOrder(order.order_code, {
      reference: `PAYOS-SIM-${Date.now().toString(36).toUpperCase()}`,
      paymentMethod: 'payos',
      triggerNotifications: true,
      backgroundNotify: false,
    });
    if (!result.ok) return res.status(409).json(result);
    return res.json(result);
  });

  // SEC-1 FIX: Backward-compatible demo endpoint STRICTLY LOCKED on production!
  router.post('/orders/demo-confirm', async (req, res) => {
    const cfg = getPayOSConfig();
    if (!cfg.allowSimulation || process.env.NODE_ENV === 'production') {
      return res.status(403).json({
        ok: false,
        error: 'Endpoint demo đã bị vô hiệu hóa. Vui lòng thanh toán qua PayOS (/api/orders).',
      });
    }
    const { showId, clientId, seatIds: rawSeatIds, customerName, customerPhone, customerEmail, voucherCode, refCode } =
      req.body || {};
    const show = db.prepare('SELECT * FROM shows WHERE id = ?').get(showId);
    if (!show) return res.status(404).json({ ok: false, error: 'Không tìm thấy chương trình biểu diễn.' });
    if (show.status !== 'open') return res.status(400).json({ ok: false, error: 'Suất diễn đang tạm đóng bán.' });
    const seatCheck = normalizeAndValidateSeatIds(rawSeatIds, { maxSeats: 10 });
    if (!seatCheck.ok) return res.status(400).json({ ok: false, error: seatCheck.error });
    const seatIds = seatCheck.seatIds;

    for (const seatId of seatIds) {
      const ov = db.prepare('SELECT status FROM seat_overrides WHERE show_id = ? AND seat_id = ?').get(showId, seatId);
      if (ov && ov.status === 'unavailable') {
        return res.status(409).json({ ok: false, error: `Ghế ${seatId} đang bị khóa nội bộ.` });
      }
    }

    const pricing = calculateOrderPricing(show, seatIds, voucherCode, { customerPhone: String(customerPhone || '') });
    const { orderCode, payosOrderCode, viewToken } = generateOrderCodes();
    const attribution = resolveSellerAttribution({
      refCode,
      actorUser: extractBearerUser(req),
      affiliateUserId: pricing.affiliateUserId,
    });
    const comm = calculateCommissionBreakdown({
      showId,
      lineItems: pricing.lineItems,
      subtotal: pricing.subtotal,
      total: pricing.total,
      attribution,
    });
    const customerId = upsertCustomer({
      fullName: customerName || 'Khách hàng',
      phone: customerPhone || `090${Date.now().toString().slice(-7)}`,
      email: customerEmail || '',
    });

    db.prepare(`
      INSERT INTO orders (
        order_code, payos_order_code, show_id, customer_id,
        customer_name, customer_phone, customer_email,
        seat_ids_json, seat_count, voucher_code, voucher_id, subtotal, discount, total,
        payment_status, payment_method, expires_at,
        seller_user_id, agency_user_id, ref_code,
        commission_amount, seller_commission_amount, agency_override_amount,
        commission_rate_applied, agency_rate_applied, commission_rule_summary,
        source, view_token, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'payos', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'web', ?, ?)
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
      pricing.voucherId,
      pricing.subtotal,
      pricing.discount,
      pricing.total,
      Date.now() + HOLD_TTL_MS,
      attribution.sellerUserId,
      attribution.agencyUserId,
      attribution.refCode,
      comm.totalCommissionAmount,
      comm.sellerCommissionAmount,
      comm.agencyOverrideAmount,
      comm.sellerRateApplied,
      comm.agencyRateApplied,
      comm.ruleSummary,
      viewToken,
      new Date().toISOString()
    );

    const finalized = await finalizePaidOrder(orderCode, {
      reference: `DEMO-${clientId || 'WEB'}`,
      paymentMethod: 'payos',
      triggerNotifications: true,
      backgroundNotify: false,
    });
    return res.status(finalized.ok ? 200 : 409).json(finalized);
  });

  return router;
}
