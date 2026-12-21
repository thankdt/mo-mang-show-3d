/**
 * Automated E-Ticket Delivery Engine (Requirement 08):
 * 1. Gmail SMTP via Nodemailer (Google App Password) — Luxury HTML email with inline CID QR PNG per seat!
 * 2. Zalo OA (ZNS Template API) — Sends structured ticket confirmation directly to customer's Zalo phone!
 *
 * Full audit logs persisted in `notification_logs` with 1-click Admin resend capability.
 */
import nodemailer from 'nodemailer';
import { db, getSetting, setSetting } from './db.mjs';
import { renderQrPngBuffer, serializeTicketRow } from './qrTickets.mjs';
import { getTicketBeverageCode, renderCode128SvgBuffer } from './code128.mjs';
import { escapeHtml } from './security.mjs';

export function getNotificationConfig() {
  const gmailUser = getSetting('GMAIL_USER', '');
  const gmailAppPassword = getSetting('GMAIL_APP_PASSWORD', '');
  const gmailFromName = getSetting('GMAIL_FROM_NAME', 'Mơ Màng Show Tam Đảo');
  const zaloAccessToken = getSetting('ZALO_OA_ACCESS_TOKEN', '');
  const zaloRefreshToken = getSetting('ZALO_OA_REFRESH_TOKEN', '');
  const zaloAppId = getSetting('ZALO_APP_ID', '');
  const zaloAppSecret = getSetting('ZALO_APP_SECRET', '');
  const zaloTemplateId = getSetting('ZALO_ZNS_TEMPLATE_ID', '');
  const zaloMode = getSetting('ZALO_ZNS_MODE', 'development');
  const publicBaseUrl = getSetting('PUBLIC_BASE_URL', 'http://127.0.0.1:5173');

  return {
    gmailConfigured: Boolean(gmailUser && gmailAppPassword),
    gmailUser,
    gmailAppPassword,
    gmailFromName,
    zaloConfigured: Boolean(zaloAccessToken && zaloTemplateId),
    zaloAccessToken,
    zaloRefreshToken,
    zaloAppId,
    zaloAppSecret,
    zaloTemplateId,
    zaloMode,
    publicBaseUrl,
  };
}

/** Auto-refresh expired Zalo OA access_token (25h TTL) using OAuth v4 refresh_token & persist to DB! */
async function refreshZaloOAAccessToken(cfg) {
  if (!cfg.zaloRefreshToken || !cfg.zaloAppId || !cfg.zaloAppSecret) {
    return null;
  }
  try {
    const body = new URLSearchParams({
      refresh_token: cfg.zaloRefreshToken,
      app_id: cfg.zaloAppId,
      grant_type: 'refresh_token',
    });
    const resp = await fetch('https://oauth.zaloapp.com/v4/oa/access_token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        secret_key: cfg.zaloAppSecret,
      },
      body: body.toString(),
    });
    const json = await resp.json();
    if (resp.ok && json?.access_token) {
      setSetting('ZALO_OA_ACCESS_TOKEN', json.access_token);
      if (json.refresh_token) {
        setSetting('ZALO_OA_REFRESH_TOKEN', json.refresh_token);
      }
      return json.access_token;
    }
    console.warn('[Zalo OA] Token refresh failed:', json);
    return null;
  } catch (err) {
    console.warn('[Zalo OA] Token refresh network error:', err.message);
    return null;
  }
}

/** Normalize Vietnamese mobile number (0912345678 -> 84912345678) required by Zalo ZNS */
export function normalizeVietnamPhoneForZalo(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('84')) return digits;
  if (digits.startsWith('0')) return `84${digits.slice(1)}`;
  return `84${digits}`;
}

function logNotification({ orderCode, channel, recipient, status, providerResponse, errorMessage, payloadPreview }) {
  const now = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO notification_logs (order_code, channel, recipient, status, provider_response, error_message, payload_preview, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      orderCode,
      channel,
      recipient || '',
      status,
      String(providerResponse || '').slice(0, 1200),
      String(errorMessage || '').slice(0, 800),
      String(payloadPreview || '').slice(0, 2000),
      now
    );
  return {
    id: Number(res.lastInsertRowid),
    orderCode,
    channel,
    recipient,
    status,
    providerResponse,
    errorMessage,
    payloadPreview,
    createdAt: now,
  };
}

function formatVnd(n) {
  return `${Math.round(Number(n || 0)).toLocaleString('vi-VN')}đ`;
}

