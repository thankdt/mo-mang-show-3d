/**
 * Counter Check-in Portal (Requirement 09) + Dedicated REST API for Dev Huy's Mobile QR Scanner App
 *
 * All gate scans (whether from Huy's iOS/Android QR Scanner App or the Web Counter Admin Portal)
 * hit the SAME atomic SQLite transaction and immediately broadcast `checkin_update` over WebSocket
 * so every Analytics Dashboard (05) and Counter screen updates in real time (< 100ms)!
 */
import express from 'express';
import { db, serializeShowRow } from '../db.mjs';
import { requireAuth } from '../auth.mjs';
import { parseQrInput, serializeTicketRow } from '../qrTickets.mjs';
import { getTicketBeverageCode } from '../code128.mjs';
import { broadcastEvent } from '../orderService.mjs';

const CHECKIN_ROLES = ['admin', 'checkin', 'agency', 'sales'];

function recordBeverageLog({
  ticketCode = null,
  beverageCode = null,
  orderCode = null,
  showId = null,
  seatId = null,
  quantity = 1,
  result,
  message,
  staffUser,
  stationName = 'Quầy Bar chính',
  note = '',
  scannedAt = null,
}) {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO beverage_logs (
      ticket_code, beverage_code, order_code, show_id, seat_id, quantity,
      result, message, staff_user_id, staff_name, station_name, note, scanned_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    ticketCode,
    beverageCode,
    orderCode,
    showId,
    seatId,
    Number(quantity || 1),
    result,
    message,
    staffUser?.id ?? null,
    staffUser?.full_name ?? 'Nhân viên Bar',
    stationName || 'Quầy Bar chính',
    String(note || '').slice(0, 200),
    scannedAt || now
  );
}

export function computeShowBeverageStats(showId) {
  const hasFilter = showId && showId !== 'ALL';
  const row = hasFilter
    ? db
        .prepare(`
          SELECT
            COALESCE(SUM(CASE WHEN beverage_total > 0 THEN beverage_total ELSE 1 END), 0) as totalDrinks,
            COALESCE(SUM(beverage_redeemed), 0) as redeemedDrinks,
            COUNT(*) as totalTickets
          FROM tickets
          WHERE show_id = ? AND status != 'cancelled'
        `)
        .get(showId)
    : db
        .prepare(`
          SELECT
            COALESCE(SUM(CASE WHEN beverage_total > 0 THEN beverage_total ELSE 1 END), 0) as totalDrinks,
            COALESCE(SUM(beverage_redeemed), 0) as redeemedDrinks,
            COUNT(*) as totalTickets
          FROM tickets
          WHERE status != 'cancelled'
        `)
        .get();

  const totalDrinks = Number(row?.totalDrinks || 0);
  const redeemedDrinks = Number(row?.redeemedDrinks || 0);
  const remainingDrinks = Math.max(0, totalDrinks - redeemedDrinks);
  return {
    showId: showId || 'ALL',
    totalDrinks,
    redeemedDrinks,
    remainingDrinks,
    redeemRatePct: totalDrinks > 0 ? Number(((redeemedDrinks / totalDrinks) * 100).toFixed(1)) : 0,
  };
}

/**
 * Atomic Beverage Voucher (Vé Nước) Barcode Scan & Redemption Engine
 * Accepts DRK-{ticketCode}, bare {ticketCode}, or signed QR JSON.
 * Uses BEGIN IMMEDIATE to prevent double-redemption across concurrent bar scanners!
 */
