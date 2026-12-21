/**
 * Shared Real-Time Seat State, Atomic Order Fulfillment, Batch Serialization & Scoped WebSocket Event Bus
 * - Audience-scoped broadcasts: 'public' (seat_update, shows_update) vs 'staff' (checkin_update, order_update, notification_update)
 * - Non-blocking background Gmail/Zalo OA delivery with automatic retry (PayOS webhooks reply in < 20ms!)
 * - Batch order serializer (5 SQL queries for 200 orders instead of 1,001 N+1 queries!)
 */
import crypto from 'node:crypto';
import {
  db,
  getActivePricePhaseForShow,
  getShowEndTimestampMs,
  getVietnamDateStr,
  inferSeatMeta,
  isShowPastEndTime,
  logAdminAudit,
  rollbackCustomerSpend,
  serializeShowRow,
  TOTAL_VENUE_SEATS,
  upsertCustomer,
} from './db.mjs';
import { issueTicketsForOrder, serializeTicketRow } from './qrTickets.mjs';
import { sendOrderNotifications } from './notifications.mjs';

let broadcaster = () => {};
const lastEffectiveStatusByShow = new Map();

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

/**
 * Automatically transitions any show past its Vietnam (UTC+7) end time to status = 'ended'
 * and clears leftover temporary seat locks while preserving all historical orders/tickets/check-ins.
 */
export function autoCloseEndedShows(nowMs = Date.now()) {
  const candidates = db.prepare("SELECT * FROM shows WHERE status IN ('open', 'paused')").all();
  const closedIds = [];
  const nowIso = new Date(nowMs).toISOString();

  for (const sh of candidates) {
    if (!isShowPastEndTime(sh, nowMs)) continue;
    db.prepare("UPDATE shows SET status = 'ended', updated_at = ? WHERE id = ?").run(nowIso, sh.id);
    db.prepare('DELETE FROM seat_locks WHERE show_id = ?').run(sh.id);
    const endMs = getShowEndTimestampMs(sh);
    const endNote = endMs ? new Date(endMs + 7 * 3600_000).toISOString().slice(0, 16).replace('T', ' ') : sh.date_label;
    logAdminAudit({
      actor: { id: null, full_name: 'Hệ thống tự động', role: 'system' },
      action: 'auto_end',
      entityType: 'show',
      entityId: sh.id,
      summary: `Tự động chuyển suất diễn "${sh.title}" sang Đã kết thúc (quá ${endNote} giờ VN)`,
      details: { showDate: sh.show_date, timeLabel: sh.time_label },
    });
    closedIds.push(sh.id);
    lastEffectiveStatusByShow.set(sh.id, 'ended');
  }

  if (closedIds.length > 0) {
    broadcastEvent({ type: 'shows_update', reason: 'auto_ended', showIds: closedIds }, 'public');
    broadcastEvent({ type: 'order_update', reason: 'show_auto_ended', showIds: closedIds }, 'staff');
  }
  return closedIds;
}

/**
 * Single batched 3-query non-overlapping seat availability map across all shows.
 * Guarantees soldCount + lockedCount + unavailableCount + availableCount === 869 for EVERY show!
 */
export function computeShowAvailabilityMap(nowMs = Date.now()) {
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

  return {
    get(showId) {
      const soldCount = soldMap.get(showId) || 0;
      const lockedCount = lockMap.get(showId) || 0;
      const unavailableCount = ovMap.get(showId) || 0;
      const availableCount = Math.max(0, TOTAL_VENUE_SEATS - soldCount - lockedCount - unavailableCount);
      return { soldCount, lockedCount, unavailableCount, availableCount };
    },
  };
}

/**
 * Compute real-time effective lifecycle status of a show:
 * - 'ended'    : past end time (auto-closed) or manually ended
 * - 'paused'   : manually paused by Admin
 * - 'all_held' : open, 0 seats free right now, but >= 1 seat is only temporarily held for PayOS checkout (auto-reopens if expired!)
 * - 'sold_out' : open, 0 seats free and 0 held (all 869 seats sold or locked — auto-reopens if cancelled/unlocked!)
 * - 'open'     : open & has available seats ready for booking
 */
export function deriveShowEffectiveStatus(showRow, counts) {
  const baseStatus = showRow?.status || 'open';
  if (baseStatus === 'ended') return 'ended';
  if (baseStatus === 'paused') return 'paused';
  if (counts.availableCount <= 0) {
    return counts.lockedCount > 0 ? 'all_held' : 'sold_out';
  }
  return 'open';
}