async function sendGmailTickets({ order, show, tickets, cfg }) {
  const recipient = String(order.customer_email || '').trim();
  if (!recipient) {
    return logNotification({
      orderCode: order.order_code,
      channel: 'gmail',
      recipient: '(không có email)',
      status: 'failed',
      errorMessage: 'Khách hàng chưa cung cấp địa chỉ email.',
    });
  }

  const subject = `[Mơ Màng Show] Vé điện tử QR (${tickets.length} vé) — ${show?.title || order.show_id} • Mã đơn ${order.order_code}`;
  const seatSummary = tickets.map((t) => `${t.seatId} (${t.tier})`).join(', ');
  const tokenParam = order.view_token ? `&token=${encodeURIComponent(order.view_token)}` : '';
  const ticketUrl = `${cfg.publicBaseUrl}/?ticketOrder=${encodeURIComponent(order.order_code)}${tokenParam}`;

  // Render individual QR PNG attachments (1 unique QR image per seat!)
  const attachments = [];
  const ticketCardsHtml = [];

  for (let i = 0; i < tickets.length; i++) {
    const t = tickets[i];
    const cid = `ticket_qr_${i}@momangshow.vn`;
    const entryBarCid = `ticket_bar_${i}@momangshow.vn`;
    const drinkBarCid = `drink_bar_${i}@momangshow.vn`;
    const beverageCode = getTicketBeverageCode(t.ticketCode, t.beverageCode);
    const pngBuf = await renderQrPngBuffer(t.qrPayload);
    const entryBarSvgBuf = renderCode128SvgBuffer(t.ticketCode, { barHeight: 52, fgColor: '#0F172A' });
    const drinkBarSvgBuf = renderCode128SvgBuffer(beverageCode, { barHeight: 52, fgColor: '#78350F' });
    attachments.push(
      {
        filename: `${t.ticketCode}-${t.seatId}.png`,
        content: pngBuf,
        cid,
        contentType: 'image/png',
      },
      {
        filename: `${t.ticketCode}-barcode.svg`,
        content: entryBarSvgBuf,
        cid: entryBarCid,
        contentType: 'image/svg+xml',
      },
      {
        filename: `${beverageCode}-drink-barcode.svg`,
        content: drinkBarSvgBuf,
        cid: drinkBarCid,
        contentType: 'image/svg+xml',
      }
    );

    const [rowPart, seatPart] = String(t.seatId || '').includes('-')
      ? String(t.seatId).split('-')
      : [t.seatId, '—'];

    ticketCardsHtml.push(`
      <div style="background:#FFFFFF;color:#0F172A;border:2px solid #EA580C;border-radius:16px;overflow:hidden;margin:16px 0;">
        <div style="background:#FFF7ED;padding:14px 18px;border-bottom:1.5px dashed #FDBA74;">
          <div style="font-size:11px;letter-spacing:1.8px;color:#EA580C;text-transform:uppercase;font-weight:800;">MƠ MÀNG SHOW TAM ĐẢO • VÉ ĐIỆN TỬ</div>
          <div style="font-size:16px;font-weight:800;color:#0F172A;margin-top:4px;">${escapeHtml(show?.title || order.show_id)}</div>
          <div style="font-size:12px;color:#334155;margin-top:2px;">${escapeHtml(show?.venue || 'Mơ Màng Coffee & Show — Tam Đảo')}</div>
          <div style="font-size:12px;color:#C2410C;font-weight:700;margin-top:2px;">${escapeHtml(show?.time_label || '')}, ${escapeHtml(show?.date_label || '')}</div>
        </div>
        <div style="padding:16px 18px;text-align:center;">
          <div style="display:inline-block;background:#FFFFFF;border:1px solid #E2E8F0;padding:8px;border-radius:10px;">
            <img src="cid:${cid}" alt="QR ${t.ticketCode}" width="160" height="160" style="display:block;" />
          </div>
          <div style="font-size:13px;color:#0F172A;margin-top:10px;line-height:1.7;">
            <b>Loại vé:</b> ${escapeHtml(t.tier)} &nbsp;|&nbsp; <b>Khu vực:</b> ${escapeHtml(t.zoneLabel)}<br/>
            <b>Hàng:</b> ${escapeHtml(rowPart)} &nbsp;|&nbsp; <b>Ghế:</b> ${escapeHtml(seatPart)} &nbsp;|&nbsp; <b>Đơn:</b> ${escapeHtml(order.order_code)}
          </div>
          <div style="margin-top:12px;padding-top:10px;border-top:1px dashed #E2E8F0;">
            <div style="font-size:10px;font-weight:700;color:#64748B;letter-spacing:1px;text-transform:uppercase;margin-bottom:4px;">MÃ VẠCH SOÁT VÉ VÀO CỬA (CODE 128)</div>
            <img src="cid:${entryBarCid}" alt="Barcode ${t.ticketCode}" style="max-width:100%;height:66px;" />
          </div>
        </div>
        <div style="background:#FFFBEB;border-top:2px dashed #D97706;padding:12px 18px;text-align:center;">
          <div style="font-size:12px;font-weight:800;color:#92400E;">☕ VÉ ĐỒ UỐNG MIỄN PHÍ — QUÉT BARCODE TẠI QUẦY BAR</div>
          <div style="font-size:11px;color:#78350F;margin:3px 0 8px;">Áp dụng 01 đồ uống tự chọn • Ghế ${escapeHtml(t.seatId)} • Mã: <b>${escapeHtml(beverageCode)}</b></div>
          <img src="cid:${drinkBarCid}" alt="Barcode Vé Nước ${beverageCode}" style="max-width:100%;height:66px;" />
        </div>
      </div>
    `);
  }

  const html = `
    <div style="font-family:Arial,sans-serif;background:#070B12;color:#F5F5F5;padding:24px;max-width:620px;margin:0 auto;border-radius:16px;">
      <div style="text-align:center;border-bottom:1px solid rgba(232,185,81,0.3);padding-bottom:16px;">
        <div style="font-size:11px;letter-spacing:3px;color:#E8B951;text-transform:uppercase;">MƠ MÀNG COFFEE &amp; SHOW — TAM ĐẢO</div>
        <h1 style="margin:8px 0 4px;font-size:22px;color:#F9DE91;">Xác Nhận Vé Điện Tử Thành Công</h1>
        <div style="font-size:13px;color:#CBD5E1;">Mã đơn: <b>${order.order_code}</b> • Đã thanh toán: <b>${formatVnd(order.total)}</b></div>
      </div>

      <div style="margin:16px 0;padding:14px;background:#101929;border-radius:12px;font-size:13px;line-height:1.6;">
        <div><b>Chương trình:</b> ${escapeHtml(show?.title || order.show_id)}</div>
        <div><b>Thời gian:</b> ${escapeHtml(show?.date_label || '')} • ${escapeHtml(show?.time_label || '')}</div>
        <div><b>Địa điểm:</b> ${escapeHtml(show?.venue || 'Mơ Màng Coffee & Show — Tam Đảo')}</div>
        <div><b>Khách hàng:</b> ${escapeHtml(order.customer_name)} • ${escapeHtml(order.customer_phone)}</div>
        <div><b>Danh sách ghế (${tickets.length}):</b> ${escapeHtml(seatSummary)}</div>
      </div>

      ${ticketCardsHtml.join('\n')}

      <div style="text-align:center;margin-top:18px;font-size:12px;color:#94A3B8;">
        Mỗi ghế có 01 mã QR độc lập — có thể chia sẻ riêng từng mã vé cho người đi cùng.<br/>
        Hotline hỗ trợ: ${show?.hotline || '092 900 9999 - 096 331 0889'}<br/>
        <a href="${ticketUrl}" style="color:#F9DE91;">Xem lại đơn vé trực tuyến</a>
      </div>
    </div>
  `;

  const preview = JSON.stringify({
    to: recipient,
    subject,
    ticketCount: tickets.length,
    ticketCodes: tickets.map((t) => `${t.seatId}:${t.ticketCode}`),
  });

  if (!cfg.gmailConfigured) {
    return logNotification({
      orderCode: order.order_code,
      channel: 'gmail',
      recipient,
      status: 'simulated',
      providerResponse: 'Chế độ Demo (chưa điền GMAIL_USER / GMAIL_APP_PASSWORD trong Cài đặt hoặc .env)',
      payloadPreview: preview,
    });
  }

  try {
    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: {
        user: cfg.gmailUser,
        pass: cfg.gmailAppPassword,
      },
    });

    const info = await transporter.sendMail({
      from: `"${cfg.gmailFromName}" <${cfg.gmailUser}>`,
      to: recipient,
      subject,
      html,
      attachments,
    });

    return logNotification({
      orderCode: order.order_code,
      channel: 'gmail',
      recipient,
      status: 'sent',
      providerResponse: `messageId=${info.messageId}`,
      payloadPreview: preview,
    });
  } catch (err) {
    return logNotification({
      orderCode: order.order_code,
      channel: 'gmail',
      recipient,
      status: 'failed',
      errorMessage: err.message || 'Lỗi gửi Gmail SMTP',
      payloadPreview: preview,
    });
  }
}