function processBeverageScan({
  barcodeRaw,
  ticketCodeInput,
  expectedShowId,
  quantity = 1,
  commitRedeem = true,
  staffUser,
  stationName = 'Quầy Bar chính',
  note = '',
}) {
  const raw = String(barcodeRaw || ticketCodeInput || '').trim();
  const parsed = parseQrInput(raw);
  if (!parsed.ok) {
    return {
      httpStatus: 400,
      ok: false,
      code: 'MALFORMED_BARCODE',
      message: parsed.error || 'Mã vạch vé nước không hợp lệ.',
    };
  }

  const cleanUpper = raw.toUpperCase();
  const row =
    db.prepare('SELECT * FROM tickets WHERE beverage_code = ?').get(cleanUpper) ||
    db.prepare('SELECT * FROM tickets WHERE ticket_code = ?').get(parsed.ticketCode);

  if (!row) {
    if (commitRedeem) {
      recordBeverageLog({
        ticketCode: parsed.ticketCode || null,
        beverageCode: parsed.beverageCode || cleanUpper,
        showId: expectedShowId && expectedShowId !== 'ALL' ? expectedShowId : null,
        result: 'not_found',
        message: `Không tìm thấy mã vé nước ${cleanUpper}.`,
        staffUser,
        stationName,
        note,
      });
    }
    return {
      httpStatus: 404,
      ok: false,
      code: 'TICKET_NOT_FOUND',
      message: `Không tìm thấy mã vé nước ${cleanUpper} trên hệ thống.`,
    };
  }

  const order = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(row.order_code);
  const show = db.prepare('SELECT * FROM shows WHERE id = ?').get(row.show_id);
  const ticket = serializeTicketRow(row);
  const beverageCode = getTicketBeverageCode(row.ticket_code, row.beverage_code);

  if (expectedShowId && expectedShowId !== 'ALL' && row.show_id !== expectedShowId) {
    const msg = `Vé nước thuộc suất diễn khác: ${show?.title || row.show_id} (${show?.date_label || ''}).`;
    if (commitRedeem) {
      recordBeverageLog({
        ticketCode: row.ticket_code,
        beverageCode,
        orderCode: row.order_code,
        showId: row.show_id,
        seatId: row.seat_id,
        result: 'wrong_show',
        message: msg,
        staffUser,
        stationName,
        note,
      });
    }
    return { httpStatus: 409, ok: false, code: 'WRONG_SHOW', message: msg, ticket, show: serializeShowRow(show) };
  }

  if (row.status === 'cancelled' || order?.payment_status === 'cancelled') {
    const msg = `Vé ${row.seat_id} (${row.ticket_code}) đã bị hủy — không thể đổi đồ uống.`;
    if (commitRedeem) {
      recordBeverageLog({
        ticketCode: row.ticket_code,
        beverageCode,
        orderCode: row.order_code,
        showId: row.show_id,
        seatId: row.seat_id,
        result: 'cancelled',
        message: msg,
        staffUser,
        stationName,
        note,
      });
    }
    return { httpStatus: 409, ok: false, code: 'TICKET_CANCELLED', message: msg, ticket, show: serializeShowRow(show) };
  }

  if (order && order.payment_status !== 'paid') {
    const msg = `Đơn ${row.order_code} chưa hoàn tất thanh toán (${order.payment_status}).`;
    return { httpStatus: 402, ok: false, code: 'ORDER_UNPAID', message: msg, ticket, show: serializeShowRow(show) };
  }

  const total = Math.max(1, Number(row.beverage_total ?? 1));
  const redeemed = Math.max(0, Number(row.beverage_redeemed ?? 0));
  const qty = Math.max(1, Math.min(total, Number(quantity || 1)));

  if (redeemed + qty > total) {
    const redeemedTime = row.beverage_redeemed_at
      ? new Date(row.beverage_redeemed_at).toLocaleString('vi-VN')
      : 'trước đó';
    const msg = `VÉ NƯỚC ĐÃ ĐƯỢC ĐỔI (${redeemed}/${total}) lúc ${redeemedTime} bởi ${row.beverage_redeemed_by_name || 'nhân viên'} tại ${row.beverage_station || 'Quầy Bar'}.`;
    if (commitRedeem) {
      recordBeverageLog({
        ticketCode: row.ticket_code,
        beverageCode,
        orderCode: row.order_code,
        showId: row.show_id,
        seatId: row.seat_id,
        quantity: qty,
        result: 'already_redeemed',
        message: msg,
        staffUser,
        stationName,
        note,
      });
    }
    return {
      httpStatus: 409,
      ok: false,
      code: 'BEVERAGE_ALREADY_REDEEMED',
      message: msg,
      ticket,
      show: serializeShowRow(show),
    };
  }

  if (!commitRedeem) {
    return {
      httpStatus: 200,
      ok: true,
      code: 'BEVERAGE_VALID',
      message: `Vé nước HỢP LỆ — Ghế ${row.seat_id} (${row.tier}) còn ${total - redeemed}/${total} đồ uống.`,
      ticket,
      show: serializeShowRow(show),
    };
  }

  const now = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  let changes = 0;
  try {
    const upd = db
      .prepare(`
        UPDATE tickets
        SET beverage_redeemed = beverage_redeemed + ?,
            beverage_redeemed_at = ?,
            beverage_redeemed_by = ?,
            beverage_redeemed_by_name = ?,
            beverage_station = ?,
            beverage_note = CASE WHEN ? != '' THEN ? ELSE beverage_note END
        WHERE ticket_code = ?
          AND status != 'cancelled'
          AND (beverage_redeemed + ?) <= COALESCE(NULLIF(beverage_total, 0), 1)
      `)
      .run(
        qty,
        now,
        staffUser?.id ?? null,
        staffUser?.full_name ?? 'Nhân viên Bar',
        stationName || 'Quầy Bar chính',
        String(note || '').trim(),
        String(note || '').trim().slice(0, 200),
        row.ticket_code,
        qty
      );
    changes = Number(upd.changes || 0);
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    return { httpStatus: 500, ok: false, code: 'SERVER_ERROR', message: err.message };
  }

  if (changes === 0) {
    const latest = db.prepare('SELECT * FROM tickets WHERE ticket_code = ?').get(row.ticket_code);
    return {
      httpStatus: 409,
      ok: false,
      code: 'BEVERAGE_ALREADY_REDEEMED',
      message: `Vé nước ghế ${row.seat_id} vừa được đổi tại quầy khác.`,
      ticket: serializeTicketRow(latest),
      show: serializeShowRow(show),
    };
  }

  const updatedRow = db.prepare('SELECT * FROM tickets WHERE ticket_code = ?').get(row.ticket_code);
  const updatedTicket = serializeTicketRow(updatedRow);
  const noteSuffix = note ? ` • Món: ${note}` : '';
  const successMsg = `Đổi đồ uống THÀNH CÔNG — Ghế ${updatedTicket.seatId} (${updatedTicket.tier}) • Còn ${updatedTicket.beverageRemaining}/${updatedTicket.beverageTotal}${noteSuffix}`;

  recordBeverageLog({
    ticketCode: updatedTicket.ticketCode,
    beverageCode: updatedTicket.beverageCode,
    orderCode: updatedTicket.orderCode,
    showId: updatedTicket.showId,
    seatId: updatedTicket.seatId,
    quantity: qty,
    result: 'success',
    message: successMsg,
    staffUser,
    stationName,
    note,
    scannedAt: now,
  });

  const stats = computeShowBeverageStats(updatedTicket.showId);
  broadcastEvent(
    {
      type: 'beverage_update',
      action: 'redeemed',
      showId: updatedTicket.showId,
      ticket: updatedTicket,
      stats,
    },
    'staff'
  );

  return {
    httpStatus: 200,
    ok: true,
    code: 'BEVERAGE_REDEEMED_SUCCESS',
    message: successMsg,
    ticket: updatedTicket,
    show: serializeShowRow(show),
    stats,
  };
}

