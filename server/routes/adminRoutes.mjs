/**
 * Admin, Agency / Sales / CTV Management & Real-Time Activity Monitoring Routes
 * Covers Contract Requirements 03, 04, 05, 08 (Notification logs & Resend + Settings)
 */
import express from 'express';
import crypto from 'node:crypto';
import {
  db,
  getSetting,
  hashPassword,
  serializeShowRow,
  setSetting,
  upsertCustomer,
} from '../db.mjs';
import { getVisibleSellerIds, requireAuth, sanitizeUser } from '../auth.mjs';
import { getNotificationConfig, sendOrderNotifications } from '../notifications.mjs';
import { getPayOSConfig } from '../payos.mjs';
import {
  broadcastEvent,
  broadcastShowSeats,
  calculateOrderPricing,
  cancelOrderAndReleaseSeats,
  finalizePaidOrder,
  generateOrderCodes,
  purgeExpiredLocksAndOrders,
  resolveSellerAttribution,
  serializeOrderWithDetails,
} from '../orderService.mjs';

const MANAGEMENT_ROLES = ['admin', 'agency', 'sales', 'ctv'];
const TOTAL_SEATS_PER_SHOW = 876;

function buildSellerScopeClause(user, alias = 'o') {
  const visibleIds = getVisibleSellerIds(user);
  if (visibleIds === null) return { clause: '1=1', params: [] };
  if (visibleIds.length === 0) return { clause: '1=0', params: [] };
  const placeholders = visibleIds.map(() => '?').join(',');
  return {
    clause: `(${alias}.seller_user_id IN (${placeholders}) OR ${alias}.agency_user_id IN (${placeholders}))`,
    params: [...visibleIds, ...visibleIds],
  };
}