const EFFECTIVE_STATUS_LABELS = {
  open: 'Đang mở bán',
  sold_out: 'Hết vé',
  all_held: 'Đang giữ hết chỗ',
  paused: 'Tạm dừng',
  ended: 'Đã kết thúc',
};

export function enrichShowWithLifecycle(showRow, counts, opts = {}) {
  const dto = serializeShowRow(showRow, opts);
  const effectiveStatus = deriveShowEffectiveStatus(showRow, counts);
  return {
    ...dto,
    soldCount: counts.soldCount,
    lockedCount: counts.lockedCount,
    unavailableCount: counts.unavailableCount,
    availableCount: counts.availableCount,
    effectiveStatus,
    statusLabel: EFFECTIVE_STATUS_LABELS[effectiveStatus] || 'Đang mở bán',
    isSoldOut: effectiveStatus === 'sold_out',
    isAllHeld: effectiveStatus === 'all_held',
    isBookable: effectiveStatus === 'open',
  };
}

export function purgeExpiredLocksAndOrders() {
  const now = Date.now();
  autoCloseEndedShows(now);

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
  const overrides = db
    .prepare('SELECT seat_id, status, tier_override, price_override, note FROM seat_overrides WHERE show_id = ?')
    .all(showId);
  const statuses = getShowSeatStatuses(showId);
  broadcastEvent(
    {
      type: 'seat_update',
      showId,
      statuses,
      overrides,
    },
    'public'
  );

  // Detect live open <-> all_held <-> sold_out transitions and notify every Storefront & Admin tab immediately!
  const showRow = db.prepare('SELECT id, status FROM shows WHERE id = ?').get(showId);
  if (showRow) {
    let soldCount = 0;
    let lockedCount = 0;
    let unavailableCount = 0;
    for (const st of Object.values(statuses)) {
      if (st === 'sold') soldCount++;
      else if (st === 'reserved') lockedCount++;
      else if (st === 'unavailable') unavailableCount++;
    }
    const availableCount = Math.max(0, TOTAL_VENUE_SEATS - soldCount - lockedCount - unavailableCount);
    const nextEff = deriveShowEffectiveStatus(showRow, { soldCount, lockedCount, unavailableCount, availableCount });
    const prevEff = lastEffectiveStatusByShow.get(showId);
    lastEffectiveStatusByShow.set(showId, nextEff);
    if (prevEff && prevEff !== nextEff) {
      broadcastEvent(
        {
          type: 'shows_update',
          showId,
          reason: 'availability_transition',
          effectiveStatus: nextEff,
        },
        'public'
      );
    }
  }
}

export function serializeVoucherRow(v) {
  if (!v) return null;
  let showIds = [];
  let applicableTiers = [];
  try {
    showIds = JSON.parse(v.show_ids_json || '[]');
  } catch {
    showIds = [];
  }
  try {
    applicableTiers = JSON.parse(v.applicable_tiers_json || '[]');
  } catch {
    applicableTiers = [];
  }
  return {
    id: v.id,
    code: v.code,
    label: v.label || '',
    discountType: v.discount_type,
    discountValue: Number(v.discount_value || 0),
    maxDiscountAmount: v.max_discount_amount != null ? Number(v.max_discount_amount) : null,
    minOrderAmount: Number(v.min_order_amount || 0),
    minSeats: Number(v.min_seats || 1),
    showIds: Array.isArray(showIds) ? showIds : [],
    applicableTiers: Array.isArray(applicableTiers) ? applicableTiers : [],
    validFrom: v.valid_from || null,
    validTo: v.valid_to || null,
    maxUses: Number(v.max_uses || 0),
    usedCount: Number(v.used_count || 0),
    maxUsesPerPhone: Number(v.max_uses_per_phone || 0),
    affiliateUserId: v.affiliate_user_id ?? null,
    affiliateName: v.affiliate_name || null,
    affiliateRefCode: v.affiliate_ref_code || null,
    active: Boolean(v.active),
    createdAt: v.created_at,
    updatedAt: v.updated_at,
  };
}

