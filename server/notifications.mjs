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
    const pngBuf = await renderQrPngBuffer(t.qrPayload);
    attachments.push({
      filename: `${t.ticketCode}-${t.seatId}.png`,
      content: pngBuf,
      cid,
      contentType: 'image/png',
    });

    ticketCardsHtml.push(`
      <div style="background:#0E1624;border:1px solid #C9922A;border-radius:14px;padding:18px;margin:14px 0;text-align:center;">
        <div style="font-size:11px;letter-spacing:2px;color:#E8B951;text-transform:uppercase;font-weight:700;">
          VÉ ĐIỆN TỬ RIÊNG • GHẾ ${t.seatId}
        </div>
        <div style="font-size:20px;font-weight:700;color:#FFFFFF;margin:6px 0 2px;">
          Khu ${t.zoneLabel} — Ghế ${t.seatId}
        </div>
        <div style="font-size:12px;color:#F9DE91;margin-bottom:12px;">
          Hạng ${t.tier} • ${formatVnd(t.price)} • Mã vé: <b>${t.ticketCode}</b>
        </div>
        <div style="display:inline-block;background:#FFFFFF;padding:10px;border-radius:10px;">
          <img src="cid:${cid}" alt="QR ${t.ticketCode}" width="190" height="190" style="display:block;" />
        </div>
        <div style="font-size:11px;color:#94A3B8;margin-top:10px;">
          Xuất trình mã QR này cho nhân viên soát vé tại cổng Mơ Màng Show Tam Đảo (18:00 – 20:00)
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