async function sendZaloOATickets({ order, show, tickets, cfg }) {
  const zaloPhone = normalizeVietnamPhoneForZalo(order.customer_phone);
  if (!zaloPhone) {
    return logNotification({
      orderCode: order.order_code,
      channel: 'zalo_oa',
      recipient: '(không có SĐT)',
      status: 'failed',
      errorMessage: 'Khách hàng chưa cung cấp số điện thoại.',
    });
  }

  const znsPayload = {
    phone: zaloPhone,
    template_id: cfg.zaloTemplateId || 'ZNS_TEMPLATE_ID_PENDING',
    template_data: {
      customer_name: order.customer_name,
      order_code: order.order_code,
      show_name: (show?.title || order.show_id).slice(0, 100),
      show_date: `${show?.date_label || ''} ${show?.time_label || ''}`.trim(),
      seat_list: tickets.map((t) => `${t.seatId} (${t.zoneLabel})`).join(', ').slice(0, 100),
      ticket_codes: tickets.map((t) => t.ticketCode).join(', ').slice(0, 100),
      ticket_count: tickets.length,
      total_amount: formatVnd(order.total),
      ticket_url: `${cfg.publicBaseUrl}/?ticketOrder=${encodeURIComponent(order.order_code)}${
        order.view_token ? `&token=${encodeURIComponent(order.view_token)}` : ''
      }`,
    },
    tracking_id: order.order_code,
    ...(cfg.zaloMode === 'development' ? { mode: 'development' } : {}),
  };

  const preview = JSON.stringify(znsPayload);

  if (!cfg.zaloConfigured) {
    return logNotification({
      orderCode: order.order_code,
      channel: 'zalo_oa',
      recipient: zaloPhone,
      status: 'simulated',
      providerResponse: 'Chế độ Demo (chưa điền ZALO_OA_ACCESS_TOKEN / ZALO_ZNS_TEMPLATE_ID trong Cài đặt hoặc .env)',
      payloadPreview: preview,
    });
  }

  try {
    const callZns = async (accessToken) => {
      const resp = await fetch('https://business.openapi.zalo.me/message/template', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          access_token: accessToken,
        },
        body: JSON.stringify(znsPayload),
      });
      const json = await resp.json();
      return { resp, json };
    };

    let { resp, json } = await callZns(cfg.zaloAccessToken);
    // Error -216 (Access token expired after 25h) -> auto-refresh & retry once!
    if (json?.error === -216) {
      const refreshedToken = await refreshZaloOAAccessToken(cfg);
      if (refreshedToken) {
        ({ resp, json } = await callZns(refreshedToken));
      }
    }
    if (resp.ok && json?.error === 0) {
      return logNotification({
        orderCode: order.order_code,
        channel: 'zalo_oa',
        recipient: zaloPhone,
        status: 'sent',
        providerResponse: JSON.stringify(json),
        payloadPreview: preview,
      });
    }
    return logNotification({
      orderCode: order.order_code,
      channel: 'zalo_oa',
      recipient: zaloPhone,
      status: 'failed',
      providerResponse: JSON.stringify(json),
      errorMessage: json?.message || `Zalo OA HTTP ${resp.status}`,
      payloadPreview: preview,
    });
  } catch (err) {
    return logNotification({
      orderCode: order.order_code,
      channel: 'zalo_oa',
      recipient: zaloPhone,
      status: 'failed',
      errorMessage: err.message || 'Lỗi kết nối Zalo OA ZNS API',
      payloadPreview: preview,
    });
  }
}

/**
 * Sends automated e-tickets via BOTH Gmail & Zalo OA (or one chosen channel on manual resend).
 */
export async function sendOrderNotifications(orderCode, onlyChannel = null) {
  const order = db.prepare('SELECT * FROM orders WHERE order_code = ?').get(orderCode);
  if (!order) return [];
  const show = db.prepare('SELECT * FROM shows WHERE id = ?').get(order.show_id);
  const tickets = db
    .prepare('SELECT * FROM tickets WHERE order_code = ? AND status != ? ORDER BY seat_id ASC')
    .all(orderCode, 'cancelled')
    .map(serializeTicketRow);

  if (tickets.length === 0) return [];
  const cfg = getNotificationConfig();
  const results = [];

  if (!onlyChannel || onlyChannel === 'gmail') {
    results.push(await sendGmailTickets({ order, show, tickets, cfg }));
  }
  if (!onlyChannel || onlyChannel === 'zalo_oa') {
    results.push(await sendZaloOATickets({ order, show, tickets, cfg }));
  }
  return results;
}
