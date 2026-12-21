/**
 * Admin Portal V2 — Commercial Operations, Dynamic Pricing Phases, Per-Show Seat Overrides,
 * Live DB Vouchers, Dynamic Commission Rules (Show × Date × Tier × Agent), Payout Reconciliation,
 * Paginated Orders + Post-Sale Ops (Edit Customer / Swap Seats), CRM & Immutable Audit Logs.
 */
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  db,
  extractIsoDateFromLabel,
  getSetting,
  getShowEndTimestampMs,
  getVietnamDateStr,
  hashPassword,
  isShowPastEndTime,
  logAdminAudit,
  normalizeAndValidateSeatIds,
  serializeShowRow,
  setSetting,
  upsertCustomer,
} from '../db.mjs';
import { getVisibleSellerIds, requireAuth, sanitizeUser } from '../auth.mjs';
import { getNotificationConfig, sendOrderNotifications } from '../notifications.mjs';
import { createPayOSPayment, getPayOSConfig } from '../payos.mjs';
import { issueTicketsForOrder } from '../qrTickets.mjs';
import {
  broadcastEvent,
  broadcastShowSeats,
  calculateCommissionBreakdown,
  calculateOrderPricing,
  cancelOrderAndReleaseSeats,
  computeShowAvailabilityMap,
  deriveShowEffectiveStatus,
  enrichShowWithLifecycle,
  finalizePaidOrder,
  generateOrderCodes,
  purgeExpiredLocksAndOrders,
  resolveCommissionRateForUser,
  resolveSellerAttribution,
  serializeOrdersBatch,
  serializeOrderWithDetails,
  serializeVoucherRow,
} from '../orderService.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = path.resolve(__dirname, '../../public/images/uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const MANAGEMENT_ROLES = ['admin', 'agency', 'sales', 'ctv'];
const TOTAL_SEATS_PER_SHOW = 874;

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

function canAccessCustomer(user, customerRow) {
  if (!user || !customerRow) return false;
  const visible = getVisibleSellerIds(user);
  if (visible === null) return true;
  if (customerRow.assigned_to_user_id && visible.includes(customerRow.assigned_to_user_id)) {
    return true;
  }
  const scope = buildSellerScopeClause(user, 'o');
  const linked = db
    .prepare(`SELECT 1 as ok FROM orders o WHERE o.customer_id = ? AND ${scope.clause} LIMIT 1`)
    .get(customerRow.id, ...scope.params);
  return Boolean(linked);
}

/** Collect all seller IDs under a given user node (self + descendants) */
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

/** Append optional Vietnam-date range filter (YYYY-MM-DD) onto SQL WHERE clauses */
function appendDateRange(whereArr, paramsArr, colExpr, fromDate, toDate) {
  const cleanFrom = String(fromDate || '').trim();
  const cleanTo = String(toDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleanFrom)) {
    whereArr.push(`substr(datetime(${colExpr}, '+7 hours'), 1, 10) >= ?`);
    paramsArr.push(cleanFrom);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleanTo)) {
    whereArr.push(`substr(datetime(${colExpr}, '+7 hours'), 1, 10) <= ?`);
    paramsArr.push(cleanTo);
  }
}

/** Compute per-agent direct revenue, team revenue, direct earned commission & agency override earned commission */
function computeAgentMetrics(agentRows, allUsers, paidOrders, { showId = 'ALL' } = {}) {
  const payoutsByUser = new Map();
  const pRows =
    showId && showId !== 'ALL'
      ? db
          .prepare(
            "SELECT user_id, COALESCE(SUM(amount), 0) as paid_out FROM commission_payouts WHERE status = 'paid' AND show_id = ? GROUP BY user_id"
          )
          .all(showId)
      : db
          .prepare(
            "SELECT user_id, COALESCE(SUM(amount), 0) as paid_out FROM commission_payouts WHERE status = 'paid' GROUP BY user_id"
          )
          .all();
  for (const r of pRows) payoutsByUser.set(r.user_id, Number(r.paid_out || 0));

  return agentRows.map((u) => {
    const teamIds = new Set(getTeamIdsForUser(u, allUsers));
    let paidOrdersCount = 0;
    let ticketsSold = 0;
    let revenue = 0;
    let directRevenue = 0;
    let directCommission = 0;
    let overrideCommission = 0;

    for (const o of paidOrders) {
      const isDirect = o.seller_user_id === u.id;
      const isOverrideForAgency = u.role === 'agency' && o.agency_user_id === u.id && o.seller_user_id !== u.id;
      const isInTeam =
        (o.seller_user_id && teamIds.has(o.seller_user_id)) || (u.role === 'agency' && o.agency_user_id === u.id);

      const sComm = Number(o.seller_commission_amount ?? o.commission_amount ?? 0);
      const aOver = Number(o.agency_override_amount ?? 0);

      if (isDirect) {
        directRevenue += Number(o.total || 0);
        directCommission += sComm;
      }
      if (isOverrideForAgency) {
        overrideCommission += aOver;
      }
      if (isInTeam) {
        paidOrdersCount += 1;
        ticketsSold += Number(o.seat_count || 0);
        revenue += Number(o.total || 0);
      }
    }

    const totalEarned = directCommission + overrideCommission;
    const paidOut = payoutsByUser.get(u.id) || 0;

    return {
      ...sanitizeUser(u),
      paidOrders: paidOrdersCount,
      ticketsSold,
      revenue,
      directRevenue,
      directCommission,
      overrideCommission,
      commission: totalEarned,
      paidOut,
      balanceDue: Math.max(0, totalEarned - paidOut),
    };
  });
}