function recordScanLog({
  ticketCode = null,
  orderCode = null,
  showId = null,
  seatId = null,
  result,
  message,
  staffUser,
  deviceId = 'web-counter',
  gateName = 'Cổng chính',
  scannedAt = null,
}) {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO checkin_logs (
      ticket_code, order_code, show_id, seat_id, result, message,
      staff_user_id, staff_name, device_id, gate_name, scanned_at, synced_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    ticketCode,
    orderCode,
    showId,
    seatId,
    result,
    message,
    staffUser?.id ?? null,
    staffUser?.full_name ?? 'Nhân viên',
    deviceId || 'web-counter',
    gateName || 'Cổng chính',
    scannedAt || now,
    now
  );
}

export function computeShowCheckinStats(showId) {
  const sold = db
    .prepare("SELECT COUNT(*) as c FROM tickets WHERE show_id = ? AND status != 'cancelled'")
    .get(showId).c;
  const checkedIn = db
    .prepare("SELECT COUNT(*) as c FROM tickets WHERE show_id = ? AND status = 'checked_in'")
    .get(showId).c;
  const byTier = db
    .prepare(`
      SELECT tier,
             COUNT(*) as sold,
             SUM(CASE WHEN status = 'checked_in' THEN 1 ELSE 0 END) as checkedIn
      FROM tickets
      WHERE show_id = ? AND status != 'cancelled'
      GROUP BY tier
    `)
    .all(showId);
  const recentLogs = db
    .prepare('SELECT * FROM checkin_logs WHERE show_id = ? ORDER BY id DESC LIMIT 30')
    .all(showId);

  return {
    showId,
    soldTickets: sold,
    checkedInTickets: checkedIn,
    pendingCheckin: Math.max(0, sold - checkedIn),
    checkinRatePct: sold > 0 ? Number(((checkedIn / sold) * 100).toFixed(1)) : 0,
    byTier,
    recentLogs,
  };
}

function sanitizeScannedAt(raw) {
  if (!raw) return new Date().toISOString();
  const ms = Date.parse(String(raw));
  const now = Date.now();
  // Reject invalid dates or timestamps more than 5 minutes in the future / > 30 days old
  if (!Number.isFinite(ms) || ms > now + 5 * 60_000 || ms < now - 30 * 86_400_000) {
    return new Date(now).toISOString();
  }
  return new Date(ms).toISOString();
}