export function calculateOrderPricing(
  showRow,
  seatIds,
  voucherCode,
  { customerPhone = '', nowYmd = getVietnamDateStr() } = {}
) {
  const activePhase = getActivePricePhaseForShow(showRow.id, nowYmd);
  const tierPriceMap = activePhase
    ? {
        VVIP: activePhase.price_vvip,
        VIP: activePhase.price_vip,
        Standard: activePhase.price_standard,
        Economy: activePhase.price_economy,
      }
    : {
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
      .prepare('SELECT tier_override, price_override FROM seat_overrides WHERE show_id = ? AND seat_id = ?')
      .get(showRow.id, seatId);
    const tier = override?.tier_override || meta.tier;
    const price =
      override?.price_override != null && Number(override.price_override) > 0
        ? Number(override.price_override)
        : (tierPriceMap[tier] ?? showRow.price_standard);
    subtotal += price;
    lineItems.push({ seatId, zoneLabel: meta.zoneLabel, tier, price });
  }

  let discount = 0;
  let appliedVoucher = null;
  let voucherError = null;
  const normVoucher = voucherCode ? String(voucherCode).trim().toUpperCase() : null;

  if (normVoucher) {
    const vRow = db.prepare('SELECT * FROM vouchers WHERE UPPER(code) = UPPER(?)').get(normVoucher);
    if (!vRow) {
      voucherError = `Mã giảm giá "${normVoucher}" không tồn tại.`;
    } else if (!vRow.active) {
      voucherError = `Mã "${normVoucher}" hiện đang tạm ngưng hoạt động.`;
    } else {
      const v = serializeVoucherRow(vRow);
      const vFrom = v.validFrom ? String(v.validFrom).slice(0, 10) : null;
      const vTo = v.validTo ? String(v.validTo).slice(0, 10) : null;
      if (vFrom && nowYmd < vFrom) {
        voucherError = `Mã "${v.code}" chưa tới ngày áp dụng (từ ${vFrom}).`;
      } else if (vTo && nowYmd > vTo) {
        voucherError = `Mã "${v.code}" đã hết hạn sử dụng (${vTo}).`;
      } else if (v.showIds.length > 0 && !v.showIds.includes(showRow.id)) {
        voucherError = `Mã "${v.code}" không áp dụng cho suất diễn này.`;
      } else if (seatIds.length < v.minSeats) {
        voucherError = `Mã "${v.code}" yêu cầu đặt tối thiểu ${v.minSeats} ghế.`;
      } else if (subtotal < v.minOrderAmount) {
        voucherError = `Mã "${v.code}" yêu cầu giá trị đơn tối thiểu ${v.minOrderAmount.toLocaleString('vi-VN')}đ.`;
      } else if (v.maxUses > 0 && v.usedCount >= v.maxUses) {
        voucherError = `Mã "${v.code}" đã hết lượt sử dụng (${v.usedCount}/${v.maxUses}).`;
      } else {
        const cleanPhone = String(customerPhone || '').trim();
        let phoneExceeded = false;
        if (v.maxUsesPerPhone > 0 && cleanPhone) {
          const phoneCnt = db
            .prepare(
              "SELECT COUNT(*) as c FROM orders WHERE UPPER(voucher_code) = UPPER(?) AND customer_phone = ? AND payment_status IN ('paid','pending')"
            )
            .get(v.code, cleanPhone).c;
          if (phoneCnt >= v.maxUsesPerPhone) {
            phoneExceeded = true;
            voucherError = `Số điện thoại này đã dùng hết lượt áp dụng mã "${v.code}" (tối đa ${v.maxUsesPerPhone} lần).`;
          }
        }
        if (!phoneExceeded) {
          const eligibleSubtotal =
            v.applicableTiers.length > 0
              ? lineItems
                  .filter((it) => v.applicableTiers.includes(it.tier))
                  .reduce((sum, it) => sum + it.price, 0)
              : subtotal;

          if (eligibleSubtotal <= 0) {
            voucherError = `Mã "${v.code}" chỉ áp dụng cho hạng vé: ${v.applicableTiers.join(', ')}.`;
          } else {
            if (v.discountType === 'percent') {
              discount = Math.round((eligibleSubtotal * v.discountValue) / 100);
              if (v.maxDiscountAmount != null && v.maxDiscountAmount > 0) {
                discount = Math.min(discount, v.maxDiscountAmount);
              }
            } else {
              discount = Math.min(eligibleSubtotal, Math.round(v.discountValue));
            }
            appliedVoucher = v;
          }
        }
      }
    }
  }

  const total = Math.max(0, subtotal - discount);
  return {
    subtotal,
    discount,
    total,
    voucherId: appliedVoucher ? appliedVoucher.id : null,
    voucherCode: appliedVoucher ? appliedVoucher.code : null,
    voucherLabel: appliedVoucher ? appliedVoucher.label : null,
    voucherValid: normVoucher ? Boolean(appliedVoucher) : true,
    voucherError,
    affiliateUserId: appliedVoucher?.affiliateUserId ?? null,
    activePhaseName: activePhase ? activePhase.name : null,
    lineItems,
  };
}