export function createAdminRouter() {
  const router = express.Router();

  // =========================================================================
  // 05. REAL-TIME ANALYTICS DASHBOARD V2 (Date Range + Daily Charts + Net Revenue!)
  // =========================================================================
  router.get('/analytics', requireAuth(MANAGEMENT_ROLES), (req, res) => {
    purgeExpiredLocksAndOrders();
    const showId = String(req.query.showId || 'ALL');
    const fromDate = String(req.query.fromDate || '').trim();
    const toDate = String(req.query.toDate || '').trim();
    const scope = buildSellerScopeClause(req.user, 'o');
    const nowMs = Date.now();

    const orderWhere = [scope.clause];
    const orderParams = [...scope.params];
    if (showId !== 'ALL') {
      orderWhere.push('o.show_id = ?');
      orderParams.push(showId);
    }
    appendDateRange(orderWhere, orderParams, 'o.created_at', fromDate, toDate);

    const orderSummary = db
      .prepare(`
        SELECT
          COALESCE(SUM(CASE WHEN o.payment_status = 'paid' THEN o.subtotal ELSE 0 END), 0) as grossSubtotal,
          COALESCE(SUM(CASE WHEN o.payment_status = 'paid' THEN o.discount ELSE 0 END), 0) as totalVoucherDiscount,
          COALESCE(SUM(CASE WHEN o.payment_status = 'paid' THEN o.total ELSE 0 END), 0) as paidRevenue,
          COALESCE(SUM(CASE WHEN o.payment_status = 'pending' THEN o.total ELSE 0 END), 0) as pendingRevenue,
          SUM(CASE WHEN o.payment_status = 'paid' THEN 1 ELSE 0 END) as paidOrders,
          SUM(CASE WHEN o.payment_status = 'pending' THEN 1 ELSE 0 END) as pendingOrders,
          SUM(CASE WHEN o.payment_status = 'cancelled' THEN 1 ELSE 0 END) as cancelledOrders,
          COALESCE(SUM(CASE WHEN o.payment_status = 'paid' THEN o.seller_commission_amount ELSE 0 END), 0) as sellerCommission,
          COALESCE(SUM(CASE WHEN o.payment_status = 'paid' THEN o.agency_override_amount ELSE 0 END), 0) as agencyOverrideCommission,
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
    appendDateRange(ticketWhere, ticketParams, 'o.created_at', fromDate, toDate);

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

    // Daily time-series for visual charts (Vietnam local date!)
    const dailyRows = db
      .prepare(`
        SELECT
          substr(datetime(o.created_at, '+7 hours'), 1, 10) as day,
          COUNT(*) as orders,
          COALESCE(SUM(o.seat_count), 0) as tickets,
          COALESCE(SUM(o.subtotal), 0) as grossSubtotal,
          COALESCE(SUM(o.discount), 0) as discount,
          COALESCE(SUM(o.total), 0) as revenue,
          COALESCE(SUM(o.commission_amount), 0) as commission
        FROM orders o
        WHERE o.payment_status = 'paid' AND ${orderWhere.join(' AND ')}
        GROUP BY day
        ORDER BY day ASC
        LIMIT 60
      `)
      .all(...orderParams);

    const dailySeries = dailyRows.map((r) => ({
      date: r.day,
      orders: Number(r.orders || 0),
      tickets: Number(r.tickets || 0),
      revenue: Number(r.revenue || 0),
      discount: Number(r.discount || 0),
      commission: Number(r.commission || 0),
      netRevenue: Math.max(0, Number(r.revenue || 0) - Number(r.commission || 0)),
    }));

    // Sales Channel Mix (Direct vs Agency vs Sales vs CTV)
    const channelRows = db
      .prepare(`
        SELECT
          COALESCE(u.role, 'direct') as channel,
          COUNT(*) as orders,
          COALESCE(SUM(o.seat_count), 0) as tickets,
          COALESCE(SUM(o.total), 0) as revenue
        FROM orders o
        LEFT JOIN users u ON u.id = o.seller_user_id
        WHERE o.payment_status = 'paid' AND ${orderWhere.join(' AND ')}
        GROUP BY channel
      `)
      .all(...orderParams);

    const channelBreakdown = channelRows.map((r) => ({
      channel: r.channel === 'admin' ? 'direct' : r.channel,
      orders: Number(r.orders || 0),
      tickets: Number(r.tickets || 0),
      revenue: Number(r.revenue || 0),
    }));

    // Per-Show breakdown (venue-wide availability + RBAC-scoped date-filtered sales)
    const shows = db.prepare('SELECT * FROM shows ORDER BY show_date ASC, created_at ASC').all();
    const venueSoldMap = new Map(
      db
        .prepare("SELECT show_id, COUNT(*) as c FROM tickets WHERE status != 'cancelled' GROUP BY show_id")
        .all()
        .map((r) => [r.show_id, Number(r.c)])
    );
    const lockMap = new Map(
      db
        .prepare(`
          SELECT sl.show_id, COUNT(*) as c
          FROM seat_locks sl
          WHERE sl.expires_at > ?
            AND NOT EXISTS (
              SELECT 1 FROM tickets t WHERE t.show_id = sl.show_id AND t.seat_id = sl.seat_id AND t.status != 'cancelled'
            )
          GROUP BY sl.show_id
        `)
        .all(nowMs)
        .map((r) => [r.show_id, Number(r.c)])
    );
    const unavailMap = new Map(
      db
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
        .all(nowMs)
        .map((r) => [r.show_id, Number(r.c)])
    );

    const showOrderWhere = [scope.clause];
    const showOrderParams = [...scope.params];
    appendDateRange(showOrderWhere, showOrderParams, 'o.created_at', fromDate, toDate);

    const scopedOrderByShow = new Map(
      db
        .prepare(`
          SELECT o.show_id,
                 COALESCE(SUM(CASE WHEN o.payment_status = 'paid' THEN o.total ELSE 0 END), 0) as revenue,
                 COALESCE(SUM(CASE WHEN o.payment_status = 'paid' THEN o.discount ELSE 0 END), 0) as discount,
                 COALESCE(SUM(CASE WHEN o.payment_status = 'paid' THEN o.commission_amount ELSE 0 END), 0) as commission,
                 SUM(CASE WHEN o.payment_status = 'paid' THEN 1 ELSE 0 END) as paidOrders
          FROM orders o
          WHERE ${showOrderWhere.join(' AND ')}
          GROUP BY o.show_id
        `)
        .all(...showOrderParams)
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
          WHERE t.status != 'cancelled' AND ${showOrderWhere.join(' AND ')}
          GROUP BY t.show_id
        `)
        .all(...showOrderParams)
        .map((r) => [r.show_id, r])
    );

    const showBreakdown = shows.map((sh) => {
      const oStats = scopedOrderByShow.get(sh.id);
      const tStats = scopedTicketByShow.get(sh.id);
      const venueSold = venueSoldMap.get(sh.id) || 0;
      const lockedSeats = lockMap.get(sh.id) || 0;
      const unavailableSeats = unavailMap.get(sh.id) || 0;
      const revenue = Number(oStats?.revenue || 0);
      const commission = Number(oStats?.commission || 0);
      const availableSeats = Math.max(0, TOTAL_SEATS_PER_SHOW - venueSold - lockedSeats - unavailableSeats);
      const effectiveStatus = deriveShowEffectiveStatus(sh, {
        soldCount: venueSold,
        lockedCount: lockedSeats,
        unavailableCount: unavailableSeats,
        availableCount: availableSeats,
      });
      return {
        showId: sh.id,
        title: sh.title,
        artist: sh.artist,
        dateLabel: sh.date_label,
        showDate: sh.show_date || '',
        status: sh.status,
        effectiveStatus,
        isSoldOut: effectiveStatus === 'sold_out',
        revenue,
        discount: Number(oStats?.discount || 0),
        commission,
        netRevenue: Math.max(0, revenue - commission),
        paidOrders: Number(oStats?.paidOrders || 0),
        soldTickets: Number(tStats?.soldTickets || 0),
        checkedInTickets: Number(tStats?.checkedInTickets || 0),
        lockedSeats,
        unavailableSeats,
        availableSeats,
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

    const visibleIds = getVisibleSellerIds(req.user);
    const allUsers = db.prepare('SELECT * FROM users').all();
    const agentRows =
      visibleIds === null
        ? allUsers.filter((u) => ['admin', 'agency', 'sales', 'ctv'].includes(u.role))
        : allUsers.filter((u) => visibleIds.includes(u.id));

    const paidOrdersForAgents = db
      .prepare(`
        SELECT o.seller_user_id, o.agency_user_id, o.seat_count, o.total,
               o.commission_amount, o.seller_commission_amount, o.agency_override_amount
        FROM orders o
        WHERE o.payment_status = 'paid' AND ${orderWhere.join(' AND ')}
      `)
      .all(...orderParams);

    const agentPerformance = computeAgentMetrics(agentRows, allUsers, paidOrdersForAgents, { showId });

    // Recent gate check-ins
    const checkinWhere = [scope.clause];
    const checkinParams = [...scope.params];
    if (showId !== 'ALL') {
      checkinWhere.push('cl.show_id = ?');
      checkinParams.push(showId);
    }
    const recentCheckins =
      visibleIds === null
        ? showId !== 'ALL'
          ? db.prepare('SELECT * FROM checkin_logs WHERE show_id = ? ORDER BY id DESC LIMIT 25').all(showId)
          : db.prepare('SELECT * FROM checkin_logs ORDER BY id DESC LIMIT 25').all()
        : db
            .prepare(`
              SELECT cl.* FROM checkin_logs cl
              INNER JOIN orders o ON o.order_code = cl.order_code
              WHERE ${checkinWhere.join(' AND ')}
              ORDER BY cl.id DESC LIMIT 25
            `)
            .all(...checkinParams);

    const activeShows = showBreakdown.filter((s) => showId === 'ALL' || s.showId === showId);
    const capacity = activeShows.length * TOTAL_SEATS_PER_SHOW;
    const totalSold = Number(ticketSummary?.soldTickets || 0);
    const totalCheckedIn = Number(ticketSummary?.checkedInTickets || 0);
    const totalLocked = activeShows.reduce((acc, s) => acc + s.lockedSeats, 0);
    const totalAvailable = activeShows.reduce((acc, s) => acc + s.availableSeats, 0);
    const paidRevenue = Number(orderSummary?.paidRevenue || 0);
    const totalCommission = Number(orderSummary?.totalCommission || 0);

    res.json({
      ok: true,
      showId,
      fromDate,
      toDate,
      kpi: {
        grossSubtotal: Number(orderSummary?.grossSubtotal || 0),
        totalVoucherDiscount: Number(orderSummary?.totalVoucherDiscount || 0),
        paidRevenue,
        pendingRevenue: Number(orderSummary?.pendingRevenue || 0),
        paidOrders: Number(orderSummary?.paidOrders || 0),
        pendingOrders: Number(orderSummary?.pendingOrders || 0),
        cancelledOrders: Number(orderSummary?.cancelledOrders || 0),
        sellerCommission: Number(orderSummary?.sellerCommission || 0),
        agencyOverrideCommission: Number(orderSummary?.agencyOverrideCommission || 0),
        totalCommission,
        netRevenue: Math.max(0, paidRevenue - totalCommission),
        soldTickets: totalSold,
        checkedInTickets: totalCheckedIn,
        checkinRatePct: totalSold > 0 ? Number(((totalCheckedIn / totalSold) * 100).toFixed(1)) : 0,
        lockedSeats: totalLocked,
        availableSeats: totalAvailable,
        capacity,
      },
      dailySeries,
      channelBreakdown,
      showBreakdown,
      tierBreakdown,
      agentPerformance,
      recentCheckins,
    });
  });

  // =========================================================================
  // 03. SHOWS, MULTI-LAYER PRICING PHASES, POSTER UPLOAD & SEAT OVERRIDES
  // =========================================================================
  router.get('/shows', requireAuth(MANAGEMENT_ROLES), (_req, res) => {
    purgeExpiredLocksAndOrders();
    const rows = db.prepare('SELECT * FROM shows ORDER BY show_date ASC, created_at ASC').all();
    const ovCounts = new Map(
      db
        .prepare('SELECT show_id, COUNT(*) as c FROM seat_overrides GROUP BY show_id')
        .all()
        .map((r) => [r.show_id, Number(r.c)])
    );
    const availMap = computeShowAvailabilityMap(Date.now());
    const shows = rows.map((r) => ({
      ...enrichShowWithLifecycle(r, availMap.get(r.id), { includePhases: true }),
      overrideCount: ovCounts.get(r.id) || 0,
    }));
    res.json({ ok: true, shows });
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
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
    const showDate = b.showDate || extractIsoDateFromLabel(b.dateLabel) || getVietnamDateStr();
    const pVvip = Number(b.tierPrices?.VVIP ?? b.priceVvip ?? 650000);
    const pVip = Number(b.tierPrices?.VIP ?? b.priceVip ?? 520000);
    const pStd = Number(b.tierPrices?.Standard ?? b.priceStandard ?? 390000);
    const pEco = Number(b.tierPrices?.Economy ?? b.priceEconomy ?? 280000);
    if ([pVvip, pVip, pStd, pEco].some((n) => !Number.isFinite(n) || n < 0)) {
      return res.status(400).json({ ok: false, error: 'Giá vé các hạng phải là số >= 0.' });
    }
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO shows (
        id, slug, title, artist, subtitle, date_label, show_date, time_label, check_in_label, venue, hotline,
        poster_image, genre, description, accent_color, artist_initials, sold_seed_offset,
        price_vvip, price_vip, price_standard, price_economy, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      slug,
      String(b.title).trim(),
      String(b.artist).trim(),
      String(b.subtitle || ''),
      String(b.dateLabel).trim(),
      String(showDate),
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
      Math.round(pVvip),
      Math.round(pVip),
      Math.round(pStd),
      Math.round(pEco),
      b.status || 'open',
      now,
      now
    );

    const created = db.prepare('SELECT * FROM shows WHERE id = ?').get(id);
    logAdminAudit({
      actor: req.user,
      action: 'create',
      entityType: 'show',
      entityId: id,
      summary: `Tạo suất diễn mới "${created.title}" (${created.date_label})`,
      details: { tierPrices: b.tierPrices },
    });
    broadcastEvent({ type: 'shows_update' }, 'public');
    res.json({ ok: true, show: serializeShowRow(created, { includePhases: true }) });
  });

  router.put('/shows/:showId', requireAuth(['admin']), (req, res) => {
    const { showId } = req.params;
    const existing = db.prepare('SELECT * FROM shows WHERE id = ?').get(showId);
    if (!existing) return res.status(404).json({ ok: false, error: 'Không tìm thấy suất diễn.' });
    const b = req.body || {};
    const nextDateLabel = b.dateLabel ?? existing.date_label;
    const nextShowDate = b.showDate ?? existing.show_date ?? extractIsoDateFromLabel(nextDateLabel);
    const nextTimeLabel = b.timeLabel ?? existing.time_label;
    const nextStatus = b.status ?? existing.status;
    const candidateRow = { show_date: nextShowDate, date_label: nextDateLabel, time_label: nextTimeLabel };
    if (nextStatus === 'open' && isShowPastEndTime(candidateRow)) {
      const endMs = getShowEndTimestampMs(candidateRow);
      const endText = endMs ? new Date(endMs + 7 * 3600_000).toISOString().slice(0, 16).replace('T', ' ') : nextDateLabel;
      return res.status(400).json({
        ok: false,
        error: `Suất diễn đã qua giờ kết thúc (${endText} giờ VN) nên không thể mở bán lại — hãy đổi sang ngày diễn mới nếu muốn mở bán.`,
      });
    }
    const pVvip = Number(b.tierPrices?.VVIP ?? b.priceVvip ?? existing.price_vvip);
    const pVip = Number(b.tierPrices?.VIP ?? b.priceVip ?? existing.price_vip);
    const pStd = Number(b.tierPrices?.Standard ?? b.priceStandard ?? existing.price_standard);
    const pEco = Number(b.tierPrices?.Economy ?? b.priceEconomy ?? existing.price_economy);
    if ([pVvip, pVip, pStd, pEco].some((n) => !Number.isFinite(n) || n < 0)) {
      return res.status(400).json({ ok: false, error: 'Giá vé các hạng phải là số >= 0.' });
    }

    db.prepare(`
      UPDATE shows
      SET title = ?, artist = ?, subtitle = ?, date_label = ?, show_date = ?, time_label = ?,
          poster_image = ?, genre = ?, description = ?, accent_color = ?,
          price_vvip = ?, price_vip = ?, price_standard = ?, price_economy = ?,
          status = ?, updated_at = ?
      WHERE id = ?
    `).run(
      b.title ?? existing.title,
      b.artist ?? existing.artist,
      b.subtitle ?? existing.subtitle,
      nextDateLabel,
      nextShowDate,
      b.timeLabel ?? existing.time_label,
      b.posterImage ?? existing.poster_image,
      b.genre ?? existing.genre,
      b.description ?? existing.description,
      b.accentColor ?? existing.accent_color,
      Math.round(pVvip),
      Math.round(pVip),
      Math.round(pStd),
      Math.round(pEco),
      b.status ?? existing.status,
      new Date().toISOString(),
      showId
    );

    const updated = db.prepare('SELECT * FROM shows WHERE id = ?').get(showId);
    logAdminAudit({
      actor: req.user,
      action: 'update',
      entityType: 'show',
      entityId: showId,
      summary: `Cập nhật suất diễn & bảng giá "${updated.title}"`,
      details: {
        VVIP: updated.price_vvip,
        VIP: updated.price_vip,
        Standard: updated.price_standard,
        Economy: updated.price_economy,
        status: updated.status,
      },
    });
    broadcastEvent({ type: 'shows_update', showId }, 'public');
    res.json({ ok: true, show: serializeShowRow(updated, { includePhases: true }) });
  });

  router.post('/shows/:showId/duplicate', requireAuth(['admin']), (req, res) => {
    const src = db.prepare('SELECT * FROM shows WHERE id = ?').get(req.params.showId);
    if (!src) return res.status(404).json({ ok: false, error: 'Không tìm thấy suất diễn nguồn.' });
    const newId = `show_${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();
    const copyTitle = `${src.title} (Bản sao)`;
    db.prepare(`
      INSERT INTO shows (
        id, slug, title, artist, subtitle, date_label, show_date, time_label, check_in_label, venue, hotline,
        poster_image, genre, description, accent_color, artist_initials, sold_seed_offset,
        price_vvip, price_vip, price_standard, price_economy, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'paused', ?, ?)
    `).run(
      newId,
      `${src.slug}-copy-${Date.now().toString(36)}`,
      copyTitle,
      src.artist,
      src.subtitle,
      src.date_label,
      src.show_date || '',
      src.time_label,
      src.check_in_label,
      src.venue,
      src.hotline,
      src.poster_image,
      src.genre,
      src.description,
      src.accent_color,
      src.artist_initials,
      src.sold_seed_offset,
      src.price_vvip,
      src.price_vip,
      src.price_standard,
      src.price_economy,
      now,
      now
    );

    // Clone price phases & seat overrides cleanly
    const phases = db.prepare('SELECT * FROM show_price_phases WHERE show_id = ?').all(src.id);
    const insP = db.prepare(`
      INSERT INTO show_price_phases (show_id, name, valid_from, valid_to, price_vvip, price_vip, price_standard, price_economy, active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const p of phases) {
      insP.run(newId, p.name, p.valid_from, p.valid_to, p.price_vvip, p.price_vip, p.price_standard, p.price_economy, p.active, now);
    }

    const created = db.prepare('SELECT * FROM shows WHERE id = ?').get(newId);
    logAdminAudit({
      actor: req.user,
      action: 'duplicate',
      entityType: 'show',
      entityId: newId,
      summary: `Nhân bản suất diễn "${src.title}" → "${copyTitle}"`,
    });
    broadcastEvent({ type: 'shows_update' }, 'public');
    res.json({ ok: true, show: serializeShowRow(created, { includePhases: true }) });
  });

  router.delete('/shows/:showId', requireAuth(['admin']), (req, res) => {
    const { showId } = req.params;
    const show = db.prepare('SELECT * FROM shows WHERE id = ?').get(showId);
    if (!show) return res.status(404).json({ ok: false, error: 'Không tìm thấy suất diễn.' });
    if (req.user.role !== 'admin' && show.status !== 'open') {
      return res.status(400).json({ ok: false, error: 'Suất diễn này đang tạm dừng hoặc đã kết thúc — không thể đặt hộ.' });
    }

    const orderCnt = db.prepare('SELECT COUNT(*) as c FROM orders WHERE show_id = ?').get(showId).c;
    if (orderCnt > 0) {
      return res.status(409).json({
        ok: false,
        error: `Suất diễn đã có ${orderCnt} đơn hàng nên không thể xóa vĩnh viễn. Hãy chuyển trạng thái sang "Đã kết thúc" hoặc "Tạm dừng".`,
      });
    }

    db.prepare('DELETE FROM seat_locks WHERE show_id = ?').run(showId);
    db.prepare('DELETE FROM seat_overrides WHERE show_id = ?').run(showId);
    db.prepare('DELETE FROM show_price_phases WHERE show_id = ?').run(showId);
    db.prepare('DELETE FROM shows WHERE id = ?').run(showId);

    logAdminAudit({
      actor: req.user,
      action: 'delete',
      entityType: 'show',
      entityId: showId,
      summary: `Xóa suất diễn "${show.title}"`,
    });
    broadcastEvent({ type: 'shows_update' }, 'public');
    res.json({ ok: true });
  });

  // Upload custom poster image (base64 PNG/JPG/WebP up to 3MB)
  router.post('/shows/:showId/poster', requireAuth(['admin']), (req, res) => {
    const { showId } = req.params;
    const show = db.prepare('SELECT * FROM shows WHERE id = ?').get(showId);
    if (!show) return res.status(404).json({ ok: false, error: 'Không tìm thấy suất diễn.' });
    if (req.user.role !== 'admin' && show.status !== 'open') {
      return res.status(400).json({ ok: false, error: 'Suất diễn này đang tạm dừng hoặc đã kết thúc — không thể đặt hộ.' });
    }
    const { dataUrl } = req.body || {};
    const m = String(dataUrl || '').match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
    if (!m) {
      return res.status(400).json({ ok: false, error: 'Chỉ hỗ trợ ảnh định dạng PNG, JPG hoặc WebP.' });
    }
    const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > 3.2 * 1024 * 1024) {
      return res.status(400).json({ ok: false, error: 'Ảnh poster quá lớn (tối đa 3MB).' });
    }
    const fname = `poster-${showId.replace(/[^a-z0-9_-]/gi, '')}-${Date.now()}.${ext}`;
    fs.writeFileSync(path.join(UPLOADS_DIR, fname), buf);
    const relPath = `images/uploads/${fname}`;

    db.prepare('UPDATE shows SET poster_image = ?, updated_at = ? WHERE id = ?').run(
      relPath,
      new Date().toISOString(),
      showId
    );
    logAdminAudit({
      actor: req.user,
      action: 'upload_poster',
      entityType: 'show',
      entityId: showId,
      summary: `Tải ảnh poster mới cho "${show.title}"`,
    });
    broadcastEvent({ type: 'shows_update', showId }, 'public');
    res.json({ ok: true, posterImage: relPath });
  });

  // Scheduled Price Phases per Show (Early Bird / Standard / Last-Minute)
  router.post('/shows/:showId/price-phases', requireAuth(['admin']), (req, res) => {
    const { showId } = req.params;
    const show = db.prepare('SELECT * FROM shows WHERE id = ?').get(showId);
    if (!show) return res.status(404).json({ ok: false, error: 'Không tìm thấy suất diễn.' });
    if (req.user.role !== 'admin' && show.status !== 'open') {
      return res.status(400).json({ ok: false, error: 'Suất diễn này đang tạm dừng hoặc đã kết thúc — không thể đặt hộ.' });
    }
    const b = req.body || {};
    if (!b.name || !b.validFrom || !b.validTo) {
      return res.status(400).json({ ok: false, error: 'Vui lòng nhập tên đợt giá, ngày bắt đầu và ngày kết thúc.' });
    }
    const validFrom = String(b.validFrom).slice(0, 10);
    const validTo = String(b.validTo).slice(0, 10);
    if (validFrom > validTo) {
      return res.status(400).json({ ok: false, error: 'Ngày bắt đầu đợt giá không được lớn hơn ngày kết thúc.' });
    }
    const pVvip = Number(b.tierPrices?.VVIP ?? b.priceVvip ?? show.price_vvip);
    const pVip = Number(b.tierPrices?.VIP ?? b.priceVip ?? show.price_vip);
    const pStd = Number(b.tierPrices?.Standard ?? b.priceStandard ?? show.price_standard);
    const pEco = Number(b.tierPrices?.Economy ?? b.priceEconomy ?? show.price_economy);
    if ([pVvip, pVip, pStd, pEco].some((n) => !Number.isFinite(n) || n < 0)) {
      return res.status(400).json({ ok: false, error: 'Giá vé đợt giá phải là số >= 0.' });
    }
    const now = new Date().toISOString();
    const ins = db
      .prepare(`
        INSERT INTO show_price_phases (show_id, name, valid_from, valid_to, price_vvip, price_vip, price_standard, price_economy, active, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      `)
      .run(
        showId,
        String(b.name).trim(),
        validFrom,
        validTo,
        Math.round(pVvip),
        Math.round(pVip),
        Math.round(pStd),
        Math.round(pEco),
        now
      );
    logAdminAudit({
      actor: req.user,
      action: 'create',
      entityType: 'price_phase',
      entityId: String(ins.lastInsertRowid),
      summary: `Tạo đợt giá "${b.name}" (${b.validFrom} → ${b.validTo}) cho show ${show.artist}`,
    });
    broadcastEvent({ type: 'shows_update', showId }, 'public');
    res.json({ ok: true, id: Number(ins.lastInsertRowid) });
  });

  router.delete('/shows/:showId/price-phases/:phaseId', requireAuth(['admin']), (req, res) => {
    const phaseId = Number(req.params.phaseId);
    const p = db.prepare('SELECT * FROM show_price_phases WHERE id = ? AND show_id = ?').get(phaseId, req.params.showId);
    if (!p) return res.status(404).json({ ok: false, error: 'Không tìm thấy đợt giá.' });
    db.prepare('DELETE FROM show_price_phases WHERE id = ?').run(phaseId);
    logAdminAudit({
      actor: req.user,
      action: 'delete',
      entityType: 'price_phase',
      entityId: String(phaseId),
      summary: `Xóa đợt giá "${p.name}"`,
    });
    broadcastEvent({ type: 'shows_update', showId: req.params.showId }, 'public');
    res.json({ ok: true });
  });

  // Per-Show Seat Overrides (Lock/Unlock + Tier Override + Exact Custom Price Override!)
  router.post('/shows/:showId/seat-overrides', requireAuth(['admin']), (req, res) => {
    const { showId } = req.params;
    const {
      seatIds: rawSeatIds,
      status = 'available',
      tierOverride = null,
      priceOverride = null,
      clearOverrides = false,
      note = '',
    } = req.body || {};
    const seatCheck = normalizeAndValidateSeatIds(rawSeatIds, { maxSeats: 200 });
    if (!seatCheck.ok) return res.status(400).json({ ok: false, error: seatCheck.error });
    const seatIds = seatCheck.seatIds;
    const now = new Date().toISOString();

    const validTier = ['VVIP', 'VIP', 'Standard', 'Economy'].includes(tierOverride) ? tierOverride : null;
    const validPrice = priceOverride !== null && priceOverride !== '' && Number(priceOverride) > 0 ? Number(priceOverride) : null;

    const del = db.prepare('DELETE FROM seat_overrides WHERE show_id = ? AND seat_id = ?');
    const upsert = db.prepare(`
      INSERT INTO seat_overrides (show_id, seat_id, status, tier_override, price_override, note, updated_by, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(show_id, seat_id) DO UPDATE SET
        status = excluded.status,
        tier_override = excluded.tier_override,
        price_override = excluded.price_override,
        note = excluded.note,
        updated_by = excluded.updated_by,
        updated_at = excluded.updated_at
    `);

    for (const seatId of seatIds) {
      if (clearOverrides || (status === 'available' && !validTier && !validPrice)) {
        del.run(showId, seatId);
      } else {
        upsert.run(
          showId,
          seatId,
          status === 'unavailable' ? 'unavailable' : 'available',
          validTier,
          validPrice,
          note,
          req.user.id,
          now
        );
      }
    }

    logAdminAudit({
      actor: req.user,
      action: clearOverrides ? 'reset_seats' : 'seat_override',
      entityType: 'seat_override',
      entityId: showId,
      summary: clearOverrides
        ? `Khôi phục mặc định ${seatIds.length} ghế (${seatIds.slice(0, 6).join(', ')})`
        : `Cập nhật ${seatIds.length} ghế: status=${status}${validTier ? `, hạng=${validTier}` : ''}${validPrice ? `, giá=${validPrice.toLocaleString('vi-VN')}đ` : ''}`,
      details: { count: seatIds.length, status, tierOverride: validTier, priceOverride: validPrice },
    });
    broadcastShowSeats(showId);
    res.json({ ok: true, count: seatIds.length });
  });

  // =========================================================================
  // ADMIN V2: PER-SHOW / PER-TIER / DATE-BOUNDED VOUCHERS CRUD
  // =========================================================================
  router.get('/vouchers', requireAuth(MANAGEMENT_ROLES), (_req, res) => {
    const rows = db
      .prepare(`
        SELECT v.*, u.full_name as affiliate_name, u.ref_code as affiliate_ref_code
        FROM vouchers v
        LEFT JOIN users u ON u.id = v.affiliate_user_id
        ORDER BY v.active DESC, v.id DESC
      `)
      .all();

    const statsRows = db
      .prepare(`
        SELECT UPPER(voucher_code) as vcode,
               COUNT(*) as paid_orders,
               COALESCE(SUM(discount), 0) as total_discount,
               COALESCE(SUM(total), 0) as total_revenue
        FROM orders
        WHERE payment_status = 'paid' AND voucher_code IS NOT NULL AND voucher_code != ''
        GROUP BY UPPER(voucher_code)
      `)
      .all();
    const statsMap = new Map(statsRows.map((r) => [r.vcode, r]));

    const vouchers = rows.map((r) => {
      const dto = serializeVoucherRow(r);
      const st = statsMap.get(dto.code.toUpperCase());
      return {
        ...dto,
        paidOrdersCount: Number(st?.paid_orders || 0),
        totalDiscountGiven: Number(st?.total_discount || 0),
        totalRevenueDriven: Number(st?.total_revenue || 0),
      };
    });
    res.json({ ok: true, vouchers });
  });

  router.post('/vouchers', requireAuth(['admin']), (req, res) => {
    const b = req.body || {};
    const code = String(b.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (code.length < 3) {
      return res.status(400).json({ ok: false, error: 'Mã giảm giá tối thiểu 3 ký tự (chữ/số/gạch ngang).' });
    }
    const discountType = b.discountType === 'fixed' ? 'fixed' : 'percent';
    const discountValue = Number(b.discountValue || 0);
    if (!Number.isFinite(discountValue) || discountValue <= 0 || (discountType === 'percent' && discountValue > 100)) {
      return res.status(400).json({ ok: false, error: 'Giá trị giảm không hợp lệ (1–100% hoặc > 0đ).' });
    }
    const validFrom = b.validFrom ? String(b.validFrom).slice(0, 10) : null;
    const validTo = b.validTo ? String(b.validTo).slice(0, 10) : null;
    if (validFrom && validTo && validFrom > validTo) {
      return res.status(400).json({ ok: false, error: 'Ngày bắt đầu mã giảm giá không được sau ngày kết thúc.' });
    }
    const showIds = Array.isArray(b.showIds) ? b.showIds.filter(Boolean) : [];
    const applicableTiers = Array.isArray(b.applicableTiers)
      ? b.applicableTiers.filter((t) => ['VVIP', 'VIP', 'Standard', 'Economy'].includes(t))
      : [];
    const now = new Date().toISOString();

    try {
      const ins = db
        .prepare(`
          INSERT INTO vouchers (
            code, label, discount_type, discount_value, max_discount_amount, min_order_amount, min_seats,
            show_ids_json, applicable_tiers_json, valid_from, valid_to, max_uses, used_count, max_uses_per_phone,
            affiliate_user_id, active, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          code,
          String(b.label || `Mã ưu đãi ${code}`).trim(),
          discountType,
          discountValue,
          b.maxDiscountAmount != null && b.maxDiscountAmount !== '' && Number(b.maxDiscountAmount) > 0
            ? Number(b.maxDiscountAmount)
            : null,
          Math.max(0, Number(b.minOrderAmount || 0)),
          Math.max(1, Number(b.minSeats || 1)),
          JSON.stringify(showIds),
          JSON.stringify(applicableTiers),
          b.validFrom ? String(b.validFrom).slice(0, 10) : null,
          b.validTo ? String(b.validTo).slice(0, 10) : null,
          Math.max(0, Number(b.maxUses || 0)),
          Math.max(0, Number(b.maxUsesPerPhone || 0)),
          b.affiliateUserId ? Number(b.affiliateUserId) : null,
          b.active === false ? 0 : 1,
          req.user.id,
          now,
          now
        );
      const created = db.prepare('SELECT * FROM vouchers WHERE id = ?').get(Number(ins.lastInsertRowid));
      logAdminAudit({
        actor: req.user,
        action: 'create',
        entityType: 'voucher',
        entityId: code,
        summary: `Tạo mã giảm giá ${code} (${discountType === 'percent' ? `${discountValue}%` : `${discountValue.toLocaleString('vi-VN')}đ`}, ${showIds.length ? `${showIds.length} show` : 'Mọi show'})`,
      });
      broadcastEvent({ type: 'vouchers_update', code }, 'staff');
      res.json({ ok: true, voucher: serializeVoucherRow(created) });
    } catch (err) {
      res.status(409).json({ ok: false, error: `Mã giảm giá "${code}" đã tồn tại (${err.message}).` });
    }
  });

  router.put('/vouchers/:id', requireAuth(['admin']), (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM vouchers WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ ok: false, error: 'Không tìm thấy mã giảm giá.' });
    const b = req.body || {};
    const code = b.code ? String(b.code).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') : existing.code;
    const discountType = b.discountType ? (b.discountType === 'fixed' ? 'fixed' : 'percent') : existing.discount_type;
    const discountValue = b.discountValue !== undefined ? Number(b.discountValue) : existing.discount_value;
    if (!Number.isFinite(discountValue) || discountValue <= 0 || (discountType === 'percent' && discountValue > 100)) {
      return res.status(400).json({ ok: false, error: 'Giá trị giảm không hợp lệ (1–100% hoặc > 0đ).' });
    }
    const nextValidFrom = b.validFrom !== undefined ? (b.validFrom ? String(b.validFrom).slice(0, 10) : null) : existing.valid_from;
    const nextValidTo = b.validTo !== undefined ? (b.validTo ? String(b.validTo).slice(0, 10) : null) : existing.valid_to;
    if (nextValidFrom && nextValidTo && nextValidFrom > nextValidTo) {
      return res.status(400).json({ ok: false, error: 'Ngày bắt đầu mã giảm giá không được sau ngày kết thúc.' });
    }

    const showIdsJson = Array.isArray(b.showIds) ? JSON.stringify(b.showIds.filter(Boolean)) : existing.show_ids_json;
    const tiersJson = Array.isArray(b.applicableTiers)
      ? JSON.stringify(b.applicableTiers.filter((t) => ['VVIP', 'VIP', 'Standard', 'Economy'].includes(t)))
      : existing.applicable_tiers_json;

    try {
      db.prepare(`
        UPDATE vouchers
        SET code = ?, label = ?, discount_type = ?, discount_value = ?, max_discount_amount = ?,
            min_order_amount = ?, min_seats = ?, show_ids_json = ?, applicable_tiers_json = ?,
            valid_from = ?, valid_to = ?, max_uses = ?, max_uses_per_phone = ?,
            affiliate_user_id = ?, active = ?, updated_at = ?
        WHERE id = ?
      `).run(
        code,
        b.label !== undefined ? String(b.label).trim() : existing.label,
        discountType,
        discountValue,
        b.maxDiscountAmount !== undefined
          ? b.maxDiscountAmount !== null && b.maxDiscountAmount !== '' && Number(b.maxDiscountAmount) > 0
            ? Number(b.maxDiscountAmount)
            : null
          : existing.max_discount_amount,
        b.minOrderAmount !== undefined ? Math.max(0, Number(b.minOrderAmount || 0)) : existing.min_order_amount,
        b.minSeats !== undefined ? Math.max(1, Number(b.minSeats || 1)) : existing.min_seats,
        showIdsJson,
        tiersJson,
        b.validFrom !== undefined ? (b.validFrom ? String(b.validFrom).slice(0, 10) : null) : existing.valid_from,
        b.validTo !== undefined ? (b.validTo ? String(b.validTo).slice(0, 10) : null) : existing.valid_to,
        b.maxUses !== undefined ? Math.max(0, Number(b.maxUses || 0)) : existing.max_uses,
        b.maxUsesPerPhone !== undefined ? Math.max(0, Number(b.maxUsesPerPhone || 0)) : existing.max_uses_per_phone,
        b.affiliateUserId !== undefined ? (b.affiliateUserId ? Number(b.affiliateUserId) : null) : existing.affiliate_user_id,
        b.active !== undefined ? (b.active ? 1 : 0) : existing.active,
        new Date().toISOString(),
        id
      );
      const updated = db.prepare('SELECT * FROM vouchers WHERE id = ?').get(id);
      logAdminAudit({
        actor: req.user,
        action: 'update',
        entityType: 'voucher',
        entityId: code,
        summary: `Cập nhật mã giảm giá ${code} (active=${Boolean(updated.active)})`,
      });
      broadcastEvent({ type: 'vouchers_update', code }, 'staff');
      res.json({ ok: true, voucher: serializeVoucherRow(updated) });
    } catch (err) {
      res.status(409).json({ ok: false, error: `Không thể cập nhật mã giảm giá (${err.message}).` });
    }
  });

  router.delete('/vouchers/:id', requireAuth(['admin']), (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM vouchers WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ ok: false, error: 'Không tìm thấy mã giảm giá.' });
    db.prepare('DELETE FROM vouchers WHERE id = ?').run(id);
    logAdminAudit({
      actor: req.user,
      action: 'delete',
      entityType: 'voucher',
      entityId: existing.code,
      summary: `Xóa mã giảm giá ${existing.code}`,
    });
    broadcastEvent({ type: 'vouchers_update', code: existing.code }, 'staff');
    res.json({ ok: true });
  });

  // =========================================================================
  // ADMIN V2: DYNAMIC COMMISSION RULES (PER SHOW, PER DATE, PER TIER, PER ROLE/AGENT)
  // =========================================================================
  router.get('/commission-rules', requireAuth(MANAGEMENT_ROLES), (req, res) => {
    const rows = db
      .prepare(`
        SELECT r.*, u.full_name as target_user_name, u.ref_code as target_user_ref, u.role as target_user_role,
               sh.artist as show_artist, sh.date_label as show_date_label
        FROM commission_rules r
        LEFT JOIN users u ON u.id = r.target_user_id
        LEFT JOIN shows sh ON sh.id = r.show_id
        ORDER BY r.active DESC, r.priority DESC, r.id DESC
      `)
      .all();

    const visibleIds = getVisibleSellerIds(req.user);
    const filtered =
      visibleIds === null
        ? rows
        : rows.filter(
            (r) =>
              (r.target_user_id && visibleIds.includes(r.target_user_id)) ||
              (r.target_user_id == null && (r.target_role === 'all' || r.target_role === req.user.role || req.user.role === 'agency'))
          );

    res.json({
      ok: true,
      rules: filtered.map((r) => ({
        id: r.id,
        name: r.name,
        targetRole: r.target_role,
        targetUserId: r.target_user_id ?? null,
        targetUserName: r.target_user_name || null,
        targetUserRef: r.target_user_ref || null,
        targetUserRole: r.target_user_role || null,
        showId: r.show_id,
        showArtist: r.show_artist || null,
        showDateLabel: r.show_date_label || null,
        tier: r.tier,
        ratePercent: Number(r.rate_percent || 0),
        validFrom: r.valid_from || null,
        validTo: r.valid_to || null,
        priority: Number(r.priority || 0),
        active: Boolean(r.active),
        notes: r.notes || '',
        createdAt: r.created_at,
      })),
    });
  });

  router.post('/commission-rules', requireAuth(['admin']), (req, res) => {
    const b = req.body || {};
    const name = String(b.name || '').trim();
    const ratePercent = Number(b.ratePercent ?? -1);
    if (!name || !Number.isFinite(ratePercent) || ratePercent < 0 || ratePercent > 60) {
      return res.status(400).json({ ok: false, error: 'Vui lòng nhập tên chính sách và mức % chiết khấu hợp lệ (0–60%).' });
    }
    const validFrom = b.validFrom ? String(b.validFrom).slice(0, 10) : null;
    const validTo = b.validTo ? String(b.validTo).slice(0, 10) : null;
    if (validFrom && validTo && validFrom > validTo) {
      return res.status(400).json({ ok: false, error: 'Ngày bắt đầu chính sách không được sau ngày kết thúc.' });
    }
    const targetUserId = b.targetUserId ? Number(b.targetUserId) : null;
    const targetRole = targetUserId
      ? 'all'
      : ['all', 'agency', 'sales', 'ctv'].includes(b.targetRole)
        ? b.targetRole
        : 'all';
    const showId = b.showId && b.showId !== 'ALL' ? String(b.showId) : 'ALL';
    const tier = ['ALL', 'VVIP', 'VIP', 'Standard', 'Economy'].includes(b.tier) ? b.tier : 'ALL';
    const now = new Date().toISOString();

    const ins = db
      .prepare(`
        INSERT INTO commission_rules (
          name, target_role, target_user_id, show_id, tier, rate_percent,
          valid_from, valid_to, priority, active, notes, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        name,
        targetRole,
        targetUserId,
        showId,
        tier,
        ratePercent,
        b.validFrom ? String(b.validFrom).slice(0, 10) : null,
        b.validTo ? String(b.validTo).slice(0, 10) : null,
        Number(b.priority || 0),
        b.active === false ? 0 : 1,
        String(b.notes || ''),
        req.user.id,
        now,
        now
      );

    logAdminAudit({
      actor: req.user,
      action: 'create',
      entityType: 'commission_rule',
      entityId: String(ins.lastInsertRowid),
      summary: `Tạo chính sách chiết khấu "${name}" (${ratePercent}% • show=${showId} • tier=${tier})`,
    });
    broadcastEvent({ type: 'commission_rules_update' }, 'staff');
    res.json({ ok: true, id: Number(ins.lastInsertRowid) });
  });

  router.put('/commission-rules/:id', requireAuth(['admin']), (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM commission_rules WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ ok: false, error: 'Không tìm thấy chính sách chiết khấu.' });
    const b = req.body || {};

    const targetUserId = b.targetUserId !== undefined ? (b.targetUserId ? Number(b.targetUserId) : null) : existing.target_user_id;
    const targetRole = targetUserId
      ? 'all'
      : b.targetRole !== undefined && ['all', 'agency', 'sales', 'ctv'].includes(b.targetRole)
        ? b.targetRole
        : existing.target_role;

    const nextRatePercent = b.ratePercent !== undefined ? Number(b.ratePercent) : existing.rate_percent;
    if (!Number.isFinite(nextRatePercent) || nextRatePercent < 0 || nextRatePercent > 60) {
      return res.status(400).json({ ok: false, error: 'Mức % chiết khấu không hợp lệ (0–60%).' });
    }
    const nextRuleFrom = b.validFrom !== undefined ? (b.validFrom ? String(b.validFrom).slice(0, 10) : null) : existing.valid_from;
    const nextRuleTo = b.validTo !== undefined ? (b.validTo ? String(b.validTo).slice(0, 10) : null) : existing.valid_to;
    if (nextRuleFrom && nextRuleTo && nextRuleFrom > nextRuleTo) {
      return res.status(400).json({ ok: false, error: 'Ngày bắt đầu chính sách không được sau ngày kết thúc.' });
    }

    db.prepare(`
      UPDATE commission_rules
      SET name = ?, target_role = ?, target_user_id = ?, show_id = ?, tier = ?,
          rate_percent = ?, valid_from = ?, valid_to = ?, priority = ?, active = ?, notes = ?, updated_at = ?
      WHERE id = ?
    `).run(
      b.name !== undefined ? String(b.name).trim() : existing.name,
      targetRole,
      targetUserId,
      b.showId !== undefined ? String(b.showId || 'ALL') : existing.show_id,
      b.tier !== undefined && ['ALL', 'VVIP', 'VIP', 'Standard', 'Economy'].includes(b.tier) ? b.tier : existing.tier,
      nextRatePercent,
      nextRuleFrom,
      nextRuleTo,
      b.priority !== undefined ? Number(b.priority) : existing.priority,
      b.active !== undefined ? (b.active ? 1 : 0) : existing.active,
      b.notes !== undefined ? String(b.notes) : existing.notes,
      new Date().toISOString(),
      id
    );

    logAdminAudit({
      actor: req.user,
      action: 'update',
      entityType: 'commission_rule',
      entityId: String(id),
      summary: `Cập nhật chính sách chiết khấu #${id}`,
    });
    broadcastEvent({ type: 'commission_rules_update' }, 'staff');
    res.json({ ok: true });
  });

  router.delete('/commission-rules/:id', requireAuth(['admin']), (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM commission_rules WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ ok: false, error: 'Không tìm thấy chính sách.' });
    db.prepare('DELETE FROM commission_rules WHERE id = ?').run(id);
    logAdminAudit({
      actor: req.user,
      action: 'delete',
      entityType: 'commission_rule',
      entityId: String(id),
      summary: `Xóa chính sách chiết khấu "${existing.name}"`,
    });
    broadcastEvent({ type: 'commission_rules_update' }, 'staff');
    res.json({ ok: true });
  });

  // Live Commission Simulator (Admin & Agents can preview exact % for any User × Show × Tier × Date!)
  router.post('/commission-rules/simulate', requireAuth(MANAGEMENT_ROLES), (req, res) => {
    const { userId, showId = 'ALL', tier = 'VIP', date = getVietnamDateStr(), ticketPrice = 500000 } = req.body || {};
    const targetUser = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(userId || req.user.id));
    if (!targetUser) return res.status(404).json({ ok: false, error: 'Không tìm thấy tài khoản.' });
    const visible = getVisibleSellerIds(req.user);
    if (visible !== null && !visible.includes(targetUser.id)) {
      return res.status(403).json({ ok: false, error: 'Không có quyền mô phỏng tài khoản thuộc nhánh khác.' });
    }

    const sellerResolved = resolveCommissionRateForUser(targetUser, { showId, tier, ymd: String(date).slice(0, 10) });
    const agencyUser =
      targetUser.role !== 'agency' && targetUser.agency_id
        ? db.prepare('SELECT * FROM users WHERE id = ?').get(targetUser.agency_id)
        : null;
    const agencyResolved = agencyUser
      ? resolveCommissionRateForUser(agencyUser, { showId, tier, ymd: String(date).slice(0, 10) })
      : null;

    const priceNum = Math.max(0, Number(ticketPrice || 0));
    const overrideRate = agencyResolved ? Math.max(0, Number((agencyResolved.rate - sellerResolved.rate).toFixed(2))) : 0;
    const sellerAmount = Math.round((priceNum * sellerResolved.rate) / 100);
    const agencyOverrideAmount = Math.round((priceNum * overrideRate) / 100);

    res.json({
      ok: true,
      simulation: {
        userName: targetUser.full_name,
        userRole: targetUser.role,
        sellerRate: sellerResolved.rate,
        sellerRuleName: sellerResolved.ruleName,
        sellerAmount,
        agencyName: agencyUser?.full_name || null,
        agencyTotalRate: agencyResolved?.rate ?? null,
        agencyRuleName: agencyResolved?.ruleName ?? null,
        agencyOverrideRate: overrideRate,
        agencyOverrideAmount,
        totalCommissionAmount: sellerAmount + agencyOverrideAmount,
      },
    });
  });

  // =========================================================================
  // ADMIN V2: COMMISSION PAYOUT RECONCILIATION LEDGER
  // =========================================================================
  router.get('/payouts', requireAuth(MANAGEMENT_ROLES), (req, res) => {
    const showId = String(req.query.showId || 'ALL');
    const fromDate = String(req.query.fromDate || '').trim();
    const toDate = String(req.query.toDate || '').trim();
    const visibleIds = getVisibleSellerIds(req.user);
    const allUsers = db.prepare('SELECT * FROM users').all();
    const targetUsers = (
      visibleIds === null ? allUsers : allUsers.filter((u) => visibleIds.includes(u.id))
    ).filter((u) => ['agency', 'sales', 'ctv'].includes(u.role));

    const where = ["o.payment_status = 'paid'"];
    const params = [];
    if (showId !== 'ALL') {
      where.push('o.show_id = ?');
      params.push(showId);
    }
    appendDateRange(where, params, 'o.created_at', fromDate, toDate);
    const paidOrders = db
      .prepare(`
        SELECT o.seller_user_id, o.agency_user_id, o.seat_count, o.total,
               o.commission_amount, o.seller_commission_amount, o.agency_override_amount
        FROM orders o WHERE ${where.join(' AND ')}
      `)
      .all(...params);

    const ledger = computeAgentMetrics(targetUsers, allUsers, paidOrders, { showId });

    const pWhere = ['1=1'];
    const pParams = [];
    if (visibleIds !== null) {
      pWhere.push(`p.user_id IN (${visibleIds.map(() => '?').join(',')})`);
      pParams.push(...visibleIds);
    }
    if (showId !== 'ALL') {
      pWhere.push("(p.show_id = ? OR p.show_id = 'ALL')");
      pParams.push(showId);
    }
    const history = db
      .prepare(`
        SELECT p.*, u.full_name as user_name, u.role as user_role, u.ref_code as user_ref, sh.artist as show_artist
        FROM commission_payouts p
        INNER JOIN users u ON u.id = p.user_id
        LEFT JOIN shows sh ON sh.id = p.show_id
        WHERE ${pWhere.join(' AND ')}
        ORDER BY p.id DESC LIMIT 120
      `)
      .all(...pParams)
      .map((r) => ({
        id: r.id,
        userId: r.user_id,
        userName: r.user_name,
        userRole: r.user_role,
        userRef: r.user_ref,
        showId: r.show_id,
        showArtist: r.show_artist || null,
        periodLabel: r.period_label,
        amount: Number(r.amount || 0),
        method: r.method,
        referenceCode: r.reference_code || '',
        notes: r.notes || '',
        status: r.status,
        paidByName: r.paid_by_name || '',
        paidAt: r.paid_at,
      }));

    res.json({ ok: true, ledger, history });
  });

  router.post('/payouts', requireAuth(['admin']), (req, res) => {
    const b = req.body || {};
    const userId = Number(b.userId);
    const amount = Math.round(Number(b.amount || 0));
    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    if (!userRow) return res.status(404).json({ ok: false, error: 'Không tìm thấy tài khoản đại lý/CTV.' });
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ ok: false, error: 'Số tiền quyết toán phải lớn hơn 0đ.' });
    }

    // Overpayment guard: compute live remaining commission balance unless Admin explicitly marks advance payment
    if (!b.allowAdvance) {
      const targetShowId = String(b.showId || 'ALL');
      const allUsers = db.prepare('SELECT * FROM users').all();
      const paidOrdersAll = db
        .prepare(`
          SELECT o.seller_user_id, o.agency_user_id, o.seat_count, o.total,
                 o.commission_amount, o.seller_commission_amount, o.agency_override_amount
          FROM orders o
          WHERE o.payment_status = 'paid' ${targetShowId !== 'ALL' ? 'AND o.show_id = ?' : ''}
        `)
        .all(...(targetShowId !== 'ALL' ? [targetShowId] : []));
      const metrics = computeAgentMetrics([userRow], allUsers, paidOrdersAll, { showId: targetShowId })[0];
      if (metrics && amount > metrics.balanceDue) {
        return res.status(400).json({
          ok: false,
          error: `Số tiền quyết toán (${amount.toLocaleString('vi-VN')}đ) vượt quá công nợ hoa hồng còn lại (${metrics.balanceDue.toLocaleString('vi-VN')}đ).`,
        });
      }
    }

    const now = new Date().toISOString();
    const ins = db
      .prepare(`
        INSERT INTO commission_payouts (
          user_id, show_id, period_label, amount, method, reference_code, notes, status, paid_by, paid_by_name, paid_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'paid', ?, ?, ?, ?)
      `)
      .run(
        userId,
        String(b.showId || 'ALL'),
        String(b.periodLabel || `Kỳ ${getVietnamDateStr()}`).trim(),
        amount,
        String(b.method || 'bank_transfer'),
        String(b.referenceCode || '').trim(),
        String(b.notes || '').trim(),
        req.user.id,
        req.user.full_name,
        now,
        now
      );

    logAdminAudit({
      actor: req.user,
      action: 'payout',
      entityType: 'payout',
      entityId: String(ins.lastInsertRowid),
      summary: `Quyết toán ${amount.toLocaleString('vi-VN')}đ hoa hồng cho ${userRow.full_name} (${userRow.ref_code})`,
      details: { userId, amount, method: b.method, referenceCode: b.referenceCode },
    });
    broadcastEvent({ type: 'payouts_update', userId }, 'staff');
    res.json({ ok: true, id: Number(ins.lastInsertRowid) });
  });

  // =========================================================================
  // 03 & 04. PAGINATED ORDERS + POST-SALE OPS (EDIT CUSTOMER / SWAP SEATS)
  // =========================================================================
  router.get('/orders', requireAuth(MANAGEMENT_ROLES), (req, res) => {
    purgeExpiredLocksAndOrders();
    const scope = buildSellerScopeClause(req.user, 'o');
    const showId = String(req.query.showId || 'ALL');
    const paymentStatus = String(req.query.status || 'ALL');
    const fromDate = String(req.query.fromDate || '').trim();
    const toDate = String(req.query.toDate || '').trim();
    const sellerId = String(req.query.sellerId || 'ALL');
    const q = String(req.query.q || '').trim();
    const exportAll = String(req.query.exportAll || '') === 'true';
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = exportAll ? 5000 : Math.min(100, Math.max(10, Number(req.query.pageSize || 25)));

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
    if (sellerId !== 'ALL' && Number(sellerId) > 0) {
      where.push('(o.seller_user_id = ? OR o.agency_user_id = ?)');
      params.push(Number(sellerId), Number(sellerId));
    }
    appendDateRange(where, params, 'o.created_at', fromDate, toDate);
    if (q) {
      const like = `%${q}%`;
      where.push(
        '(o.order_code LIKE ? OR o.customer_name LIKE ? OR o.customer_phone LIKE ? OR o.seat_ids_json LIKE ? OR o.ref_code LIKE ? OR o.voucher_code LIKE ?)'
      );
      params.push(like, like, like, like, like, like);
    }

    const totalCount = Number(
      db.prepare(`SELECT COUNT(*) as c FROM orders o WHERE ${where.join(' AND ')}`).get(...params)?.c || 0
    );
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const offset = exportAll ? 0 : (page - 1) * pageSize;

    const rows = db
      .prepare(`SELECT o.* FROM orders o WHERE ${where.join(' AND ')} ORDER BY o.created_at DESC LIMIT ? OFFSET ?`)
      .all(...params, pageSize, offset);

    res.json({
      ok: true,
      orders: serializeOrdersBatch(rows, { includeViewToken: true }),
      totalCount,
      page: exportAll ? 1 : page,
      pageSize,
      totalPages,
    });
  });

  /** Manual / Counter / Complimentary / Agent Order with live Voucher + Dynamic Commission Rules */
  router.post('/orders/manual', requireAuth(MANAGEMENT_ROLES), async (req, res) => {
    const {
      showId,
      seatIds: rawSeatIds,
      customerName,
      customerPhone,
      customerEmail,
      voucherCode,
      markAsPaid = true,
      paymentMethod = 'cash_counter',
      sellerUserId = null,
      notes = '',
    } = req.body || {};

    const show = db.prepare('SELECT * FROM shows WHERE id = ?').get(showId);
    if (!show) return res.status(404).json({ ok: false, error: 'Không tìm thấy suất diễn.' });
    if (req.user.role !== 'admin' && show.status !== 'open') {
      return res.status(400).json({ ok: false, error: 'Suất diễn này đang tạm dừng hoặc đã kết thúc — không thể đặt hộ.' });
    }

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
    const isComplimentary = req.user.role === 'admin' && paymentMethod === 'complimentary_vip';
    const shouldMarkPaidNow = req.user.role === 'admin' && (Boolean(markAsPaid) || isComplimentary);
    const resolvedMethod = shouldMarkPaidNow
      ? ['cash_counter', 'bank_transfer', 'complimentary_vip'].includes(paymentMethod)
        ? paymentMethod
        : 'cash_counter'
      : 'payos';

    // Validate pricing & voucher BEFORE locking seats
    const pricing = calculateOrderPricing(show, seatIds, voucherCode, { customerPhone: cleanPhone });
    if (voucherCode && String(voucherCode).trim() && !pricing.voucherValid) {
      return res.status(400).json({ ok: false, error: pricing.voucherError || 'Mã giảm giá không hợp lệ.' });
    }

    const finalTotal = isComplimentary ? 0 : pricing.total;
    const finalDiscount = isComplimentary ? pricing.subtotal : pricing.discount;
    const effectivePaidNow = shouldMarkPaidNow || finalTotal === 0;
    const effectiveMethod = isComplimentary
      ? 'complimentary_vip'
      : finalTotal === 0 && !shouldMarkPaidNow
        ? 'voucher_100'
        : resolvedMethod;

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
      const clearLockedOv = db.prepare(
        "UPDATE seat_overrides SET status = 'available' WHERE show_id = ? AND seat_id = ? AND status = 'unavailable'"
      );
      for (const seatId of seatIds) {
        lockStmt.run(showId, seatId, `staff_${req.user.id}`, orderCode, expiresAt);
        // When Admin issues tickets on previously internal-locked seats, clear 'unavailable' flag to avoid double-counting!
        if (req.user.role === 'admin') {
          clearLockedOv.run(showId, seatId);
        }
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

    // Admin may attribute a counter order to a specific Agency/Sales/CTV
    let actorForAttribution = req.user;
    if (req.user.role === 'admin' && sellerUserId) {
      const explicitSeller = db.prepare('SELECT * FROM users WHERE id = ? AND active = 1').get(Number(sellerUserId));
      if (explicitSeller) actorForAttribution = explicitSeller;
    }

    const attribution = resolveSellerAttribution({
      actorUser: actorForAttribution,
      affiliateUserId: pricing.affiliateUserId,
    });
    const comm = calculateCommissionBreakdown({
      showId,
      lineItems: pricing.lineItems,
      subtotal: pricing.subtotal,
      total: finalTotal,
      attribution,
    });
    const customerId = upsertCustomer({ fullName: cleanName, phone: cleanPhone, email: cleanEmail });

    let payosPayment = null;
    if (!effectivePaidNow) {
      payosPayment = await createPayOSPayment({
        payosOrderCode,
        orderCode,
        viewToken,
        amount: finalTotal,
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
        seat_ids_json, seat_count, voucher_code, voucher_id, subtotal, discount, total,
        payment_status, payment_method, payos_checkout_url, payos_qr_code, payos_payment_link_id, expires_at,
        seller_user_id, agency_user_id, ref_code,
        commission_amount, seller_commission_amount, agency_override_amount,
        commission_rate_applied, agency_rate_applied, commission_rule_summary,
        source, notes, view_token, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
      finalDiscount,
      finalTotal,
      effectiveMethod,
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
      req.user.role === 'admin' ? 'admin_manual' : 'agent_portal',
      String(notes || (isComplimentary ? 'Vé mời VIP 0đ' : '')),
      viewToken,
      new Date().toISOString()
    );

    if (effectivePaidNow) {
      const finalized = await finalizePaidOrder(orderCode, {
        reference: `${effectiveMethod.toUpperCase()}-${req.user.username.toUpperCase()}`,
        paymentMethod: effectiveMethod,
        triggerNotifications: true,
        backgroundNotify: true,
      });
      logAdminAudit({
        actor: req.user,
        action: 'create_manual_order',
        entityType: 'order',
        entityId: orderCode,
        summary: `Xuất vé tại quầy ${orderCode} (${seatIds.join(', ')}) — ${finalTotal.toLocaleString('vi-VN')}đ (${effectiveMethod})`,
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

  // Post-Sale Op 1: Edit customer name/phone/email/notes on an existing order (syncs tickets!)
  router.put('/orders/:orderCode/customer', requireAuth(['admin']), (req, res) => {
    const orderCode = String(req.params.orderCode || '').trim().toUpperCase();
    const order = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
    if (!order) return res.status(404).json({ ok: false, error: 'Không tìm thấy đơn hàng.' });

    const cleanName = String(req.body?.customerName ?? order.customer_name).trim();
    const cleanPhone = String(req.body?.customerPhone ?? order.customer_phone).trim();
    const cleanEmail = String(req.body?.customerEmail ?? order.customer_email).trim();
    const cleanNotes = req.body?.notes !== undefined ? String(req.body.notes).trim() : order.notes;
    if (!cleanName || !cleanPhone) {
      return res.status(400).json({ ok: false, error: 'Họ tên và số điện thoại không được để trống.' });
    }

    const newCustomerId = upsertCustomer({ fullName: cleanName, phone: cleanPhone, email: cleanEmail });
    db.prepare(`
      UPDATE orders
      SET customer_id = COALESCE(?, customer_id),
          customer_name = ?, customer_phone = ?, customer_email = ?, notes = ?
      WHERE order_code = ?
    `).run(newCustomerId, cleanName, cleanPhone, cleanEmail, cleanNotes, orderCode);
    db.prepare(`
      UPDATE tickets SET customer_name = ?, customer_phone = ?, customer_email = ? WHERE order_code = ?
    `).run(cleanName, cleanPhone, cleanEmail, orderCode);

    logAdminAudit({
      actor: req.user,
      action: 'edit_customer',
      entityType: 'order',
      entityId: orderCode,
      summary: `Cập nhật thông tin khách đơn ${orderCode}: ${cleanName} / ${cleanPhone}`,
    });
    broadcastEvent({ type: 'customers_update', customerId: newCustomerId }, 'staff');
    const fresh = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
    res.json({ ok: true, order: serializeOrderWithDetails(fresh, { includeViewToken: true }) });
  });

  // Post-Sale Op 2: Atomic Seat Swap on an existing order (same show -> cancels old QR & issues fresh signed QRs!)
  router.post('/orders/:orderCode/change-seats', requireAuth(['admin']), (req, res) => {
    const orderCode = String(req.params.orderCode || '').trim().toUpperCase();
    const order = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
    if (!order) return res.status(404).json({ ok: false, error: 'Không tìm thấy đơn hàng.' });
    if (order.payment_status === 'cancelled') {
      return res.status(400).json({ ok: false, error: 'Không thể đổi ghế cho đơn đã hủy.' });
    }

    const oldSeats = JSON.parse(order.seat_ids_json || '[]');
    const seatCheck = normalizeAndValidateSeatIds(req.body?.newSeatIds, { maxSeats: 20 });
    if (!seatCheck.ok) return res.status(400).json({ ok: false, error: seatCheck.error });
    const newSeats = seatCheck.seatIds;
    if (newSeats.length !== oldSeats.length) {
      return res.status(400).json({
        ok: false,
        error: `Phải chọn đúng ${oldSeats.length} ghế mới để đổi ngang số lượng vé của đơn ${orderCode} (bạn đang chọn ${newSeats.length}).`,
      });
    }
    const oldSet = new Set(oldSeats);

    // Ensure none of the old tickets have already checked in!
    const alreadyChecked = db
      .prepare("SELECT seat_id FROM tickets WHERE order_code = ? AND status = 'checked_in'")
      .all(orderCode);
    if (alreadyChecked.length > 0) {
      return res.status(409).json({
        ok: false,
        error: `Ghế ${alreadyChecked.map((x) => x.seat_id).join(', ')} đã check-in vào cửa — hãy Hoàn tác check-in trước khi đổi ghế.`,
      });
    }

    const nowMs = Date.now();
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const sId of newSeats) {
        if (oldSet.has(sId)) continue;
        const ov = db
          .prepare('SELECT status FROM seat_overrides WHERE show_id = ? AND seat_id = ?')
          .get(order.show_id, sId);
        if (ov && ov.status === 'unavailable') {
          db.exec('ROLLBACK');
          return res.status(409).json({
            ok: false,
            error: `Ghế mới ${sId} đang bị khóa nội bộ (unavailable) — vui lòng mở khóa trước khi đổi.`,
          });
        }
        const sold = db
          .prepare("SELECT order_code FROM tickets WHERE show_id = ? AND seat_id = ? AND status != 'cancelled'")
          .get(order.show_id, sId);
        if (sold && sold.order_code !== orderCode) {
          db.exec('ROLLBACK');
          return res.status(409).json({ ok: false, error: `Ghế mới ${sId} đã thuộc đơn ${sold.order_code}.` });
        }
        const lock = db
          .prepare('SELECT order_code FROM seat_locks WHERE show_id = ? AND seat_id = ? AND expires_at > ?')
          .get(order.show_id, sId, nowMs);
        if (lock && lock.order_code !== orderCode) {
          db.exec('ROLLBACK');
          return res.status(409).json({ ok: false, error: `Ghế mới ${sId} đang được khách khác giữ chỗ.` });
        }
      }

      // Cancel old tickets & update order seat_ids_json
      db.prepare("UPDATE tickets SET status = 'cancelled' WHERE order_code = ?").run(orderCode);
      db.prepare('DELETE FROM seat_locks WHERE show_id = ? AND order_code = ?').run(order.show_id, orderCode);
      const swapNote = `Đổi ghế [${oldSeats.join(', ')}] → [${newSeats.join(', ')}] bởi ${req.user.username}`;
      db.prepare(`
        UPDATE orders
        SET seat_ids_json = ?, seat_count = ?, notes = trim(notes || ' | ' || ?)
        WHERE order_code = ?
      `).run(JSON.stringify(newSeats), newSeats.length, swapNote, orderCode);

      if (order.payment_status === 'paid') {
        issueTicketsForOrder(orderCode);
      } else if (order.payment_status === 'pending') {
        const lockStmt = db.prepare(
          'INSERT INTO seat_locks (show_id, seat_id, holder_id, order_code, expires_at) VALUES (?, ?, ?, ?, ?)'
        );
        for (const sId of newSeats) {
          lockStmt.run(order.show_id, sId, `swap_${req.user.id}`, orderCode, Math.max(order.expires_at, nowMs + 10 * 60_000));
        }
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

    logAdminAudit({
      actor: req.user,
      action: 'change_seats',
      entityType: 'order',
      entityId: orderCode,
      summary: `Đổi ghế đơn ${orderCode}: [${oldSeats.join(', ')}] → [${newSeats.join(', ')}]`,
    });
    broadcastShowSeats(order.show_id);
    broadcastEvent({ type: 'order_update', action: 'seat_swap', orderCode, showId: order.show_id }, 'staff');
    const fresh = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
    res.json({ ok: true, order: serializeOrderWithDetails(fresh, { includeViewToken: true }) });
  });

  router.post('/orders/:orderCode/mark-paid', requireAuth(['admin']), async (req, res) => {
    const out = await finalizePaidOrder(req.params.orderCode, {
      reference: `ADMIN-${req.user.username.toUpperCase()}-${Date.now().toString(36).toUpperCase()}`,
      paymentMethod: req.body?.paymentMethod || 'cash_counter',
      triggerNotifications: true,
      backgroundNotify: true,
    });
    if (out.ok) {
      logAdminAudit({
        actor: req.user,
        action: 'mark_paid',
        entityType: 'order',
        entityId: req.params.orderCode,
        summary: `Xác nhận thu tiền & phát hành QR đơn ${req.params.orderCode}`,
      });
    }
    res.status(out.ok ? 200 : out.httpStatus || 400).json(out);
  });

  router.post('/orders/:orderCode/cancel', requireAuth(['admin']), (req, res) => {
    const out = cancelOrderAndReleaseSeats(req.params.orderCode, req.body?.reason || 'Admin hủy đơn');
    if (out.ok) {
      logAdminAudit({
        actor: req.user,
        action: 'cancel',
        entityType: 'order',
        entityId: req.params.orderCode,
        summary: `Hủy đơn ${req.params.orderCode} & mở lại ghế`,
        details: { reason: req.body?.reason || 'Admin hủy đơn' },
      });
    }
    res.status(out.ok ? 200 : out.httpStatus || 400).json(out);
  });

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

  // =========================================================================
  // CRM V2: FULL CUSTOMER DATABASE, PURCHASE HISTORY BY SHOW & CSKH CARE LOGS
  // =========================================================================
  const VALID_CARE_STATUSES = ['new', 'contacted', 'follow_up', 'vip', 'do_not_disturb'];
  const VALID_CARE_CHANNELS = ['call', 'zalo', 'email', 'invite_show', 'note'];

  function enrichCustomersList(customerRows, reqUser) {
    if (!customerRows || customerRows.length === 0) return [];
    const custIds = customerRows.map((c) => c.id);
    const idPlaceholders = custIds.map(() => '?').join(',');
    const scope = buildSellerScopeClause(reqUser, 'o');

    const orderRows = db
      .prepare(`
        SELECT o.order_code, o.customer_id, o.show_id, o.seat_count, o.total, o.payment_status, o.created_at, o.paid_at,
               s.artist as show_artist, s.title as show_title, s.date_label as show_date_label
        FROM orders o
        LEFT JOIN shows s ON s.id = o.show_id
        WHERE o.customer_id IN (${idPlaceholders}) AND ${scope.clause}
        ORDER BY o.created_at DESC
      `)
      .all(...custIds, ...scope.params);

    const ticketRows = db
      .prepare(`
        SELECT o.customer_id, t.tier, t.status, t.show_id
        FROM tickets t
        INNER JOIN orders o ON o.order_code = t.order_code
        WHERE o.customer_id IN (${idPlaceholders}) AND ${scope.clause} AND t.status != 'cancelled'
      `)
      .all(...custIds, ...scope.params);

    const careCountRows = db
      .prepare(`
        SELECT customer_id, COUNT(*) as cnt, MAX(created_at) as last_log_at
        FROM customer_care_logs
        WHERE customer_id IN (${idPlaceholders})
        GROUP BY customer_id
      `)
      .all(...custIds);

    const staffMap = new Map(
      db.prepare('SELECT id, full_name, role FROM users').all().map((u) => [u.id, u])
    );

    const ordersByCust = new Map();
    for (const o of orderRows) {
      const list = ordersByCust.get(o.customer_id) || [];
      list.push(o);
      ordersByCust.set(o.customer_id, list);
    }

    const ticketsByCust = new Map();
    for (const t of ticketRows) {
      const list = ticketsByCust.get(t.customer_id) || [];
      list.push(t);
      ticketsByCust.set(t.customer_id, list);
    }

    const careMap = new Map(careCountRows.map((r) => [r.customer_id, r]));

    return customerRows.map((c) => {
      const cOrders = ordersByCust.get(c.id) || [];
      const cTickets = ticketsByCust.get(c.id) || [];
      const careInfo = careMap.get(c.id);

      let paidOrdersCount = 0;
      let pendingOrdersCount = 0;
      let cancelledOrdersCount = 0;
      let totalPaidTickets = 0;
      let totalSpent = 0;
      let firstOrderAt = null;
      let lastOrderAt = c.last_order_at || c.created_at;

      const showsMap = new Map();

      for (const o of cOrders) {
        if (!firstOrderAt || o.created_at < firstOrderAt) firstOrderAt = o.created_at;
        if (!lastOrderAt || o.created_at > lastOrderAt) lastOrderAt = o.created_at;

        const isPaid = o.payment_status === 'paid';
        if (isPaid) {
          paidOrdersCount++;
          totalPaidTickets += Number(o.seat_count || 0);
          totalSpent += Number(o.total || 0);
        } else if (o.payment_status === 'pending') {
          pendingOrdersCount++;
        } else {
          cancelledOrdersCount++;
        }

        const existingShow = showsMap.get(o.show_id);
        if (existingShow) {
          existingShow.totalOrders += 1;
          if (isPaid) {
            existingShow.paidOrders += 1;
            existingShow.tickets += Number(o.seat_count || 0);
            existingShow.spent += Number(o.total || 0);
          }
          if (o.created_at > existingShow.lastOrderAt) {
            existingShow.lastOrderAt = o.created_at;
          }
        } else {
          showsMap.set(o.show_id, {
            showId: o.show_id,
            artist: o.show_artist || 'Suất diễn',
            title: o.show_title || o.show_artist || o.show_id,
            dateLabel: o.show_date_label || '',
            paidOrders: isPaid ? 1 : 0,
            totalOrders: 1,
            tickets: isPaid ? Number(o.seat_count || 0) : 0,
            spent: isPaid ? Number(o.total || 0) : 0,
            lastOrderAt: o.created_at,
          });
        }
      }

      const tierCounts = {};
      let checkedInTickets = 0;
      for (const t of cTickets) {
        if (t.status === 'checked_in') checkedInTickets++;
        if (t.tier) tierCounts[t.tier] = (tierCounts[t.tier] || 0) + 1;
      }
      const favoriteTier =
        Object.entries(tierCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || null;

      const showsBought = Array.from(showsMap.values()).sort((a, b) =>
        String(b.lastOrderAt).localeCompare(String(a.lastOrderAt))
      );

      const assignee = c.assigned_to_user_id ? staffMap.get(c.assigned_to_user_id) : null;

      return {
        id: c.id,
        full_name: c.full_name,
        phone: c.phone,
        email: c.email || '',
        total_orders: paidOrdersCount,
        total_orders_all: cOrders.length,
        pending_orders: pendingOrdersCount,
        cancelled_orders: cancelledOrdersCount,
        total_tickets: totalPaidTickets,
        checked_in_tickets: checkedInTickets,
        total_spent: totalSpent,
        shows_count: showsBought.filter((s) => s.paidOrders > 0).length,
        shows_bought: showsBought,
        favorite_tier: favoriteTier,
        care_status: c.care_status || 'new',
        care_notes: c.care_notes || '',
        tags: c.tags || '',
        assigned_to_user_id: c.assigned_to_user_id ?? null,
        assigned_to_name: assignee ? assignee.full_name : null,
        last_contacted_at: c.last_contacted_at || careInfo?.last_log_at || null,
        next_follow_up_at: c.next_follow_up_at || null,
        care_logs_count: Number(careInfo?.cnt || 0),
        source: c.source || 'web',
        first_order_at: firstOrderAt,
        last_order_at: lastOrderAt,
        created_at: c.created_at,
      };
    });
  }

  router.get('/customers', requireAuth(MANAGEMENT_ROLES), (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const showId = String(req.query.showId || 'ALL');
    const segment = String(req.query.segment || 'ALL');
    const careStatus = String(req.query.careStatus || 'ALL');
    const tier = String(req.query.tier || 'ALL');
    const sortBy = String(req.query.sortBy || 'last_order');
    const exportAll = req.query.exportAll === 'true';
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = exportAll ? 5000 : Math.min(100, Math.max(10, Number(req.query.pageSize || 25)));

    const visibleIds = getVisibleSellerIds(req.user);
    let rawRows;
    if (visibleIds === null) {
      rawRows = db.prepare('SELECT * FROM customers ORDER BY last_order_at DESC, id DESC').all();
    } else {
      const scope = buildSellerScopeClause(req.user, 'o');
      rawRows = db
        .prepare(`
          SELECT DISTINCT c.*
          FROM customers c
          LEFT JOIN orders o ON o.customer_id = c.id
          WHERE (${scope.clause}) OR c.assigned_to_user_id = ?
          ORDER BY c.last_order_at DESC, c.id DESC
        `)
        .all(...scope.params, req.user.id);
    }

    const enrichedAll = enrichCustomersList(rawRows, req.user);
    const todayYmd = getVietnamDateStr();

    // Global CRM KPI Summary across all accessible customers
    const summary = {
      totalCustomers: enrichedAll.length,
      paidCustomers: enrichedAll.filter((c) => c.total_orders >= 1).length,
      repeatCustomers: enrichedAll.filter((c) => c.total_orders >= 2).length,
      vipCustomers: enrichedAll.filter((c) => c.total_orders >= 3 || c.total_spent >= 3_000_000 || c.care_status === 'vip').length,
      leadCustomers: enrichedAll.filter((c) => c.total_orders === 0).length,
      totalPaidTickets: enrichedAll.reduce((s, c) => s + c.total_tickets, 0),
      totalSpentAll: enrichedAll.reduce((s, c) => s + c.total_spent, 0),
      needCareCount: enrichedAll.filter((c) => c.care_status === 'new' || c.care_status === 'follow_up').length,
      overdueFollowUpCount: enrichedAll.filter(
        (c) => c.next_follow_up_at && String(c.next_follow_up_at).slice(0, 10) <= todayYmd && c.care_status !== 'do_not_disturb'
      ).length,
    };

    // Apply CRM filters
    const filtered = enrichedAll.filter((c) => {
      if (q) {
        const hay = `${c.full_name} ${c.phone} ${c.email} ${c.tags} ${c.care_notes} ${c.shows_bought.map((s) => s.artist).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (showId !== 'ALL') {
        if (!c.shows_bought.some((s) => s.showId === showId)) return false;
      }
      if (careStatus !== 'ALL') {
        if (careStatus === 'need_care') {
          if (c.care_status !== 'new' && c.care_status !== 'follow_up') return false;
        } else if (c.care_status !== careStatus) {
          return false;
        }
      }
      if (tier !== 'ALL' && c.favorite_tier !== tier) return false;
      if (segment === 'paid' && c.total_orders < 1) return false;
      if (segment === 'repeat' && c.total_orders < 2) return false;
      if (segment === 'vip' && c.total_orders < 3 && c.total_spent < 3_000_000 && c.care_status !== 'vip') return false;
      if (segment === 'lead' && c.total_orders > 0) return false;
      return true;
    });

    // Sort
    filtered.sort((a, b) => {
      if (sortBy === 'orders_desc') return b.total_orders - a.total_orders || b.total_spent - a.total_spent;
      if (sortBy === 'spent_desc') return b.total_spent - a.total_spent || b.total_orders - a.total_orders;
      if (sortBy === 'tickets_desc') return b.total_tickets - a.total_tickets || b.total_spent - a.total_spent;
      if (sortBy === 'follow_up') {
        const af = a.next_follow_up_at || '9999-12-31';
        const bf = b.next_follow_up_at || '9999-12-31';
        return af.localeCompare(bf);
      }
      return String(b.last_order_at || '').localeCompare(String(a.last_order_at || ''));
    });

    const totalCount = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const safePage = Math.min(page, totalPages);
    const offset = (safePage - 1) * pageSize;
    const paged = exportAll ? filtered : filtered.slice(offset, offset + pageSize);

    const staffOptions =
      visibleIds === null
        ? db
            .prepare("SELECT id, full_name as fullName, role FROM users WHERE active = 1 AND role != 'checkin' ORDER BY id ASC")
            .all()
        : db
            .prepare(
              `SELECT id, full_name as fullName, role FROM users WHERE active = 1 AND id IN (${visibleIds.map(() => '?').join(',')}) ORDER BY id ASC`
            )
            .all(...visibleIds);

    return res.json({
      ok: true,
      customers: paged,
      summary,
      staffOptions,
      totalCount,
      page: safePage,
      pageSize,
      totalPages,
    });
  });

  router.post('/customers', requireAuth(MANAGEMENT_ROLES), (req, res) => {
    const b = req.body || {};
    const fullName = String(b.fullName || '').trim();
    const phone = String(b.phone || '').trim();
    const email = String(b.email || '').trim();
    if (!fullName || phone.length < 8) {
      return res.status(400).json({ ok: false, error: 'Vui lòng nhập đầy đủ họ tên và số điện thoại hợp lệ.' });
    }
    const careStatus = VALID_CARE_STATUSES.includes(b.careStatus) ? b.careStatus : 'new';
    const tags = String(b.tags || '').trim();
    const careNotes = String(b.careNotes || '').trim();
    const nextFollowUpAt = b.nextFollowUpAt ? String(b.nextFollowUpAt).slice(0, 10) : null;
    const assignedToUserId =
      b.assignedToUserId != null && b.assignedToUserId !== '' ? Number(b.assignedToUserId) : req.user.id;
    const now = new Date().toISOString();

    const existing = db.prepare('SELECT * FROM customers WHERE phone = ?').get(phone);
    let cid;
    if (existing) {
      if (!canAccessCustomer(req.user, existing)) {
        return res.status(403).json({
          ok: false,
          error: 'Số điện thoại này đã thuộc hồ sơ khách hàng do nhánh khác quản lý.',
        });
      }
      db.prepare(`
        UPDATE customers
        SET full_name = ?,
            email = CASE WHEN ? != '' THEN ? ELSE email END,
            care_status = ?,
            tags = ?,
            care_notes = ?,
            assigned_to_user_id = ?,
            next_follow_up_at = ?,
            updated_at = ?
        WHERE id = ?
      `).run(fullName, email, email, careStatus, tags, careNotes, assignedToUserId, nextFollowUpAt, now, existing.id);
      cid = existing.id;
    } else {
      const ins = db
        .prepare(`
          INSERT INTO customers (
            full_name, phone, email, total_orders, total_spent, last_order_at, created_at,
            care_status, care_notes, tags, assigned_to_user_id, next_follow_up_at, source, updated_at
          ) VALUES (?, ?, ?, 0, 0, ?, ?, ?, ?, ?, ?, ?, 'manual', ?)
        `)
        .run(fullName, phone, email, now, now, careStatus, careNotes, tags, assignedToUserId, nextFollowUpAt, now);
      cid = Number(ins.lastInsertRowid);
    }

    logAdminAudit({
      actor: req.user,
      action: existing ? 'update' : 'create',
      entityType: 'customer',
      entityId: String(cid),
      summary: `${existing ? 'Cập nhật' : 'Thêm mới'} hồ sơ khách hàng ${fullName} (${phone})`,
    });
    broadcastEvent({ type: 'customers_update', customerId: cid }, 'staff');
    const row = db.prepare('SELECT * FROM customers WHERE id = ?').get(cid);
    res.json({ ok: true, customer: enrichCustomersList([row], req.user)[0] });
  });

  router.put('/customers/:id', requireAuth(MANAGEMENT_ROLES), (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ ok: false, error: 'Không tìm thấy khách hàng.' });
    if (!canAccessCustomer(req.user, existing)) {
      return res.status(403).json({ ok: false, error: 'Bạn không có quyền chỉnh sửa hồ sơ khách thuộc nhánh khác.' });
    }

    const b = req.body || {};
    const fullName = b.fullName !== undefined ? String(b.fullName).trim() : existing.full_name;
    const phone = b.phone !== undefined ? String(b.phone).trim() : existing.phone;
    const email = b.email !== undefined ? String(b.email).trim() : existing.email;
    if (!fullName || phone.length < 8) {
      return res.status(400).json({ ok: false, error: 'Họ tên và SĐT không được để trống.' });
    }
    const careStatus =
      b.careStatus !== undefined && VALID_CARE_STATUSES.includes(b.careStatus)
        ? b.careStatus
        : existing.care_status || 'new';
    const careNotes = b.careNotes !== undefined ? String(b.careNotes).trim() : existing.care_notes || '';
    const tags = b.tags !== undefined ? String(b.tags).trim() : existing.tags || '';
    const assignedToUserId =
      b.assignedToUserId !== undefined
        ? b.assignedToUserId === '' || b.assignedToUserId === null
          ? null
          : Number(b.assignedToUserId)
        : existing.assigned_to_user_id;
    const nextFollowUpAt =
      b.nextFollowUpAt !== undefined
        ? b.nextFollowUpAt
          ? String(b.nextFollowUpAt).slice(0, 10)
          : null
        : existing.next_follow_up_at;
    const now = new Date().toISOString();
    const lastContactedAt =
      b.markContacted || (b.careStatus && b.careStatus !== existing.care_status && b.careStatus !== 'new')
        ? now
        : existing.last_contacted_at;

    try {
      db.prepare(`
        UPDATE customers
        SET full_name = ?, phone = ?, email = ?, care_status = ?, care_notes = ?, tags = ?,
            assigned_to_user_id = ?, next_follow_up_at = ?, last_contacted_at = ?, updated_at = ?
        WHERE id = ?
      `).run(
        fullName,
        phone,
        email,
        careStatus,
        careNotes,
        tags,
        assignedToUserId,
        nextFollowUpAt,
        lastContactedAt,
        now,
        id
      );
    } catch (err) {
      if (String(err.message).includes('UNIQUE')) {
        return res.status(409).json({ ok: false, error: 'Số điện thoại này đã thuộc về một hồ sơ khách hàng khác.' });
      }
      return res.status(500).json({ ok: false, error: err.message });
    }

    logAdminAudit({
      actor: req.user,
      action: 'update',
      entityType: 'customer',
      entityId: String(id),
      summary: `Cập nhật CSKH khách ${fullName} (${phone}) — trạng thái: ${careStatus}`,
    });
    broadcastEvent({ type: 'customers_update', customerId: id }, 'staff');
    const fresh = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
    res.json({ ok: true, customer: enrichCustomersList([fresh], req.user)[0] });
  });

  router.get('/customers/:id/orders', requireAuth(MANAGEMENT_ROLES), (req, res) => {
    const id = Number(req.params.id);
    const custRow = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
    if (!custRow) return res.status(404).json({ ok: false, error: 'Không tìm thấy khách hàng.' });
    if (!canAccessCustomer(req.user, custRow)) {
      return res.status(403).json({ ok: false, error: 'Bạn không có quyền xem hồ sơ khách thuộc nhánh khác.' });
    }
    const scope = buildSellerScopeClause(req.user, 'o');
    const rows = db
      .prepare(`SELECT o.* FROM orders o WHERE o.customer_id = ? AND ${scope.clause} ORDER BY o.created_at DESC LIMIT 100`)
      .all(id, ...scope.params);
    const careLogs = db
      .prepare('SELECT * FROM customer_care_logs WHERE customer_id = ? ORDER BY id DESC LIMIT 100')
      .all(id);
    res.json({
      ok: true,
      customer: enrichCustomersList([custRow], req.user)[0],
      orders: serializeOrdersBatch(rows, { includeViewToken: true }),
      careLogs,
    });
  });

  router.post('/customers/:id/care-logs', requireAuth(MANAGEMENT_ROLES), (req, res) => {
    const id = Number(req.params.id);
    const cust = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
    if (!cust) return res.status(404).json({ ok: false, error: 'Không tìm thấy khách hàng.' });
    if (!canAccessCustomer(req.user, cust)) {
      return res.status(403).json({ ok: false, error: 'Bạn không có quyền ghi nhật ký CSKH cho khách thuộc nhánh khác.' });
    }

    const b = req.body || {};
    const channel = VALID_CARE_CHANNELS.includes(b.channel) ? b.channel : 'call';
    const content = String(b.content || '').trim();
    if (!content) {
      return res.status(400).json({ ok: false, error: 'Vui lòng nhập nội dung trao đổi / chăm sóc.' });
    }
    const outcomeStatus =
      b.outcomeStatus && VALID_CARE_STATUSES.includes(b.outcomeStatus) ? b.outcomeStatus : '';
    const nextFollowUpAt = b.nextFollowUpAt ? String(b.nextFollowUpAt).slice(0, 10) : null;
    const now = new Date().toISOString();

    const ins = db
      .prepare(`
        INSERT INTO customer_care_logs (customer_id, channel, content, outcome_status, next_follow_up_at, staff_user_id, staff_name, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(id, channel, content, outcomeStatus, nextFollowUpAt, req.user.id, req.user.full_name || req.user.username, now);

    db.prepare(`
      UPDATE customers
      SET last_contacted_at = ?,
          care_status = CASE WHEN ? != '' THEN ? ELSE CASE WHEN care_status = 'new' THEN 'contacted' ELSE care_status END END,
          next_follow_up_at = COALESCE(?, next_follow_up_at),
          updated_at = ?
      WHERE id = ?
    `).run(now, outcomeStatus, outcomeStatus, nextFollowUpAt, now, id);

    logAdminAudit({
      actor: req.user,
      action: 'care_log',
      entityType: 'customer',
      entityId: String(id),
      summary: `Chăm sóc [${channel}] khách ${cust.full_name} (${cust.phone}): ${content.slice(0, 80)}`,
    });
    broadcastEvent({ type: 'customers_update', customerId: id }, 'staff');

    const log = db.prepare('SELECT * FROM customer_care_logs WHERE id = ?').get(Number(ins.lastInsertRowid));
    const freshCust = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
    res.json({
      ok: true,
      log,
      customer: enrichCustomersList([freshCust], req.user)[0],
    });
  });

  // =========================================================================
  // 04. AGENCY / SALES / CTV / CHECK-IN HIERARCHY V2 (Show/Date Scoped Metrics + Full Edit!)
  // =========================================================================
  router.get('/agents', requireAuth(MANAGEMENT_ROLES), (req, res) => {
    const showId = String(req.query.showId || 'ALL');
    const fromDate = String(req.query.fromDate || '').trim();
    const toDate = String(req.query.toDate || '').trim();
    const visibleIds = getVisibleSellerIds(req.user);
    const allUsers = db
      .prepare("SELECT * FROM users ORDER BY CASE role WHEN 'admin' THEN 1 WHEN 'agency' THEN 2 WHEN 'sales' THEN 3 WHEN 'ctv' THEN 4 ELSE 5 END, id ASC")
      .all();
    const rows = visibleIds === null ? allUsers : allUsers.filter((u) => visibleIds.includes(u.id));
    const byId = new Map(allUsers.map((r) => [r.id, r]));

    const where = ["o.payment_status = 'paid'"];
    const params = [];
    if (showId !== 'ALL') {
      where.push('o.show_id = ?');
      params.push(showId);
    }
    appendDateRange(where, params, 'o.created_at', fromDate, toDate);
    const paidOrdersAll = db
      .prepare(`
        SELECT o.seller_user_id, o.agency_user_id, o.seat_count, o.total,
               o.commission_amount, o.seller_commission_amount, o.agency_override_amount
        FROM orders o WHERE ${where.join(' AND ')}
      `)
      .all(...params);

    const enriched = computeAgentMetrics(rows, allUsers, paidOrdersAll, { showId }).map((a) => {
      const parent = a.parentId ? byId.get(a.parentId) : null;
      return { ...a, parentName: parent?.full_name || null };
    });
    res.json({ ok: true, agents: enriched });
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
      logAdminAudit({
        actor: req.user,
        action: 'create',
        entityType: 'agent',
        entityId: String(newId),
        summary: `Tạo tài khoản ${created.role.toUpperCase()} "${created.full_name}" (@${created.username}, ${rateNum}%)`,
      });
      res.json({ ok: true, agent: sanitizeUser(created) });
    } catch (err) {
      res.status(409).json({ ok: false, error: `Username hoặc mã giới thiệu đã tồn tại (${err.message}).` });
    }
  });

  router.put('/agents/:id', requireAuth(['admin', 'agency']), (req, res) => {
    const id = Number(req.params.id);
    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!target) return res.status(404).json({ ok: false, error: 'Không tìm thấy tài khoản.' });

    if (req.user.role === 'agency') {
      if (target.id === req.user.id) {
        return res.status(403).json({ ok: false, error: 'Đại lý không thể tự chỉnh sửa hoa hồng/trạng thái của chính mình.' });
      }
      if (target.agency_id !== req.user.id && target.parent_id !== req.user.id) {
        return res.status(403).json({ ok: false, error: 'Bạn không có quyền sửa tài khoản thuộc nhánh khác.' });
      }
    }

    const { fullName, phone, email, commissionRate, active, password, refCode, parentId } = req.body || {};
    const nextRate = commissionRate !== undefined ? Number(commissionRate) : target.commission_rate;
    if (req.user.role !== 'admin' && (nextRate < 0 || nextRate > Number(req.user.commission_rate || 0))) {
      return res.status(403).json({
        ok: false,
        error: `Không thể đặt hoa hồng (${nextRate}%) vượt quá mức của bạn (${req.user.commission_rate}%).`,
      });
    }

    let nextParentId = target.parent_id;
    let nextAgencyId = target.agency_id;
    if (req.user.role === 'admin' && parentId !== undefined && ['sales', 'ctv'].includes(target.role)) {
      const pRow = parentId ? db.prepare('SELECT * FROM users WHERE id = ?').get(Number(parentId)) : null;
      if (pRow) {
        nextParentId = pRow.id;
        nextAgencyId = pRow.role === 'agency' ? pRow.id : pRow.agency_id ?? null;
      }
    }

    try {
      db.prepare(`
        UPDATE users
        SET full_name = ?, phone = ?, email = ?, ref_code = ?, parent_id = ?, agency_id = ?, commission_rate = ?, active = ?
        WHERE id = ?
      `).run(
        fullName ?? target.full_name,
        phone ?? target.phone,
        email ?? target.email,
        refCode ? String(refCode).trim().toUpperCase() : target.ref_code,
        nextParentId,
        nextAgencyId,
        nextRate,
        active !== undefined ? (active ? 1 : 0) : target.active,
        id
      );

      if (password && String(password).length >= 6) {
        db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(password), id);
      }

      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
      logAdminAudit({
        actor: req.user,
        action: 'update',
        entityType: 'agent',
        entityId: String(id),
        summary: `Cập nhật tài khoản "${updated.full_name}" (HH=${nextRate}%, active=${Boolean(updated.active)}${password ? ', đã đổi MK' : ''})`,
      });
      res.json({ ok: true, agent: sanitizeUser(updated) });
    } catch (err) {
      res.status(409).json({ ok: false, error: `Không thể cập nhật tài khoản (${err.message}).` });
    }
  });

  // =========================================================================
  // 08. SCOPED NOTIFICATION LOGS, INTEGRATION SETTINGS & IMMUTABLE AUDIT LOGS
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

  router.get('/audit-logs', requireAuth(['admin']), (req, res) => {
    const entityType = String(req.query.entityType || 'ALL');
    const q = String(req.query.q || '').trim();
    const where = ['1=1'];
    const params = [];
    if (entityType !== 'ALL') {
      where.push('entity_type = ?');
      params.push(entityType);
    }
    if (q) {
      const like = `%${q}%`;
      where.push('(summary LIKE ? OR actor_name LIKE ? OR entity_id LIKE ?)');
      params.push(like, like, like);
    }
    const logs = db
      .prepare(`SELECT * FROM admin_audit_logs WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT 200`)
      .all(...params);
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
    const changed = [];
    for (const k of allowedKeys) {
      if (body[k] !== undefined && body[k] !== '********') {
        setSetting(k, body[k]);
        changed.push(k);
      }
    }
    logAdminAudit({
      actor: req.user,
      action: 'update',
      entityType: 'settings',
      entityId: 'integrations',
      summary: `Cập nhật cấu hình hệ thống (${changed.length} khóa)`,
      details: { keys: changed },
    });
    res.json({ ok: true, message: 'Đã lưu cấu hình PayOS / Gmail / Zalo OA thành công!' });
  });

  return router;
}