export function createAdminRouter() {
  const router = express.Router();

  // =========================================================================
  // 05. REAL-TIME ACTIVITY MONITORING DASHBOARD (/api/admin/analytics)
  // =========================================================================
  router.get('/analytics', requireAuth(MANAGEMENT_ROLES), (req, res) => {
    purgeExpiredLocksAndOrders();
    const showId = String(req.query.showId || 'ALL');
    const scope = buildSellerScopeClause(req.user, 'o');

    const orderWhere = [scope.clause];
    const orderParams = [...scope.params];
    if (showId !== 'ALL') {
      orderWhere.push('o.show_id = ?');
      orderParams.push(showId);
    }

    const orderSummary = db
      .prepare(`
        SELECT
          COALESCE(SUM(CASE WHEN o.payment_status = 'paid' THEN o.total ELSE 0 END), 0) as paidRevenue,
          COALESCE(SUM(CASE WHEN o.payment_status = 'pending' THEN o.total ELSE 0 END), 0) as pendingRevenue,
          SUM(CASE WHEN o.payment_status = 'paid' THEN 1 ELSE 0 END) as paidOrders,
          SUM(CASE WHEN o.payment_status = 'pending' THEN 1 ELSE 0 END) as pendingOrders,
          SUM(CASE WHEN o.payment_status = 'cancelled' THEN 1 ELSE 0 END) as cancelledOrders,
          COALESCE(SUM(CASE WHEN o.payment_status = 'paid' THEN o.commission_amount ELSE 0 END), 0) as totalCommission
        FROM orders o
        WHERE ${orderWhere.join(' AND ')}
      `)
      .get(...orderParams);

    const ticketWhere = [scope.clause, "t.status != 'cancelled'"];
    const ticketParams = [...scope.params];
    if (showId !== 'ALL') {
      ticketWhere.push('t.show_id = ?');
      ticketParams.push(showId);
    }

    const ticketSummary = db
      .prepare(`
        SELECT
          COUNT(*) as soldTickets,
          SUM(CASE WHEN t.status = 'checked_in' THEN 1 ELSE 0 END) as checkedInTickets
        FROM tickets t
        INNER JOIN orders o ON o.order_code = t.order_code
        WHERE ${ticketWhere.join(' AND ')}
      `)
      .get(...ticketParams);

    const shows = db.prepare('SELECT * FROM shows ORDER BY created_at ASC').all();
    const showBreakdown = shows.map((sh) => {
      const oStats = db
        .prepare(`
          SELECT
            COALESCE(SUM(CASE WHEN o.payment_status = 'paid' THEN o.total ELSE 0 END), 0) as revenue,
            SUM(CASE WHEN o.payment_status = 'paid' THEN 1 ELSE 0 END) as paidOrders
          FROM orders o
          WHERE o.show_id = ? AND ${scope.clause}
        `)
        .get(sh.id, ...scope.params);
      const tStats = db
        .prepare(`
          SELECT
            COUNT(*) as soldTickets,
            SUM(CASE WHEN t.status = 'checked_in' THEN 1 ELSE 0 END) as checkedInTickets
          FROM tickets t
          INNER JOIN orders o ON o.order_code = t.order_code
          WHERE t.show_id = ? AND t.status != 'cancelled' AND ${scope.clause}
        `)
        .get(sh.id, ...scope.params);
      const lockedSeats = db
        .prepare('SELECT COUNT(*) as c FROM seat_locks WHERE show_id = ? AND expires_at > ?')
        .get(sh.id, Date.now()).c;
      const unavailableOverrides = db
        .prepare("SELECT COUNT(*) as c FROM seat_overrides WHERE show_id = ? AND status = 'unavailable'")
        .get(sh.id).c;
      const sold = Number(tStats?.soldTickets || 0);
      return {
        showId: sh.id,
        title: sh.title,
        artist: sh.artist,
        dateLabel: sh.date_label,
        status: sh.status,
        revenue: Number(oStats?.revenue || 0),
        paidOrders: Number(oStats?.paidOrders || 0),
        soldTickets: sold,
        checkedInTickets: Number(tStats?.checkedInTickets || 0),
        lockedSeats,
        unavailableSeats: unavailableOverrides,
        availableSeats: Math.max(0, TOTAL_SEATS_PER_SHOW - sold - lockedSeats - unavailableOverrides),
        capacity: TOTAL_SEATS_PER_SHOW,
      };
    });

    const tierBreakdown = db
      .prepare(`
        SELECT t.tier,
               COUNT(*) as soldTickets,
               COALESCE(SUM(t.price), 0) as revenue,
               SUM(CASE WHEN t.status = 'checked_in' THEN 1 ELSE 0 END) as checkedInTickets
        FROM tickets t
        INNER JOIN orders o ON o.order_code = t.order_code
        WHERE ${ticketWhere.join(' AND ')}
        GROUP BY t.tier
      `)
      .all(...ticketParams);

    // Agency / Sales / CTV Performance Leaderboard (Requirement 05)
    const visibleIds = getVisibleSellerIds(req.user);
    const agentRows =
      visibleIds === null
        ? db.prepare("SELECT * FROM users WHERE role IN ('admin','agency','sales','ctv') ORDER BY role, id").all()
        : db
            .prepare(
              `SELECT * FROM users WHERE id IN (${visibleIds.map(() => '?').join(',') || '0'}) ORDER BY role, id`
            )
            .all(...visibleIds);

    const agentPerformance = agentRows.map((u) => {
      const condShow = showId !== 'ALL' ? 'AND o.show_id = ?' : '';
      const condParams = showId !== 'ALL' ? [showId] : [];
      // Agency rollup includes orders directly sold by agency OR by any sales/CTV under that agency
      const matchClause =
        u.role === 'agency' ? '(o.seller_user_id = ? OR o.agency_user_id = ?)' : 'o.seller_user_id = ?';
      const matchParams = u.role === 'agency' ? [u.id, u.id] : [u.id];

      const agg = db
        .prepare(`
          SELECT
            COUNT(CASE WHEN o.payment_status = 'paid' THEN 1 END) as paidOrders,
            COALESCE(SUM(CASE WHEN o.payment_status = 'paid' THEN o.seat_count ELSE 0 END), 0) as ticketsSold,
            COALESCE(SUM(CASE WHEN o.payment_status = 'paid' THEN o.total ELSE 0 END), 0) as revenue,
            COALESCE(SUM(CASE WHEN o.payment_status = 'paid' THEN o.commission_amount ELSE 0 END), 0) as commission
          FROM orders o
          WHERE ${matchClause} ${condShow}
        `)
        .get(...matchParams, ...condParams);

      return {
        ...sanitizeUser(u),
        paidOrders: Number(agg?.paidOrders || 0),
        ticketsSold: Number(agg?.ticketsSold || 0),
        revenue: Number(agg?.revenue || 0),
        commission: Number(agg?.commission || 0),
      };
    });

    const recentCheckins =
      showId !== 'ALL'
        ? db.prepare('SELECT * FROM checkin_logs WHERE show_id = ? ORDER BY id DESC LIMIT 20').all(showId)
        : db.prepare('SELECT * FROM checkin_logs ORDER BY id DESC LIMIT 20').all();

    const capacity = showId === 'ALL' ? shows.length * TOTAL_SEATS_PER_SHOW : TOTAL_SEATS_PER_SHOW;
    const totalSold = Number(ticketSummary?.soldTickets || 0);
    const totalCheckedIn = Number(ticketSummary?.checkedInTickets || 0);
    const totalLocked = showBreakdown
      .filter((s) => showId === 'ALL' || s.showId === showId)
      .reduce((acc, s) => acc + s.lockedSeats, 0);

    res.json({
      ok: true,
      showId,
      kpi: {
        paidRevenue: Number(orderSummary?.paidRevenue || 0),
        pendingRevenue: Number(orderSummary?.pendingRevenue || 0),
        paidOrders: Number(orderSummary?.paidOrders || 0),
        pendingOrders: Number(orderSummary?.pendingOrders || 0),
        cancelledOrders: Number(orderSummary?.cancelledOrders || 0),
        totalCommission: Number(orderSummary?.totalCommission || 0),
        soldTickets: totalSold,
        checkedInTickets: totalCheckedIn,
        checkinRatePct: totalSold > 0 ? Number(((totalCheckedIn / totalSold) * 100).toFixed(1)) : 0,
        lockedSeats: totalLocked,
        availableSeats: Math.max(0, capacity - totalSold - totalLocked),
        capacity,
      },
      showBreakdown,
      tierBreakdown,
      agentPerformance,
      recentCheckins,
    });
  });

  // =========================================================================
  // 03. SHOWS & TICKET PRICING CRUD (/api/admin/shows)
  // =========================================================================
  router.get('/shows', requireAuth(MANAGEMENT_ROLES), (_req, res) => {
    const rows = db.prepare('SELECT * FROM shows ORDER BY created_at ASC').all();
    res.json({ ok: true, shows: rows.map(serializeShowRow) });
  });

  router.post('/shows', requireAuth(['admin']), (req, res) => {
    const b = req.body || {};
    if (!b.title || !b.artist || !b.dateLabel) {
      return res.status(400).json({ ok: false, error: 'Thiếu tên chương trình, nghệ sĩ hoặc ngày diễn.' });
    }
    const id = b.id || `show_${crypto.randomBytes(6).toString('hex')}`;
    const slug =
      b.slug ||
      String(b.title)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO shows (
        id, slug, title, artist, subtitle, date_label, time_label, check_in_label, venue, hotline,
        poster_image, genre, description, accent_color, artist_initials, sold_seed_offset,
        price_vvip, price_vip, price_standard, price_economy, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      slug,
      String(b.title).trim(),
      String(b.artist).trim(),
      String(b.subtitle || ''),
      String(b.dateLabel).trim(),
      String(b.timeLabel || '20:00 – 22:30'),
      String(b.checkInLabel || '18:00 – 20:00 (Soát vé & An ninh)'),
      String(b.venue || 'Mơ Màng Coffee & Show — Thôn 2, Xã Tam Đảo, Tỉnh Phú Thọ'),
      String(b.hotline || '092 900 9999 - 096 331 0889'),
      String(b.posterImage || 'images/official/show-thanh-va.webp'),
      String(b.genre || 'Live Acoustic'),
      String(b.description || ''),
      String(b.accentColor || '#E8B951'),
      String(b.artistInitials || String(b.artist).slice(0, 2).toUpperCase()),
      Number(b.soldSeedOffset || 17),
      Number(b.tierPrices?.VVIP ?? b.priceVvip ?? 650000),
      Number(b.tierPrices?.VIP ?? b.priceVip ?? 520000),
      Number(b.tierPrices?.Standard ?? b.priceStandard ?? 390000),
      Number(b.tierPrices?.Economy ?? b.priceEconomy ?? 280000),
      b.status || 'open',
      now,
      now
    );

    const created = db.prepare('SELECT * FROM shows WHERE id = ?').get(id);
    broadcastEvent({ type: 'shows_update' });
    res.json({ ok: true, show: serializeShowRow(created) });
  });

  router.put('/shows/:showId', requireAuth(['admin']), (req, res) => {
    const { showId } = req.params;
    const existing = db.prepare('SELECT * FROM shows WHERE id = ?').get(showId);
    if (!existing) return res.status(404).json({ ok: false, error: 'Không tìm thấy suất diễn.' });
    const b = req.body || {};

    db.prepare(`
      UPDATE shows
      SET title = ?, artist = ?, subtitle = ?, date_label = ?, time_label = ?,
          poster_image = ?, genre = ?, description = ?,
          price_vvip = ?, price_vip = ?, price_standard = ?, price_economy = ?,
          status = ?, updated_at = ?
      WHERE id = ?
    `).run(
      b.title ?? existing.title,
      b.artist ?? existing.artist,
      b.subtitle ?? existing.subtitle,
      b.dateLabel ?? existing.date_label,
      b.timeLabel ?? existing.time_label,
      b.posterImage ?? existing.poster_image,
      b.genre ?? existing.genre,
      b.description ?? existing.description,
      Number(b.tierPrices?.VVIP ?? b.priceVvip ?? existing.price_vvip),
      Number(b.tierPrices?.VIP ?? b.priceVip ?? existing.price_vip),
      Number(b.tierPrices?.Standard ?? b.priceStandard ?? existing.price_standard),
      Number(b.tierPrices?.Economy ?? b.priceEconomy ?? existing.price_economy),
      b.status ?? existing.status,
      new Date().toISOString(),
      showId
    );

    const updated = db.prepare('SELECT * FROM shows WHERE id = ?').get(showId);
    broadcastEvent({ type: 'shows_update', showId });
    res.json({ ok: true, show: serializeShowRow(updated) });
  });

  // =========================================================================
  // 03. SEAT MAP OVERRIDES (Lock/Unlock VIP/Internal seats or override tier!)
  // =========================================================================
  router.post('/shows/:showId/seat-overrides', requireAuth(['admin']), (req, res) => {
    const { showId } = req.params;
    const { seatIds, status, tierOverride = null, note = '' } = req.body || {};
    if (!Array.isArray(seatIds) || seatIds.length === 0) {
      return res.status(400).json({ ok: false, error: 'Chưa chọn ghế cần cập nhật.' });
    }
    const now = new Date().toISOString();

    const del = db.prepare('DELETE FROM seat_overrides WHERE show_id = ? AND seat_id = ?');
    const upsert = db.prepare(`
      INSERT INTO seat_overrides (show_id, seat_id, status, tier_override, note, updated_by, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(show_id, seat_id) DO UPDATE SET
        status = excluded.status,
        tier_override = excluded.tier_override,
        note = excluded.note,
        updated_by = excluded.updated_by,
        updated_at = excluded.updated_at
    `);

    for (const seatId of seatIds) {
      if (status === 'available' && !tierOverride) {
        del.run(showId, seatId);
      } else {
        upsert.run(showId, seatId, status === 'unavailable' ? 'unavailable' : 'available', tierOverride, note, req.user.id, now);
      }
    }

    broadcastShowSeats(showId);
    res.json({ ok: true, count: seatIds.length });
  });

  // =========================================================================
  // 03 & 04. ORDERS, MANUAL AGENT BOOKING & CUSTOMERS
  // =========================================================================
  router.get('/orders', requireAuth(MANAGEMENT_ROLES), (req, res) => {
    purgeExpiredLocksAndOrders();
    const scope = buildSellerScopeClause(req.user, 'o');
    const showId = String(req.query.showId || 'ALL');
    const paymentStatus = String(req.query.status || 'ALL');
    const q = String(req.query.q || '').trim();

    const where = [scope.clause];
    const params = [...scope.params];

    if (showId !== 'ALL') {
      where.push('o.show_id = ?');
      params.push(showId);
    }
    if (paymentStatus !== 'ALL') {
      where.push('o.payment_status = ?');
      params.push(paymentStatus);
    }
    if (q) {
      const like = `%${q}%`;
      where.push('(o.order_code LIKE ? OR o.customer_name LIKE ? OR o.customer_phone LIKE ? OR o.seat_ids_json LIKE ? OR o.ref_code LIKE ?)');
      params.push(like, like, like, like, like);
    }

    const rows = db
      .prepare(`SELECT o.* FROM orders o WHERE ${where.join(' AND ')} ORDER BY o.created_at DESC LIMIT 200`)
      .all(...params);

    res.json({ ok: true, orders: rows.map(serializeOrderWithDetails) });
  });

  /** Admin / Agency / Sales / CTV places an order on behalf of a customer (auto-credited to seller!) */
  router.post('/orders/manual', requireAuth(MANAGEMENT_ROLES), async (req, res) => {
    const { showId, seatIds, customerName, customerPhone, customerEmail, voucherCode, markAsPaid = true, notes = '' } =
      req.body || {};
    const show = db.prepare('SELECT * FROM shows WHERE id = ?').get(showId);
    if (!show) return res.status(404).json({ ok: false, error: 'Không tìm thấy suất diễn.' });
    if (!Array.isArray(seatIds) || seatIds.length === 0) {
      return res.status(400).json({ ok: false, error: 'Vui lòng chọn ít nhất 1 ghế.' });
    }
    if (!customerName || !customerPhone) {
      return res.status(400).json({ ok: false, error: 'Vui lòng nhập họ tên và số điện thoại khách.' });
    }

    // Check seat conflicts
    for (const seatId of seatIds) {
      const taken = db
        .prepare("SELECT ticket_code FROM tickets WHERE show_id = ? AND seat_id = ? AND status != 'cancelled'")
        .get(showId, seatId);
      if (taken) {
        return res.status(409).json({ ok: false, error: `Ghế ${seatId} đã bán.` });
      }
    }

    const pricing = calculateOrderPricing(show, seatIds, voucherCode);
    const { orderCode, payosOrderCode } = generateOrderCodes();
    const attribution = resolveSellerAttribution({ actorUser: req.user });
    const commissionAmount = Math.round((pricing.total * attribution.commissionRate) / 100);
    const customerId = upsertCustomer({
      fullName: customerName,
      phone: customerPhone,
      email: customerEmail || '',
    });

    db.prepare(`
      INSERT INTO orders (
        order_code, payos_order_code, show_id, customer_id,
        customer_name, customer_phone, customer_email,
        seat_ids_json, seat_count, voucher_code, subtotal, discount, total,
        payment_status, payment_method, expires_at,
        seller_user_id, agency_user_id, ref_code, commission_amount, source, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
      req.user.role === 'admin' ? 'cash_counter' : 'agency_manual',
      Date.now() + 30 * 60 * 1000,
      attribution.sellerUserId,
      attribution.agencyUserId,
      attribution.refCode,
      commissionAmount,
      req.user.role === 'admin' ? 'admin_manual' : 'agent_portal',
      String(notes || ''),
      new Date().toISOString()
    );

    if (markAsPaid) {
      const finalized = await finalizePaidOrder(orderCode, {
        reference: `MANUAL-${req.user.username.toUpperCase()}`,
        paymentMethod: req.user.role === 'admin' ? 'cash_counter' : 'agency_manual',
        triggerNotifications: true,
      });
      return res.status(finalized.ok ? 200 : 409).json(finalized);
    }

    const row = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
    res.json({ ok: true, order: serializeOrderWithDetails(row) });
  });

  router.post('/orders/:orderCode/mark-paid', requireAuth(['admin']), async (req, res) => {
    const out = await finalizePaidOrder(req.params.orderCode, {
      reference: `ADMIN-${req.user.username.toUpperCase()}-${Date.now().toString(36).toUpperCase()}`,
      paymentMethod: req.body?.paymentMethod || 'cash_counter',
      triggerNotifications: true,
    });
    res.status(out.ok ? 200 : 400).json(out);
  });

  router.post('/orders/:orderCode/cancel', requireAuth(['admin']), (req, res) => {
    const out = cancelOrderAndReleaseSeats(req.params.orderCode, req.body?.reason || 'Admin hủy đơn');
    res.status(out.ok ? 200 : 400).json(out);
  });

  router.post('/orders/:orderCode/resend-tickets', requireAuth(['admin', 'agency', 'sales']), async (req, res) => {
    const channel = req.body?.channel || null; // 'gmail' | 'zalo_oa' | null (both)
    const results = await sendOrderNotifications(req.params.orderCode, channel);
    res.json({ ok: true, results });
  });

  router.get('/customers', requireAuth(MANAGEMENT_ROLES), (req, res) => {
    const q = String(req.query.q || '').trim();
    const like = `%${q}%`;
    const rows = q
      ? db
          .prepare('SELECT * FROM customers WHERE full_name LIKE ? OR phone LIKE ? OR email LIKE ? ORDER BY last_order_at DESC LIMIT 200')
          .all(like, like, like)
      : db.prepare('SELECT * FROM customers ORDER BY last_order_at DESC LIMIT 200').all();
    res.json({ ok: true, customers: rows });
  });

  // =========================================================================
  // 04. AGENCY / SALES / CTV / CHECK-IN HIERARCHY CRUD (/api/admin/agents)
  // =========================================================================
  router.get('/agents', requireAuth(MANAGEMENT_ROLES), (req, res) => {
    const visibleIds = getVisibleSellerIds(req.user);
    const rows =
      visibleIds === null
        ? db.prepare("SELECT * FROM users ORDER BY CASE role WHEN 'admin' THEN 1 WHEN 'agency' THEN 2 WHEN 'sales' THEN 3 WHEN 'ctv' THEN 4 ELSE 5 END, id ASC").all()
        : db
            .prepare(`SELECT * FROM users WHERE id IN (${visibleIds.map(() => '?').join(',') || '0'}) ORDER BY id ASC`)
            .all(...visibleIds);

    const byId = new Map(rows.map((r) => [r.id, r]));
    const agents = rows.map((u) => {
      const matchClause =
        u.role === 'agency' ? '(seller_user_id = ? OR agency_user_id = ?)' : 'seller_user_id = ?';
      const matchParams = u.role === 'agency' ? [u.id, u.id] : [u.id];
      const stats = db
        .prepare(`
          SELECT
            COUNT(CASE WHEN payment_status = 'paid' THEN 1 END) as paidOrders,
            COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN seat_count ELSE 0 END), 0) as ticketsSold,
            COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN total ELSE 0 END), 0) as revenue,
            COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN commission_amount ELSE 0 END), 0) as commission
          FROM orders WHERE ${matchClause}
        `)
        .get(...matchParams);
      const parent = u.parent_id ? byId.get(u.parent_id) || db.prepare('SELECT full_name, role FROM users WHERE id = ?').get(u.parent_id) : null;
      return {
        ...sanitizeUser(u),
        parentName: parent?.full_name || null,
        paidOrders: Number(stats?.paidOrders || 0),
        ticketsSold: Number(stats?.ticketsSold || 0),
        revenue: Number(stats?.revenue || 0),
        commission: Number(stats?.commission || 0),
      };
    });
    res.json({ ok: true, agents });
  });

  router.post('/agents', requireAuth(['admin', 'agency', 'sales']), (req, res) => {
    const { username, password, fullName, phone, email, role, parentId, refCode, commissionRate } = req.body || {};
    if (!username || !password || !fullName || !role) {
      return res.status(400).json({ ok: false, error: 'Thiếu username, mật khẩu, họ tên hoặc vai trò.' });
    }

    // Strict hierarchical permission enforcement
    if (req.user.role === 'agency' && !['sales', 'ctv'].includes(role)) {
      return res.status(403).json({ ok: false, error: 'Đại lý chỉ có thể tạo tài khoản Nhân viên kinh doanh (Sales) hoặc CTV.' });
    }
    if (req.user.role === 'sales' && role !== 'ctv') {
      return res.status(403).json({ ok: false, error: 'Nhân viên kinh doanh chỉ có thể tạo tài khoản Cộng tác viên (CTV).' });
    }

    let resolvedParentId = parentId ? Number(parentId) : req.user.id;
    let resolvedAgencyId = null;

    if (role === 'agency') {
      resolvedParentId = req.user.id;
    } else if (role === 'sales' || role === 'ctv') {
      const parentRow = db.prepare('SELECT * FROM users WHERE id = ?').get(resolvedParentId);
      if (parentRow) {
        resolvedAgencyId = parentRow.role === 'agency' ? parentRow.id : parentRow.agency_id ?? null;
      }
    }

    const finalRef =
      String(refCode || '')
        .trim()
        .toUpperCase() || `${role.toUpperCase()}-${String(username).toUpperCase().slice(0, 8)}`;

    try {
      const ins = db
        .prepare(`
          INSERT INTO users (username, password_hash, full_name, phone, email, role, parent_id, agency_id, ref_code, commission_rate, active, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
        `)
        .run(
          String(username).trim(),
          hashPassword(password),
          String(fullName).trim(),
          String(phone || '').trim(),
          String(email || '').trim(),
          role,
          resolvedParentId,
          resolvedAgencyId,
          finalRef,
          Number(commissionRate || 0),
          new Date().toISOString()
        );
      const newId = Number(ins.lastInsertRowid);
      if (role === 'agency') {
        db.prepare('UPDATE users SET agency_id = ? WHERE id = ?').run(newId, newId);
      }
      const created = db.prepare('SELECT * FROM users WHERE id = ?').get(newId);
      res.json({ ok: true, agent: sanitizeUser(created) });
    } catch (err) {
      res.status(409).json({ ok: false, error: `Username hoặc mã giới thiệu đã tồn tại (${err.message}).` });
    }
  });

  router.put('/agents/:id', requireAuth(['admin', 'agency']), (req, res) => {
    const id = Number(req.params.id);
    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!target) return res.status(404).json({ ok: false, error: 'Không tìm thấy tài khoản.' });
    if (req.user.role === 'agency' && target.agency_id !== req.user.id && target.parent_id !== req.user.id) {
      return res.status(403).json({ ok: false, error: 'Bạn không có quyền sửa tài khoản thuộc nhánh khác.' });
    }

    const { fullName, phone, email, commissionRate, active, password } = req.body || {};
    db.prepare(`
      UPDATE users
      SET full_name = ?, phone = ?, email = ?, commission_rate = ?, active = ?
      WHERE id = ?
    `).run(
      fullName ?? target.full_name,
      phone ?? target.phone,
      email ?? target.email,
      commissionRate !== undefined ? Number(commissionRate) : target.commission_rate,
      active !== undefined ? (active ? 1 : 0) : target.active,
      id
    );

    if (password && String(password).length >= 6) {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(password), id);
    }

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    res.json({ ok: true, agent: sanitizeUser(updated) });
  });

  // =========================================================================
  // 08. NOTIFICATION LOGS & INTEGRATION SETTINGS (PayOS / Gmail / Zalo OA)
  // =========================================================================
  router.get('/notifications', requireAuth(['admin', 'agency', 'sales']), (_req, res) => {
    const logs = db.prepare('SELECT * FROM notification_logs ORDER BY id DESC LIMIT 120').all();
    res.json({ ok: true, logs });
  });

  router.get('/settings', requireAuth(['admin']), (_req, res) => {
    const payos = getPayOSConfig();
    const notif = getNotificationConfig();
    res.json({
      ok: true,
      settings: {
        payos: {
          isLive: payos.isLive,
          clientId: payos.clientId,
          hasApiKey: Boolean(payos.apiKey),
          hasChecksumKey: Boolean(payos.checksumKey),
          bankBin: payos.bankBin,
          bankName: payos.bankName,
          bankAccount: payos.bankAccount,
          bankOwner: payos.bankOwner,
          allowSimulation: payos.allowSimulation,
        },
        gmail: {
          configured: notif.gmailConfigured,
          gmailUser: notif.gmailUser,
          hasAppPassword: Boolean(notif.gmailAppPassword),
          fromName: notif.gmailFromName,
        },
        zaloOA: {
          configured: notif.zaloConfigured,
          hasAccessToken: Boolean(notif.zaloAccessToken),
          templateId: notif.zaloTemplateId,
          mode: notif.zaloMode,
        },
        publicBaseUrl: getSetting('PUBLIC_BASE_URL', 'http://127.0.0.1:5173'),
      },
    });
  });

  router.put('/settings', requireAuth(['admin']), (req, res) => {
    const allowedKeys = [
      'PAYOS_CLIENT_ID',
      'PAYOS_API_KEY',
      'PAYOS_CHECKSUM_KEY',
      'DEMO_BANK_BIN',
      'DEMO_BANK_NAME',
      'DEMO_BANK_ACCOUNT',
      'DEMO_BANK_OWNER',
      'ALLOW_PAYMENT_SIMULATION',
      'GMAIL_USER',
      'GMAIL_APP_PASSWORD',
      'GMAIL_FROM_NAME',
      'ZALO_OA_ACCESS_TOKEN',
      'ZALO_ZNS_TEMPLATE_ID',
      'ZALO_ZNS_MODE',
      'PUBLIC_BASE_URL',
    ];
    const body = req.body || {};
    for (const k of allowedKeys) {
      if (body[k] !== undefined && body[k] !== '********') {
        setSetting(k, body[k]);
      }
    }
    res.json({ ok: true, message: 'Đã lưu cấu hình PayOS / Gmail / Zalo OA thành công!' });
  });

  return router;
}