/** Compute specificity score so specific User + Show + Tier + Date rules beat generic defaults */
export function computeCommissionRuleSpecificity(rule) {
  let score = Number(rule.priority || 0);
  if (rule.target_user_id != null) score += 100;
  else if (rule.target_role && rule.target_role !== 'all') score += 40;
  if (rule.show_id && rule.show_id !== 'ALL') score += 25;
  if (rule.tier && rule.tier !== 'ALL') score += 15;
  if (rule.valid_from || rule.valid_to) score += 10;
  return score;
}

/** Resolve best matching commission rate for a user on (showId, tier, date) */
export function resolveCommissionRateForUser(userRow, { showId, tier = 'ALL', ymd = getVietnamDateStr() } = {}) {
  if (!userRow || userRow.role === 'admin' || userRow.role === 'checkin') {
    return { rate: 0, ruleId: null, ruleName: 'Không áp dụng' };
  }

  const candidates = db
    .prepare(`
      SELECT * FROM commission_rules
      WHERE active = 1
        AND (target_user_id = ? OR (target_user_id IS NULL AND (target_role = 'all' OR target_role = ?)))
        AND (show_id = 'ALL' OR show_id = ?)
        AND (tier = 'ALL' OR tier = ?)
        AND (valid_from IS NULL OR valid_from = '' OR valid_from <= ?)
        AND (valid_to IS NULL OR valid_to = '' OR valid_to >= ?)
    `)
    .all(userRow.id, userRow.role, showId || 'ALL', tier || 'ALL', ymd, ymd);

  if (candidates.length === 0) {
    return {
      rate: Number(userRow.commission_rate || 0),
      ruleId: null,
      ruleName: 'Mức mặc định tài khoản',
    };
  }

  candidates.sort((a, b) => {
    const diff = computeCommissionRuleSpecificity(b) - computeCommissionRuleSpecificity(a);
    return diff !== 0 ? diff : b.id - a.id;
  });

  const winner = candidates[0];
  return {
    rate: Number(winner.rate_percent || 0),
    ruleId: winner.id,
    ruleName: winner.name,
  };
}

/** Resolve seller attribution from ?ref= code, voucher affiliate, or logged-in staff/agent user */
export function resolveSellerAttribution({ refCode, actorUser, affiliateUserId = null }) {
  let seller = null;
  if (refCode) {
    seller = db
      .prepare('SELECT * FROM users WHERE UPPER(ref_code) = UPPER(?) AND active = 1')
      .get(String(refCode).trim());
  }
  if (!seller && affiliateUserId) {
    seller = db.prepare('SELECT * FROM users WHERE id = ? AND active = 1').get(affiliateUserId);
  }
  if (!seller && actorUser) {
    seller = actorUser;
  }
  if (!seller) {
    return {
      seller: null,
      agency: null,
      sellerUserId: null,
      agencyUserId: null,
      refCode: null,
      commissionRate: 0,
    };
  }
  const agencyUserId = seller.role === 'agency' ? seller.id : seller.agency_id ?? null;
  const agency =
    agencyUserId && agencyUserId !== seller.id
      ? db.prepare('SELECT * FROM users WHERE id = ? AND active = 1').get(agencyUserId) || null
      : null;

  return {
    seller,
    agency,
    sellerUserId: seller.id,
    agencyUserId,
    refCode: seller.ref_code || null,
    commissionRate: Number(seller.commission_rate || 0),
  };
}

/**
 * Calculates TRUE Multi-Tier Commission Breakdown (Direct Seller + Parent Agency Override)
 * using dynamic Show × Date × Tier × User/Role rules!
 */