/**
 * Core cryptographic verification + optional atomic check-in.
 */
function processTicketScan({
  qrRaw,
  ticketCodeInput,
  expectedShowId,
  commitCheckin,
  staffUser,
  deviceId,
  gateName,
  scannedAt,
  suppressBroadcast = false,
}) {
  const parsed = parseQrInput(qrRaw || ticketCodeInput);
  if (!parsed.ok) {
    if (commitCheckin) {
      recordScanLog({
        ticketCode: parsed.ticketCode || null,
        orderCode: parsed.orderCode || null,
        showId: expectedShowId || parsed.showId || null,
        seatId: parsed.seatId || null,
        result: parsed.reason || 'invalid_signature',
        message: parsed.error,
        staffUser,
        deviceId,
        gateName,
        scannedAt,
      });
    }
    return {
      httpStatus: 400,
      ok: false,
      code: parsed.reason === 'invalid_signature' ? 'INVALID_SIGNATURE' : 'MALFORMED_QR',
      message: parsed.error,
    };
  }

  const row = db
    .prepare('SELECT * FROM tickets WHERE ticket_code = ?')
    .get(parsed.ticketCode);
  if (!row) {
    if (commitCheckin) {
      recordScanLog({
        ticketCode: parsed.ticketCode,
        showId: expectedShowId || parsed.showId || null,
        result: 'not_found',
        message: `Không tìm thấy mã vé ${parsed.ticketCode} trên hệ thống.`,
        staffUser,
        deviceId,
        gateName,
        scannedAt,
      });
    }
    return {
      httpStatus: 404,
      ok: false,
      code: 'TICKET_NOT_FOUND',
      message: `Không tìm thấy mã vé ${parsed.ticketCode}.`,
    };
  }

  const order = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(row.order_code);
  const show = db.prepare('SELECT * FROM shows WHERE id = ?').get(row.show_id);
  const ticket = serializeTicketRow(row);

  // Verify embedded fields match DB record if signed QR was scanned
  if (parsed.mode === 'signed_qr' && (parsed.seatId !== row.seat_id || parsed.showId !== row.show_id)) {
    const msg = 'Dữ liệu QR không khớp với ghế/suất diễn trên hệ thống!';
    if (commitCheckin) {
      recordScanLog({
        ticketCode: row.ticket_code,
        orderCode: row.order_code,
        showId: row.show_id,
        seatId: row.seat_id,
        result: 'invalid_signature',
        message: msg,
        staffUser,
        deviceId,
        gateName,
        scannedAt,
      });
    }
    return { httpStatus: 400, ok: false, code: 'DATA_MISMATCH', message: msg, ticket };
  }

  if (expectedShowId && expectedShowId !== 'ALL' && row.show_id !== expectedShowId) {
    const msg = `Vé thuộc suất diễn khác: ${show?.title || row.show_id} (${show?.date_label || ''}).`;
    if (commitCheckin) {
      recordScanLog({
        ticketCode: row.ticket_code,
        orderCode: row.order_code,
        showId: row.show_id,
        seatId: row.seat_id,
        result: 'wrong_show',
        message: msg,
        staffUser,
        deviceId,
        gateName,
        scannedAt,
      });
    }
    return { httpStatus: 409, ok: false, code: 'WRONG_SHOW', message: msg, ticket, show: serializeShowRow(show) };
  }

  if (row.status === 'cancelled' || order?.payment_status === 'cancelled') {
    const msg = `Vé ${row.ticket_code} (ghế ${row.seat_id}) đã bị hủy.`;
    if (commitCheckin) {
      recordScanLog({
        ticketCode: row.ticket_code,
        orderCode: row.order_code,
        showId: row.show_id,
        seatId: row.seat_id,
        result: 'cancelled',
        message: msg,
        staffUser,
        deviceId,
        gateName,
        scannedAt,
      });
    }
    return { httpStatus: 409, ok: false, code: 'TICKET_CANCELLED', message: msg, ticket, show: serializeShowRow(show) };
  }

  if (order && order.payment_status !== 'paid') {
    const msg = `Đơn ${row.order_code} chưa hoàn tất thanh toán (${order.payment_status}).`;
    if (commitCheckin) {
      recordScanLog({
        ticketCode: row.ticket_code,
        orderCode: row.order_code,
        showId: row.show_id,
        seatId: row.seat_id,
        result: 'unpaid',
        message: msg,
        staffUser,
        deviceId,
        gateName,
        scannedAt,
      });
    }
    return { httpStatus: 402, ok: false, code: 'ORDER_UNPAID', message: msg, ticket, show: serializeShowRow(show) };
  }

  if (row.status === 'checked_in') {
    const msg = `Vé ${row.seat_id} ĐÃ VÀO CỬA lúc ${new Date(row.checked_in_at).toLocaleString('vi-VN')} bởi ${row.checked_in_by_name || 'nhân viên'} (${row.gate_name || 'Cổng chính'}).`;
    if (commitCheckin) {
      recordScanLog({
        ticketCode: row.ticket_code,
        orderCode: row.order_code,
        showId: row.show_id,
        seatId: row.seat_id,
        result: 'already_checked_in',
        message: msg,
        staffUser,
        deviceId,
        gateName,
        scannedAt,
      });
    }
    return {
      httpStatus: 409,
      ok: false,
      code: 'ALREADY_CHECKED_IN',
      message: msg,
      ticket,
      show: serializeShowRow(show),
    };
  }

  // Read-only verify preview
  if (!commitCheckin) {
    return {
      httpStatus: 200,
      ok: true,
      code: 'VALID',
      message: `Vé HỢP LỆ — Ghế ${row.seat_id} (${row.zone_label} • ${row.tier}) sẵn sàng vào cửa.`,
      ticket,
      show: serializeShowRow(show),
    };
  }

  // ATOMIC CHECK-IN (prevents 2 mobile devices scanning the same QR simultaneously in the same millisecond!)
  const checkTime = sanitizeScannedAt(scannedAt);
  db.exec('BEGIN IMMEDIATE');
  let changes = 0;
  try {
    const upd = db
      .prepare(`
        UPDATE tickets
        SET status = 'checked_in',
            checked_in_at = ?,
            checked_in_by = ?,
            checked_in_by_name = ?,
            checked_in_device = ?,
            gate_name = ?
        WHERE ticket_code = ? AND status = 'valid'
      `)
      .run(
        checkTime,
        staffUser?.id ?? null,
        staffUser?.full_name ?? 'Nhân viên',
        deviceId || 'web-counter',
        gateName || 'Cổng chính',
        row.ticket_code
      );
    changes = Number(upd.changes || 0);
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    return { httpStatus: 500, ok: false, code: 'SERVER_ERROR', message: err.message };
  }

  if (changes === 0) {
    const latest = db.prepare('SELECT * FROM tickets WHERE ticket_code = ?').get(row.ticket_code);
    return {
      httpStatus: 409,
      ok: false,
      code: 'ALREADY_CHECKED_IN',
      message: `Vé ${row.seat_id} vừa được quét vào cửa ở thiết bị khác.`,
      ticket: serializeTicketRow(latest),
      show: serializeShowRow(show),
    };
  }

  const updatedRow = db.prepare('SELECT * FROM tickets WHERE ticket_code = ?').get(row.ticket_code);
  const updatedTicket = serializeTicketRow(updatedRow);
  const successMsg = `Xác nhận vào cửa THÀNH CÔNG — Ghế ${updatedTicket.seatId} (${updatedTicket.zoneLabel} • ${updatedTicket.tier})`;

  recordScanLog({
    ticketCode: updatedTicket.ticketCode,
    orderCode: updatedTicket.orderCode,
    showId: updatedTicket.showId,
    seatId: updatedTicket.seatId,
    result: 'success',
    message: successMsg,
    staffUser,
    deviceId,
    gateName,
    scannedAt: checkTime,
  });

  const stats = computeShowCheckinStats(updatedTicket.showId);

  // REAL-TIME SYNC: Push to JWT-authenticated Staff Dashboards & Counters ONLY (audience='staff' — ZERO public PII leak!)
  if (!suppressBroadcast) {
    broadcastEvent(
      {
        type: 'checkin_update',
        action: 'checked_in',
        showId: updatedTicket.showId,
        ticket: updatedTicket,
        stats: {
          soldTickets: stats.soldTickets,
          checkedInTickets: stats.checkedInTickets,
          pendingCheckin: stats.pendingCheckin,
          checkinRatePct: stats.checkinRatePct,
        },
      },
      'staff'
    );
  }

  return {
    httpStatus: 200,
    ok: true,
    code: 'CHECKED_IN_SUCCESS',
    message: successMsg,
    ticket: updatedTicket,
    show: serializeShowRow(show),
    stats,
  };
}

