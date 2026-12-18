/**
 * Admin, Agency / Sales / CTV Management & Real-Time Activity Monitoring Routes (Hardened RBAC + Batched SQL)
 * Closes ALL 5 SEC-4 RBAC gaps + fixes L5, L6, L7, L8 & P1 N+1 queries!
 */
import express from 'express';
import crypto from 'node:crypto';
import {
  db,
  getSetting,
  hashPassword,
  normalizeAndValidateSeatIds,
  serializeShowRow,
  setSetting,
  upsertCustomer,
} from '../db.mjs';
import { getVisibleSellerIds, requireAuth, sanitizeUser } from '../auth.mjs';
import { getNotificationConfig, sendOrderNotifications } from '../notifications.mjs';
import { createPayOSPayment, getPayOSConfig } from '../payos.mjs';
import {
  broadcastEvent,
  broadcastShowSeats,
  calculateOrderPricing,
  cancelOrderAndReleaseSeats,
  finalizePaidOrder,
  generateOrderCodes,
  purgeExpiredLocksAndOrders,
  resolveSellerAttribution,
  serializeOrdersBatch,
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

function canAccessOrder(user, orderRow) {
  if (!user || !orderRow) return false;
  const visible = getVisibleSellerIds(user);
  if (visible === null) return true;
  return Boolean(
    (orderRow.seller_user_id && visible.includes(orderRow.seller_user_id)) ||
      (orderRow.agency_user_id && visible.includes(orderRow.agency_user_id))
  );
}

/** Collect all seller IDs under a given user node (self + descendants) for accurate team rollups */
function getTeamIdsForUser(userRow, allUsers) {
  const ids = new Set([userRow.id]);
  if (userRow.role === 'agency') {
    for (const u of allUsers) {
      if (u.agency_id === userRow.id || u.parent_id === userRow.id) ids.add(u.id);
    }
  } else if (userRow.role === 'sales') {
    for (const u of allUsers) {
      if (u.parent_id === userRow.id) ids.add(u.id);
    }
  }
  return Array.from(ids);
}

export function createAdminRouter() {
  const router = express.Router();

  // =========================================================================
  // 05. REAL-TIME ACTIVITY MONITORING DASHBOARD (Scoped RBAC + Accurate Venue Availability!)
  // =========================================================================
  router.get('/analytics', requireAuth(MANAGEMENT_ROLES), (req, res) => {
    purgeExpiredLocksAndOrders();
    const showId = String(req.query.showId || 'ALL');
    const scope = buildSellerScopeClause(req.user, 'o');
    const nowMs = Date.now();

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

    // Batched per-show venue-wide availability + RBAC-scoped sales breakdown (eliminates per-show N+1!)
    const shows = db.prepare('SELECT * FROM shows ORDER BY created_at ASC').all();
    const venueSoldMap = new Map(
      db
        .prepare("SELECT show_id, COUNT(*) as c FROM tickets WHERE status != 'cancelled' GROUP BY show_id")
        .all()
        .map((r) => [r.show_id, Number(r.c)])
    );
    const lockMap = new Map(
      db
        .prepare('SELECT show_id, COUNT(*) as c FROM seat_locks WHERE expires_at > ? GROUP BY show_id')
        .all(nowMs)
        .map((r) => [r.show_id, Number(r.c)])
    );
    const unavailMap = new Map(
      db
        .prepare("SELECT show_id, COUNT(*) as c FROM seat_overrides WHERE status = 'unavailable' GROUP BY show_id")
        .all()
        .map((r) => [r.show_id, Number(r.c)])
    );
    const scopedOrderByShow = new Map(
      db
        .prepare(`
          SELECT o.show_id,
                 COALESCE(SUM(CASE WHEN o.payment_status = 'paid' THEN o.total ELSE 0 END), 0) as revenue,
                 SUM(CASE WHEN o.payment_status = 'paid' THEN 1 ELSE 0 END) as paidOrders
          FROM orders o
          WHERE ${scope.clause}
          GROUP BY o.show_id
        `)
        .all(...scope.params)
        .map((r) => [r.show_id, r])
    );
    const scopedTicketByShow = new Map(
      db
        .prepare(`
          SELECT t.show_id,
                 COUNT(*) as soldTickets,
                 SUM(CASE WHEN t.status = 'checked_in' THEN 1 ELSE 0 END) as checkedInTickets
          FROM tickets t
          INNER JOIN orders o ON o.order_code = t.order_code
          WHERE t.status != 'cancelled' AND ${scope.clause}
          GROUP BY t.show_id
        `)
        .all(...scope.params)
        .map((r) => [r.show_id, r])
    );

    const showBreakdown = shows.map((sh) => {
      const oStats = scopedOrderByShow.get(sh.id);
      const tStats = scopedTicketByShow.get(sh.id);
      const venueSold = venueSoldMap.get(sh.id) || 0;
      const lockedSeats = lockMap.get(sh.id) || 0;
      const unavailableSeats = unavailMap.get(sh.id) || 0;
      return {
        showId: sh.id,
        title: sh.title,
        artist: sh.artist,
        dateLabel: sh.date_label,
        status: sh.status,
        revenue: Number(oStats?.revenue || 0),
        paidOrders: Number(oStats?.paidOrders || 0),
        soldTickets: Number(tStats?.soldTickets || 0),
        checkedInTickets: Number(tStats?.checkedInTickets || 0),
        lockedSeats,
        unavailableSeats,
        // Always reflect TRUE venue-wide remaining seats (even when viewed by Sales/CTV!)
        availableSeats: Math.max(0, TOTAL_SEATS_PER_SHOW - venueSold - lockedSeats - unavailableSeats),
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

    // Agency / Sales / CTV Performance with BOTH direct & team rollup (fixes L7!)
    const visibleIds = getVisibleSellerIds(req.user);
    const allUsers = db.prepare('SELECT * FROM users').all();
    const agentRows =
      visibleIds === null
        ? allUsers.filter((u) => ['admin', 'agency', 'sales', 'ctv'].includes(u.role))
        : allUsers.filter((u) => visibleIds.includes(u.id));

    const paidOrdersAll =
      showId !== 'ALL'
        ? db.prepare("SELECT seller_user_id, agency_user_id, seat_count, total, commission_amount FROM orders WHERE payment_status = 'paid' AND show_id = ?").all(showId)
        : db.prepare("SELECT seller_user_id, agency_user_id, seat_count, total, commission_amount FROM orders WHERE payment_status = 'paid'").all();

    const agentPerformance = agentRows.map((u) => {
      const teamIds = new Set(getTeamIdsForUser(u, allUsers));
      let paidOrders = 0;
      let ticketsSold = 0;
      let revenue = 0;
      let directRevenue = 0;
      let commission = 0;

      for (const o of paidOrdersAll) {
        const isDirect = o.seller_user_id === u.id;
        const isInTeam = (o.seller_user_id && teamIds.has(o.seller_user_id)) || (u.role === 'agency' && o.agency_user_id === u.id);
        if (isDirect) {
          directRevenue += Number(o.total || 0);
        }
        if (isInTeam) {
          paidOrders += 1;
          ticketsSold += Number(o.seat_count || 0);
          revenue += Number(o.total || 0);
          commission += Number(o.commission_amount || 0);
        }
      }

      return {
        ...sanitizeUser(u),
        paidOrders,
        ticketsSold,
        revenue,
        directRevenue,
        commission,
      };
    });

    // Scope recentCheckins strictly to visible seller orders (closes SEC-4 leak!)
    const checkinWhere = [scope.clause];
    const checkinParams = [...scope.params];
    if (showId !== 'ALL') {
      checkinWhere.push('cl.show_id = ?');
      checkinParams.push(showId);
    }
    const recentCheckins =
      visibleIds === null
        ? showId !== 'ALL'
          ? db.prepare('SELECT * FROM checkin_logs WHERE show_id = ? ORDER BY id DESC LIMIT 20').all(showId)
          : db.prepare('SELECT * FROM checkin_logs ORDER BY id DESC LIMIT 20').all()
        : db
            .prepare(`
              SELECT cl.* FROM checkin_logs cl
              INNER JOIN orders o ON o.order_code = cl.order_code
              WHERE ${checkinWhere.join(' AND ')}
              ORDER BY cl.id DESC LIMIT 20
            `)
            .all(...checkinParams);

    const activeShows = showBreakdown.filter((s) => showId === 'ALL' || s.showId === showId);
    const capacity = activeShows.length * TOTAL_SEATS_PER_SHOW;
    const totalSold = Number(ticketSummary?.soldTickets || 0);
    const totalCheckedIn = Number(ticketSummary?.checkedInTickets || 0);
    const totalLocked = activeShows.reduce((acc, s) => acc + s.lockedSeats, 0);
    const totalAvailable = activeShows.reduce((acc, s) => acc + s.availableSeats, 0);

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
        availableSeats: totalAvailable,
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
    broadcastEvent({ type: 'shows_update' }, 'public');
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
    broadcastEvent({ type: 'shows_update', showId }, 'public');
    res.json({ ok: true, show: serializeShowRow(updated) });
  });

  // =========================================================================
  // 03. SEAT MAP OVERRIDES (Lock/Unlock VIP/Internal seats)
  // =========================================================================
  router.post('/shows/:showId/seat-overrides', requireAuth(['admin']), (req, res) => {
    const { showId } = req.params;
    const { seatIds: rawSeatIds, status, tierOverride = null, note = '' } = req.body || {};
    const seatCheck = normalizeAndValidateSeatIds(rawSeatIds, { maxSeats: 100 });
    if (!seatCheck.ok) return res.status(400).json({ ok: false, error: seatCheck.error });
    const seatIds = seatCheck.seatIds;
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
  // 03 & 04. ORDERS (BATCHED — ZERO N+1!), MANUAL AGENT BOOKING & SCOPED CUSTOMERS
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

    res.json({ ok: true, orders: serializeOrdersBatch(rows, { includeViewToken: true }) });
  });

  /**
   * Admin / Agency / Sales / CTV places an order on behalf of a customer:
   * - Validates canonical seats + checks seat_overrides (locked VIP) + active seat_locks + sold tickets!
   * - SEC-4 FIX: Only `admin` may immediately mark as paid (`cash_counter`); Agency/Sales/CTV create a PayOS VietQR payment link for the customer!
   */
  router.post('/orders/manual', requireAuth(MANAGEMENT_ROLES), async (req, res) => {
    const { showId, seatIds: rawSeatIds, customerName, customerPhone, customerEmail, voucherCode, markAsPaid = true, notes = '' } =
      req.body || {};
    const show = db.prepare('SELECT * FROM shows WHERE id = ?').get(showId);
    if (!show) return res.status(404).json({ ok: false, error: 'Không tìm thấy suất diễn.' });

    const seatCheck = normalizeAndValidateSeatIds(rawSeatIds, { maxSeats: 20 });
    if (!seatCheck.ok) return res.status(400).json({ ok: false, error: seatCheck.error });
    const seatIds = seatCheck.seatIds;

    const cleanName = String(customerName || '').trim();
    const cleanPhone = String(customerPhone || '').trim();
    const cleanEmail = String(customerEmail || '').trim();
    if (!cleanName || !cleanPhone) {
      return res.status(400).json({ ok: false, error: 'Vui lòng nhập họ tên và số điện thoại khách.' });
    }

    purgeExpiredLocksAndOrders();
    const nowMs = Date.now();
    const { orderCode, payosOrderCode, viewToken } = generateOrderCodes();
    const expiresAt = nowMs + 15 * 60 * 1000;
    // Strictly restrict instant unpaid-free ticket minting to Admin only!
    const shouldMarkPaidNow = req.user.role === 'admin' && Boolean(markAsPaid);

    // Atomic conflict check + seat lock inside BEGIN IMMEDIATE (prevents stealing active locks or locked VIP seats!)
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const seatId of seatIds) {
        const ov = db
          .prepare('SELECT status FROM seat_overrides WHERE show_id = ? AND seat_id = ?')
          .get(showId, seatId);
        if (ov && ov.status === 'unavailable' && req.user.role !== 'admin') {
          db.exec('ROLLBACK');
          return res.status(409).json({ ok: false, error: `Ghế ${seatId} đang bị Admin khóa nội bộ.` });
        }
        const taken = db
          .prepare("SELECT ticket_code FROM tickets WHERE show_id = ? AND seat_id = ? AND status != 'cancelled'")
          .get(showId, seatId);
        if (taken) {
          db.exec('ROLLBACK');
          return res.status(409).json({ ok: false, error: `Ghế ${seatId} đã bán.` });
        }
        const lock = db
          .prepare('SELECT holder_id, expires_at FROM seat_locks WHERE show_id = ? AND seat_id = ? AND expires_at > ?')
          .get(showId, seatId, nowMs);
        if (lock) {
          db.exec('ROLLBACK');
          return res.status(409).json({ ok: false, error: `Ghế ${seatId} đang có khách giữ chỗ thanh toán PayOS.` });
        }
      }

      const lockStmt = db.prepare(`
        INSERT INTO seat_locks (show_id, seat_id, holder_id, order_code, expires_at)
        VALUES (?, ?, ?, ?, ?)
      `);
      for (const seatId of seatIds) {
        lockStmt.run(showId, seatId, `staff_${req.user.id}`, orderCode, expiresAt);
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

    const pricing = calculateOrderPricing(show, seatIds, voucherCode);
    const attribution = resolveSellerAttribution({ actorUser: req.user });
    const commissionAmount = Math.round((pricing.total * attribution.commissionRate) / 100);
    const customerId = upsertCustomer({ fullName: cleanName, phone: cleanPhone, email: cleanEmail });

    let payosPayment = null;
    if (!shouldMarkPaidNow) {
      payosPayment = await createPayOSPayment({
        payosOrderCode,
        orderCode,
        viewToken,
        amount: pricing.total,
        description: `${orderCode} MOMANG`,
        buyerName: cleanName,
        buyerEmail: cleanEmail,
        buyerPhone: cleanPhone,
        items: pricing.lineItems.map((it) => ({ name: `Ve ${it.seatId} (${it.tier})`, quantity: 1, price: it.price })),
        expiredAtSec: Math.floor(expiresAt / 1000),
      });
      if (!payosPayment.ok) {
        db.prepare('DELETE FROM seat_locks WHERE show_id = ? AND order_code = ?').run(showId, orderCode);
        broadcastShowSeats(showId);
        return res.status(502).json({ ok: false, error: payosPayment.error });
      }
    }

    db.prepare(`
      INSERT INTO orders (
        order_code, payos_order_code, show_id, customer_id,
        customer_name, customer_phone, customer_email,
        seat_ids_json, seat_count, voucher_code, subtotal, discount, total,
        payment_status, payment_method, payos_checkout_url, payos_qr_code, payos_payment_link_id, expires_at,
        seller_user_id, agency_user_id, ref_code, commission_amount, source, notes, view_token, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
      pricing.subtotal,
      pricing.discount,
      pricing.total,
      shouldMarkPaidNow ? 'cash_counter' : 'payos',
      payosPayment?.checkoutUrl || '',
      payosPayment?.qrCode || '',
      payosPayment?.paymentLinkId || '',
      expiresAt,
      attribution.sellerUserId,
      attribution.agencyUserId,
      attribution.refCode,
      commissionAmount,
      req.user.role === 'admin' ? 'admin_manual' : 'agent_portal',
      String(notes || ''),
      viewToken,
      new Date().toISOString()
    );

    if (shouldMarkPaidNow) {
      const finalized = await finalizePaidOrder(orderCode, {
        reference: `MANUAL-${req.user.username.toUpperCase()}`,
        paymentMethod: 'cash_counter',
        triggerNotifications: true,
        backgroundNotify: true,
      });
      return res.status(finalized.ok ? 200 : 409).json(finalized);
    }

    broadcastShowSeats(showId);
    const row = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
    res.json({
      ok: true,
      pendingPaymentRequired: true,
      order: serializeOrderWithDetails(row, { includeViewToken: true }),
      payment: payosPayment
        ? {
            provider: 'payos',
            mode: payosPayment.mode,
            allowSimulation: getPayOSConfig().allowSimulation && process.env.NODE_ENV !== 'production',
            checkoutUrl: payosPayment.checkoutUrl,
            qrCode: payosPayment.qrCode,
            qrImageUrl: payosPayment.qrImageUrl,
            bankInfo: payosPayment.bankInfo,
            expiresAt,
          }
        : null,
    });
  });

  router.post('/orders/:orderCode/mark-paid', requireAuth(['admin']), async (req, res) => {
    const out = await finalizePaidOrder(req.params.orderCode, {
      reference: `ADMIN-${req.user.username.toUpperCase()}-${Date.now().toString(36).toUpperCase()}`,
      paymentMethod: req.body?.paymentMethod || 'cash_counter',
      triggerNotifications: true,
      backgroundNotify: true,
    });
    res.status(out.ok ? 200 : 400).json(out);
  });

  router.post('/orders/:orderCode/cancel', requireAuth(['admin']), (req, res) => {
    const out = cancelOrderAndReleaseSeats(req.params.orderCode, req.body?.reason || 'Admin hủy đơn');
    res.status(out.ok ? 200 : 400).json(out);
  });

  // SEC-4 FIX: Verify seller scope before allowing ticket resend!
  router.post('/orders/:orderCode/resend-tickets', requireAuth(['admin', 'agency', 'sales']), async (req, res) => {
    const order = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(req.params.orderCode);
    if (!order) return res.status(404).json({ ok: false, error: 'Không tìm thấy đơn hàng.' });
    if (!canAccessOrder(req.user, order)) {
      return res.status(403).json({ ok: false, error: 'Bạn không có quyền gửi lại vé cho đơn thuộc nhánh khác.' });
    }
    const channel = req.body?.channel || null;
    const results = await sendOrderNotifications(req.params.orderCode, channel);
    res.json({ ok: true, results });
  });

  // SEC-4 FIX: Strictly scope CRM customers list to visible seller branch!
  router.get('/customers', requireAuth(MANAGEMENT_ROLES), (req, res) => {
    const q = String(req.query.q || '').trim();
    const like = `%${q}%`;
    const visibleIds = getVisibleSellerIds(req.user);

    if (visibleIds === null) {
      const rows = q
        ? db
            .prepare('SELECT * FROM customers WHERE full_name LIKE ? OR phone LIKE ? OR email LIKE ? ORDER BY last_order_at DESC LIMIT 200')
            .all(like, like, like)
        : db.prepare('SELECT * FROM customers ORDER BY last_order_at DESC LIMIT 200').all();
      return res.json({ ok: true, customers: rows });
    }

    const scope = buildSellerScopeClause(req.user, 'o');
    const where = [scope.clause];
    const params = [...scope.params];
    if (q) {
      where.push('(c.full_name LIKE ? OR c.phone LIKE ? OR c.email LIKE ?)');
      params.push(like, like, like);
    }
    const rows = db
      .prepare(`
        SELECT DISTINCT c.*
        FROM customers c
        INNER JOIN orders o ON o.customer_id = c.id
        WHERE ${where.join(' AND ')}
        ORDER BY c.last_order_at DESC
        LIMIT 200
      `)
      .all(...params);
    return res.json({ ok: true, customers: rows });
  });

  // =========================================================================
  // 04. AGENCY / SALES / CTV / CHECK-IN HIERARCHY CRUD (Hardened RBAC!)
  // =========================================================================
  router.get('/agents', requireAuth(MANAGEMENT_ROLES), (req, res) => {
    const visibleIds = getVisibleSellerIds(req.user);
    const allUsers = db
      .prepare("SELECT * FROM users ORDER BY CASE role WHEN 'admin' THEN 1 WHEN 'agency' THEN 2 WHEN 'sales' THEN 3 WHEN 'ctv' THEN 4 ELSE 5 END, id ASC")
      .all();
    const rows = visibleIds === null ? allUsers : allUsers.filter((u) => visibleIds.includes(u.id));
    const byId = new Map(allUsers.map((r) => [r.id, r]));

    const paidOrdersAll = db
      .prepare("SELECT seller_user_id, agency_user_id, seat_count, total, commission_amount FROM orders WHERE payment_status = 'paid'")
      .all();

    const agents = rows.map((u) => {
      const teamIds = new Set(getTeamIdsForUser(u, allUsers));
      let paidOrders = 0;
      let ticketsSold = 0;
      let revenue = 0;
      let directRevenue = 0;
      let commission = 0;

      for (const o of paidOrdersAll) {
        if (o.seller_user_id === u.id) directRevenue += Number(o.total || 0);
        const isInTeam = (o.seller_user_id && teamIds.has(o.seller_user_id)) || (u.role === 'agency' && o.agency_user_id === u.id);
        if (isInTeam) {
          paidOrders += 1;
          ticketsSold += Number(o.seat_count || 0);
          revenue += Number(o.total || 0);
          commission += Number(o.commission_amount || 0);
        }
      }

      const parent = u.parent_id ? byId.get(u.parent_id) : null;
      return {
        ...sanitizeUser(u),
        parentName: parent?.full_name || null,
        paidOrders,
        ticketsSold,
        revenue,
        directRevenue,
        commission,
      };
    });
    res.json({ ok: true, agents });
  });

  router.post('/agents', requireAuth(['admin', 'agency', 'sales']), (req, res) => {
    const { username, password, fullName, phone, email, role, parentId, refCode, commissionRate } = req.body || {};
    if (!username || !password || !fullName || !role) {
      return res.status(400).json({ ok: false, error: 'Thiếu username, mật khẩu, họ tên hoặc vai trò.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ ok: false, error: 'Mật khẩu phải có tối thiểu 6 ký tự.' });
    }

    if (req.user.role === 'agency' && !['sales', 'ctv'].includes(role)) {
      return res.status(403).json({ ok: false, error: 'Đại lý chỉ có thể tạo tài khoản NV kinh doanh (Sales) hoặc CTV.' });
    }
    if (req.user.role === 'sales' && role !== 'ctv') {
      return res.status(403).json({ ok: false, error: 'Nhân viên kinh doanh chỉ có thể tạo tài khoản Cộng tác viên (CTV).' });
    }

    const rateNum = Number(commissionRate || 0);
    if (req.user.role !== 'admin' && (rateNum < 0 || rateNum > Number(req.user.commission_rate || 0))) {
      return res.status(403).json({
        ok: false,
        error: `Không thể đặt hoa hồng (${rateNum}%) vượt quá mức của bạn (${req.user.commission_rate}%).`,
      });
    }

    // SEC-4 FIX: Validate parentId belongs inside caller's visible branch!
    let resolvedParentId = req.user.id;
    if (parentId) {
      const requestedParent = Number(parentId);
      const visible = getVisibleSellerIds(req.user);
      if (visible === null || visible.includes(requestedParent)) {
        resolvedParentId = requestedParent;
      } else {
        return res.status(403).json({ ok: false, error: 'Không thể gán tài khoản vào nhánh đại lý khác.' });
      }
    }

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
          rateNum,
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

    // SEC-4 FIX: Prevent agency from modifying their own account (self-commission escalation!) or other branches
    if (req.user.role === 'agency') {
      if (target.id === req.user.id) {
        return res.status(403).json({ ok: false, error: 'Đại lý không thể tự chỉnh sửa hoa hồng/trạng thái của chính mình.' });
      }
      if (target.agency_id !== req.user.id && target.parent_id !== req.user.id) {
        return res.status(403).json({ ok: false, error: 'Bạn không có quyền sửa tài khoản thuộc nhánh khác.' });
      }
    }

    const { fullName, phone, email, commissionRate, active, password } = req.body || {};
    const nextRate = commissionRate !== undefined ? Number(commissionRate) : target.commission_rate;
    if (req.user.role !== 'admin' && (nextRate < 0 || nextRate > Number(req.user.commission_rate || 0))) {
      return res.status(403).json({
        ok: false,
        error: `Không thể đặt hoa hồng (${nextRate}%) vượt quá mức của bạn (${req.user.commission_rate}%).`,
      });
    }

    db.prepare(`
      UPDATE users
      SET full_name = ?, phone = ?, email = ?, commission_rate = ?, active = ?
      WHERE id = ?
    `).run(
      fullName ?? target.full_name,
      phone ?? target.phone,
      email ?? target.email,
      nextRate,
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
  // 08. SCOPED NOTIFICATION LOGS & INTEGRATION SETTINGS
  // =========================================================================
  router.get('/notifications', requireAuth(['admin', 'agency', 'sales']), (req, res) => {
    const visibleIds = getVisibleSellerIds(req.user);
    if (visibleIds === null) {
      const logs = db.prepare('SELECT * FROM notification_logs ORDER BY id DESC LIMIT 120').all();
      return res.json({ ok: true, logs });
    }
    const scope = buildSellerScopeClause(req.user, 'o');
    const logs = db
      .prepare(`
        SELECT nl.* FROM notification_logs nl
        INNER JOIN orders o ON o.order_code = nl.order_code
        WHERE ${scope.clause}
        ORDER BY nl.id DESC
        LIMIT 120
      `)
      .all(...scope.params);
    return res.json({ ok: true, logs });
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
          hasRefreshToken: Boolean(notif.zaloRefreshToken),
          appId: notif.zaloAppId || '',
          hasAppSecret: Boolean(notif.zaloAppSecret),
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
      'ZALO_OA_REFRESH_TOKEN',
      'ZALO_APP_ID',
      'ZALO_APP_SECRET',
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