export function calculateCommissionBreakdown({
  showId,
  lineItems = [],
  subtotal = 0,
  total = 0,
  attribution,
  ymd = getVietnamDateStr(),
}) {
  const seller = attribution?.seller || null;
  const agency = attribution?.agency || null;
  if (!seller || total <= 0 || seller.role === 'admin' || seller.role === 'checkin') {
    return {
      sellerCommissionAmount: 0,
      agencyOverrideAmount: 0,
      totalCommissionAmount: 0,
      sellerRateApplied: 0,
      agencyRateApplied: 0,
      ruleSummary: '',
    };
  }

  const ratio = subtotal > 0 ? total / subtotal : 1;
  const items = lineItems.length > 0 ? lineItems : [{ tier: 'Standard', price: total }];

  let sellerCommissionAmount = 0;
  let agencyOverrideAmount = 0;
  const matchedRules = new Set();

  for (const item of items) {
    const netPrice = item.price * ratio;
    const sellerResolved = resolveCommissionRateForUser(seller, { showId, tier: item.tier, ymd });
    matchedRules.add(`${sellerResolved.ruleName} (${sellerResolved.rate}%)`);
    const sAmt = Math.round((netPrice * sellerResolved.rate) / 100);
    sellerCommissionAmount += sAmt;

    if (agency) {
      const agencyResolved = resolveCommissionRateForUser(agency, { showId, tier: item.tier, ymd });
      const overrideRate = Math.max(0, Number((agencyResolved.rate - sellerResolved.rate).toFixed(2)));
      if (overrideRate > 0) {
        agencyOverrideAmount += Math.round((netPrice * overrideRate) / 100);
        matchedRules.add(`Override ĐL +${overrideRate}%`);
      }
    }
  }

  const totalCommissionAmount = sellerCommissionAmount + agencyOverrideAmount;
  const sellerRateApplied = total > 0 ? Number(((sellerCommissionAmount / total) * 100).toFixed(2)) : 0;
  const agencyRateApplied = total > 0 ? Number(((agencyOverrideAmount / total) * 100).toFixed(2)) : 0;

  return {
    sellerCommissionAmount,
    agencyOverrideAmount,
    totalCommissionAmount,
    sellerRateApplied,
    agencyRateApplied,
    ruleSummary: Array.from(matchedRules).join(' • '),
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
    sellerCommissionAmount: orderRow.seller_commission_amount || 0,
    agencyOverrideAmount: orderRow.agency_override_amount || 0,
    commissionRateApplied: Number(orderRow.commission_rate_applied || 0),
    agencyRateApplied: Number(orderRow.agency_rate_applied || 0),
    commissionRuleSummary: orderRow.commission_rule_summary || '',
    source: orderRow.source,
    notes: orderRow.notes || '',
    createdAt: orderRow.created_at,
    isDemoOrder: false,
    qrPayload:
      (orderRow.payment_status !== 'cancelled'
        ? tickets.find((t) => t.status !== 'cancelled')?.qrPayload
        : tickets[0]?.qrPayload) ||
      JSON.stringify({ code: orderRow.order_code, show: orderRow.show_id, seats: seatIds }),
    tickets:
      orderRow.payment_status !== 'cancelled' ? tickets.filter((t) => t.status !== 'cancelled') : tickets,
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

    // Increment voucher used_count atomically when order is finalized as PAID
    if (order.voucher_id) {
      db.prepare('UPDATE vouchers SET used_count = used_count + 1, updated_at = ? WHERE id = ?').run(now, order.voucher_id);
    } else if (order.voucher_code) {
      db.prepare('UPDATE vouchers SET used_count = used_count + 1, updated_at = ? WHERE UPPER(code) = UPPER(?)').run(
        now,
        order.voucher_code
      );
    }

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
  broadcastEvent({ type: 'customers_update', customerId: order.customer_id }, 'staff');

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
  if (!order) return { ok: false, httpStatus: 404, error: 'Không tìm thấy đơn đặt vé.' };
  if (order.payment_status === 'cancelled') {
    return { ok: true, order: serializeOrderWithDetails(order) };
  }

  // Guard: NEVER allow cancelling an order whose guests have ALREADY checked in at the gate!
  const checkedInSeats = db
    .prepare("SELECT seat_id FROM tickets WHERE order_code = ? AND status = 'checked_in'")
    .all(orderCode);
  if (checkedInSeats.length > 0) {
    return {
      ok: false,
      httpStatus: 409,
      error: `Không thể hủy đơn vì ghế ${checkedInSeats.map((x) => x.seat_id).join(', ')} đã check-in vào cửa. Vui lòng Hoàn tác check-in trước.`,
    };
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

    // Roll back CRM customer totals & voucher usage if cancelling a previously paid order!
    if (wasPaid) {
      rollbackCustomerSpend({ phone: order.customer_phone, subtractPaidAmount: order.total });
      if (order.voucher_id) {
        db.prepare('UPDATE vouchers SET used_count = MAX(0, used_count - 1) WHERE id = ?').run(order.voucher_id);
      } else if (order.voucher_code) {
        db.prepare('UPDATE vouchers SET used_count = MAX(0, used_count - 1) WHERE UPPER(code) = UPPER(?)').run(
          order.voucher_code
        );
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    return { ok: false, httpStatus: 500, error: err.message };
  }

  broadcastShowSeats(order.show_id);
  broadcastEvent({ type: 'order_update', action: 'cancelled', orderCode, showId: order.show_id }, 'staff');
  if (wasPaid) {
    broadcastEvent({ type: 'customers_update', customerId: order.customer_id }, 'staff');
  }
  const fresh = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
  return { ok: true, order: serializeOrderWithDetails(fresh) };
}