export function createCheckinRouter() {
  const router = express.Router();

  // =========================================================================
  // 1. MOBILE APP API FOR DEV HUY (/api/mobile/*)
  // =========================================================================

  /** List shows with real-time sold & check-in counters for gate selector */
  router.get('/mobile/shows', requireAuth(CHECKIN_ROLES), (_req, res) => {
    const rows = db.prepare('SELECT * FROM shows ORDER BY created_at ASC').all();
    const shows = rows.map((row) => {
      const stats = computeShowCheckinStats(row.id);
      return {
        ...serializeShowRow(row),
        soldTickets: stats.soldTickets,
        checkedInTickets: stats.checkedInTickets,
        pendingCheckin: stats.pendingCheckin,
        checkinRatePct: stats.checkinRatePct,
      };
    });
    res.json({ ok: true, shows });
  });

  /** Read-only QR verification (does NOT mark ticket as used) */
  router.post('/mobile/tickets/verify', requireAuth(CHECKIN_ROLES), (req, res) => {
    const { qrRaw, ticketCode, showId } = req.body || {};
    const out = processTicketScan({
      qrRaw,
      ticketCodeInput: ticketCode,
      expectedShowId: showId,
      commitCheckin: false,
      staffUser: req.user,
    });
    res.status(out.httpStatus).json(out);
  });

  /** Atomic 1-step QR scan & check-in -> immediately syncs Dashboard & Counter over WebSocket */
  router.post('/mobile/tickets/checkin', requireAuth(CHECKIN_ROLES), (req, res) => {
    const { qrRaw, ticketCode, showId, deviceId, gateName, scannedAt } = req.body || {};
    const out = processTicketScan({
      qrRaw,
      ticketCodeInput: ticketCode,
      expectedShowId: showId,
      commitCheckin: true,
      staffUser: req.user,
      deviceId: deviceId || 'mobile-app-huy',
      gateName: gateName || 'Cổng Mobile',
      scannedAt: scannedAt || null,
    });
    res.status(out.httpStatus).json(out);
  });

  /** Offline Batch Sync endpoint for Huy's Mobile App (capped at 200 scans, 1 consolidated WS broadcast -> zero WS storm!) */
  router.post('/mobile/tickets/checkin/batch', requireAuth(CHECKIN_ROLES), (req, res) => {
    const { scans, deviceId, gateName } = req.body || {};
    if (!Array.isArray(scans) || scans.length === 0) {
      return res.status(400).json({ ok: false, error: 'Danh sách scans trống.' });
    }
    if (scans.length > 200) {
      return res.status(400).json({ ok: false, error: 'Mỗi lượt đồng bộ batch tối đa 200 vé.' });
    }

    const touchedShows = new Set();
    const results = scans.map((item, index) => {
      const r = processTicketScan({
        qrRaw: item.qrRaw,
        ticketCodeInput: item.ticketCode,
        expectedShowId: item.showId,
        commitCheckin: true,
        staffUser: req.user,
        deviceId: item.deviceId || deviceId || 'mobile-app-huy-offline',
        gateName: item.gateName || gateName || 'Cổng Mobile',
        scannedAt: item.scannedAt || null,
        suppressBroadcast: true,
      });
      if (r.ok && r.ticket?.showId) touchedShows.add(r.ticket.showId);
      return {
        index,
        clientScanId: item.clientScanId || null,
        ok: r.ok,
        code: r.code,
        message: r.message,
        ticketCode: r.ticket?.ticketCode || item.ticketCode || null,
        seatId: r.ticket?.seatId || null,
      };
    });

    // Emit ONE consolidated WebSocket update per affected show (eliminates N-request dashboard storms!)
    for (const sid of touchedShows) {
      const stats = computeShowCheckinStats(sid);
      broadcastEvent(
        {
          type: 'checkin_update',
          action: 'batch_synced',
          showId: sid,
          syncedCount: results.filter((r) => r.ok).length,
          stats: {
            soldTickets: stats.soldTickets,
            checkedInTickets: stats.checkedInTickets,
            pendingCheckin: stats.pendingCheckin,
            checkinRatePct: stats.checkinRatePct,
          },
        },
        'staff'
      );
    }

    const syncedCount = results.filter((r) => r.ok).length;
    res.json({
      ok: true,
      total: results.length,
      syncedCount,
      conflictCount: results.length - syncedCount,
      results,
    });
  });

  /** Download compact ticket manifest for Huy's app offline cache mode */
  router.get('/mobile/shows/:showId/manifest', requireAuth(CHECKIN_ROLES), (req, res) => {
    const { showId } = req.params;
    const rows = db
      .prepare(`
        SELECT ticket_code, order_code, seat_id, zone_label, tier, customer_name, customer_phone,
               qr_signature, status, checked_in_at
        FROM tickets
        WHERE show_id = ? AND status != 'cancelled'
      `)
      .all(showId);
    res.json({
      ok: true,
      showId,
      generatedAt: new Date().toISOString(),
      totalTickets: rows.length,
      tickets: rows.map((r) => ({
        ticketCode: r.ticket_code,
        orderCode: r.order_code,
        seatId: r.seat_id,
        zoneLabel: r.zone_label,
        tier: r.tier,
        customerName: r.customer_name,
        customerPhone: r.customer_phone,
        sig: r.qr_signature,
        status: r.status,
        checkedInAt: r.checked_in_at,
      })),
    });
  });

  /** Live check-in counters for a show */
  router.get('/mobile/shows/:showId/stats', requireAuth(CHECKIN_ROLES), (req, res) => {
    res.json({ ok: true, ...computeShowCheckinStats(req.params.showId) });
  });

  // =========================================================================
  // 2. WEB COUNTER ADMIN CHECK-IN ENDPOINTS (/api/checkin/*)
  // =========================================================================
  router.get('/checkin/search', requireAuth(CHECKIN_ROLES), (req, res) => {
    const q = String(req.query.q || '').trim();
    const showId = String(req.query.showId || 'ALL');
    const like = `%${q}%`;

    const where = [];
    const params = [];
    if (showId && showId !== 'ALL') {
      where.push('t.show_id = ?');
      params.push(showId);
    }
    if (q) {
      where.push(
        '(t.ticket_code LIKE ? OR t.beverage_code LIKE ? OR t.order_code LIKE ? OR t.seat_id LIKE ? OR t.customer_name LIKE ? OR t.customer_phone LIKE ?)'
      );
      params.push(like, like, like, like, like, like);
    }

    const sql = `
      SELECT t.*, o.payment_status, s.title as show_title, s.date_label as show_date_label
      FROM tickets t
      LEFT JOIN orders o ON o.order_code = t.order_code
      LEFT JOIN shows s ON s.id = t.show_id
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY t.created_at DESC
      LIMIT 120
    `;
    const rows = db.prepare(sql).all(...params);
    res.json({
      ok: true,
      tickets: rows.map((r) => ({
        ...serializeTicketRow(r),
        paymentStatus: r.payment_status,
        showTitle: r.show_title,
        showDateLabel: r.show_date_label,
      })),
    });
  });

  router.post('/checkin/scan', requireAuth(CHECKIN_ROLES), (req, res) => {
    const { qrRaw, ticketCode, showId, gateName, commit = true } = req.body || {};
    const parsedCheck = parseQrInput(qrRaw || ticketCode);
    if (parsedCheck.ok && parsedCheck.isBeverage) {
      return res.status(409).json({
        ok: false,
        code: 'BEVERAGE_CODE_AT_GATE',
        message: `Đây là mã VÉ NƯỚC (${parsedCheck.beverageCode}) — vui lòng chuyển sang tab "Quầy Bar — Vé Nước" để quét đổi đồ uống!`,
      });
    }
    const out = processTicketScan({
      qrRaw,
      ticketCodeInput: ticketCode,
      expectedShowId: showId,
      commitCheckin: Boolean(commit),
      staffUser: req.user,
      deviceId: 'web-admin-counter',
      gateName: gateName || 'Quầy soát vé Web',
    });
    res.status(out.httpStatus).json(out);
  });

  // =========================================================================
  // 3. BEVERAGE BARCODE MANAGEMENT ENDPOINTS (/api/checkin/beverage/* & /api/mobile/tickets/beverage/*)
  // =========================================================================
  router.post('/checkin/beverage/scan', requireAuth(CHECKIN_ROLES), (req, res) => {
    const { barcodeRaw, ticketCode, showId, stationName, quantity = 1, note = '', commit = true } = req.body || {};
    const out = processBeverageScan({
      barcodeRaw,
      ticketCodeInput: ticketCode,
      expectedShowId: showId,
      quantity,
      commitRedeem: Boolean(commit),
      staffUser: req.user,
      stationName: stationName || 'Quầy Bar chính',
      note,
    });
    res.status(out.httpStatus).json(out);
  });

  router.post('/mobile/tickets/beverage/redeem', requireAuth(CHECKIN_ROLES), (req, res) => {
    const { barcodeRaw, ticketCode, showId, stationName, quantity = 1, note = '' } = req.body || {};
    const out = processBeverageScan({
      barcodeRaw,
      ticketCodeInput: ticketCode,
      expectedShowId: showId,
      quantity,
      commitRedeem: true,
      staffUser: req.user,
      stationName: stationName || 'Quầy Bar Mobile',
      note,
    });
    res.status(out.httpStatus).json(out);
  });

  router.post('/checkin/beverage/undo/:ticketCode', requireAuth(['admin']), (req, res) => {
    const rawCode = String(req.params.ticketCode || '').trim().toUpperCase();
    const row =
      db.prepare('SELECT * FROM tickets WHERE ticket_code = ? OR beverage_code = ?').get(rawCode, rawCode);
    if (!row) return res.status(404).json({ ok: false, error: 'Không tìm thấy vé.' });
    if (Number(row.beverage_redeemed || 0) <= 0) {
      return res.status(409).json({ ok: false, error: 'Vé nước này chưa được đổi.' });
    }
    db.prepare(`
      UPDATE tickets
      SET beverage_redeemed = 0,
          beverage_redeemed_at = NULL,
          beverage_redeemed_by = NULL,
          beverage_redeemed_by_name = NULL,
          beverage_station = NULL,
          beverage_note = ''
      WHERE ticket_code = ?
    `).run(row.ticket_code);

    const beverageCode = getTicketBeverageCode(row.ticket_code, row.beverage_code);
    recordBeverageLog({
      ticketCode: row.ticket_code,
      beverageCode,
      orderCode: row.order_code,
      showId: row.show_id,
      seatId: row.seat_id,
      quantity: 1,
      result: 'undone',
      message: `Admin hoàn tác trạng thái đổi nước ghế ${row.seat_id}`,
      staffUser: req.user,
      stationName: 'Admin Undo',
    });

    const stats = computeShowBeverageStats(row.show_id);
    broadcastEvent(
      {
        type: 'beverage_update',
        action: 'undone',
        showId: row.show_id,
        ticketCode: row.ticket_code,
        stats,
      },
      'staff'
    );
    res.json({ ok: true, stats });
  });

  router.get('/checkin/beverage/stats', requireAuth(CHECKIN_ROLES), (req, res) => {
    const showId = String(req.query.showId || 'ALL');
    res.json({ ok: true, ...computeShowBeverageStats(showId) });
  });

  router.get('/checkin/beverage/logs', requireAuth(CHECKIN_ROLES), (req, res) => {
    const showId = String(req.query.showId || 'ALL');
    const rows =
      showId && showId !== 'ALL'
        ? db.prepare('SELECT * FROM beverage_logs WHERE show_id = ? ORDER BY id DESC LIMIT 100').all(showId)
        : db.prepare('SELECT * FROM beverage_logs ORDER BY id DESC LIMIT 100').all();
    res.json({ ok: true, logs: rows });
  });

  router.post('/checkin/undo/:ticketCode', requireAuth(['admin']), (req, res) => {
    const code = String(req.params.ticketCode || '').trim();
    const row = db.prepare('SELECT * FROM tickets WHERE ticket_code = ?').get(code);
    if (!row) return res.status(404).json({ ok: false, error: 'Không tìm thấy vé.' });
    if (row.status !== 'checked_in') {
      return res.status(409).json({
        ok: false,
        error: `Chỉ có thể hoàn tác cho vé đang ở trạng thái đã vào cửa (hiện tại: ${row.status}).`,
      });
    }
    db.prepare(`
      UPDATE tickets
      SET status = 'valid', checked_in_at = NULL, checked_in_by = NULL,
          checked_in_by_name = NULL, checked_in_device = NULL, gate_name = NULL
      WHERE ticket_code = ? AND status = 'checked_in'
    `).run(code);

    recordScanLog({
      ticketCode: row.ticket_code,
      orderCode: row.order_code,
      showId: row.show_id,
      seatId: row.seat_id,
      result: 'undone',
      message: `Admin hoàn tác trạng thái vào cửa ghế ${row.seat_id}`,
      staffUser: req.user,
      deviceId: 'web-admin-counter',
      gateName: 'Admin Undo',
    });

    const stats = computeShowCheckinStats(row.show_id);
    broadcastEvent(
      {
        type: 'checkin_update',
        action: 'undone',
        showId: row.show_id,
        ticketCode: code,
        stats,
      },
      'staff'
    );
    res.json({ ok: true, stats });
  });

  router.get('/checkin/logs', requireAuth(CHECKIN_ROLES), (req, res) => {
    const showId = String(req.query.showId || 'ALL');
    const rows =
      showId && showId !== 'ALL'
        ? db.prepare('SELECT * FROM checkin_logs WHERE show_id = ? ORDER BY id DESC LIMIT 100').all(showId)
        : db.prepare('SELECT * FROM checkin_logs ORDER BY id DESC LIMIT 100').all();
    res.json({ ok: true, logs: rows });
  });

  return router;
}
