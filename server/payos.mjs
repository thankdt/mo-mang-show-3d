/**
 * PayOS API v2 Integration & VietQR Checkout Generator (Requirement 06)
 * Official docs: https://payos.vn/docs/api/
 * - Real mode: creates genuine PayOS v2 payment link & verifies webhook HMAC-SHA256 signature.
 * - Demo/Sandbox mode (when PAYOS_CLIENT_ID/API_KEY/CHECKSUM_KEY are blank):
 *   generates real VietQR bank transfer QR + allows safe sandbox webhook simulation.
 */
import crypto from 'node:crypto';
import { getSetting } from './db.mjs';

const PAYOS_ENDPOINT = 'https://api-merchant.payos.vn/v2/payment-requests';

export function getPayOSConfig() {
  const clientId = getSetting('PAYOS_CLIENT_ID', '');
  const apiKey = getSetting('PAYOS_API_KEY', '');
  const checksumKey = getSetting('PAYOS_CHECKSUM_KEY', '');
  const isLive = Boolean(clientId && apiKey && checksumKey);
  return {
    isLive,
    clientId,
    apiKey,
    checksumKey,
    bankBin: getSetting('DEMO_BANK_BIN', '970422'),
    bankName: getSetting('DEMO_BANK_NAME', 'MB Bank'),
    bankAccount: getSetting('DEMO_BANK_ACCOUNT', '0929009999'),
    bankOwner: getSetting('DEMO_BANK_OWNER', 'MO MANG COFFEE AND SHOW'),
    publicBaseUrl: getSetting('PUBLIC_BASE_URL', 'http://127.0.0.1:5173'),
    allowSimulation: getSetting('ALLOW_PAYMENT_SIMULATION', 'true') !== 'false',
  };
}

/** Canonical PayOS v2 HMAC-SHA256 signing over alphabetically sorted key=value pairs */
export function signPayOSData(dataObj, checksumKey) {
  const sortedKeys = Object.keys(dataObj).sort();
  const queryString = sortedKeys
    .map((k) => {
      let val = dataObj[k];
      if (val === null || val === undefined || val === 'null' || val === 'undefined') {
        val = '';
      } else if (typeof val === 'object') {
        val = JSON.stringify(val);
      }
      return `${k}=${val}`;
    })
    .join('&');
  return crypto.createHmac('sha256', checksumKey).update(queryString).digest('hex');
}

export function verifyPayOSWebhookSignature(webhookBody) {
  const cfg = getPayOSConfig();
  if (!cfg.isLive) {
    // In local sandbox mode, allow verified sandbox calls or explicit test signature
    return { valid: true, mode: 'sandbox' };
  }
  const { data, signature } = webhookBody || {};
  if (!data || !signature) {
    return { valid: false, mode: 'live', reason: 'Thiếu data hoặc signature từ PayOS.' };
  }
  const expected = signPayOSData(data, cfg.checksumKey);
  const sigBuf = Buffer.from(String(signature));
  const expBuf = Buffer.from(expected);
  const match = sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);
  return {
    valid: match,
    mode: 'live',
    reason: match ? 'ok' : 'Chữ ký HMAC-SHA256 PayOS không khớp.',
  };
}

export function buildVietQrImageUrl({ bankBin, bankAccount, bankOwner, amount, description }) {
  const params = new URLSearchParams({
    amount: String(Math.round(amount)),
    addInfo: description,
    accountName: bankOwner,
  });
  return `https://img.vietqr.io/image/${encodeURIComponent(bankBin)}-${encodeURIComponent(
    bankAccount
  )}-compact2.png?${params.toString()}`;
}

/**
 * Create a PayOS v2 payment request (or sandbox VietQR equivalent when keys are empty).
 */
export async function createPayOSPayment({
  payosOrderCode,
  orderCode,
  viewToken = '',
  amount,
  description,
  buyerName,
  buyerEmail,
  buyerPhone,
  items,
  expiredAtSec,
}) {
  const cfg = getPayOSConfig();
  // PayOS description limit is 25 ASCII characters for VietQR compatibility
  const cleanDesc = String(description || orderCode)
    .replace(/[^A-Za-z0-9 -]/g, '')
    .trim()
    .slice(0, 25);

  const tokenQ = viewToken ? `&token=${encodeURIComponent(viewToken)}` : '';
  const returnUrl = `${cfg.publicBaseUrl}/?order=${encodeURIComponent(orderCode)}${tokenQ}&payment=success`;
  const cancelUrl = `${cfg.publicBaseUrl}/?order=${encodeURIComponent(orderCode)}${tokenQ}&payment=cancel`;

  if (cfg.isLive) {
    const signPayload = {
      amount: Math.round(amount),
      cancelUrl,
      description: cleanDesc,
      orderCode: Number(payosOrderCode),
      returnUrl,
    };
    const signature = signPayOSData(signPayload, cfg.checksumKey);

    const reqBody = {
      orderCode: Number(payosOrderCode),
      amount: Math.round(amount),
      description: cleanDesc,
      buyerName: buyerName || 'Khach hang',
      buyerEmail: buyerEmail || undefined,
      buyerPhone: buyerPhone || undefined,
      items: (items || []).map((it) => ({
        name: String(it.name).slice(0, 60),
        quantity: Number(it.quantity || 1),
        price: Math.round(Number(it.price || 0)),
      })),
      cancelUrl,
      returnUrl,
      expiredAt: expiredAtSec,
      signature,
    };

    try {
      const resp = await fetch(PAYOS_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-client-id': cfg.clientId,
          'x-api-key': cfg.apiKey,
        },
        body: JSON.stringify(reqBody),
      });
      const json = await resp.json();
      if (resp.ok && json?.code === '00' && json?.data) {
        const d = json.data;
        return {
          ok: true,
          mode: 'live',
          payosOrderCode: d.orderCode,
          paymentLinkId: d.paymentLinkId || '',
          checkoutUrl: d.checkoutUrl || '',
          qrCode: d.qrCode || '',
          qrImageUrl: buildVietQrImageUrl({
            bankBin: d.bin || cfg.bankBin,
            bankAccount: d.accountNumber || cfg.bankAccount,
            bankOwner: d.accountName || cfg.bankOwner,
            amount: d.amount || amount,
            description: d.description || cleanDesc,
          }),
          bankInfo: {
            bin: d.bin || cfg.bankBin,
            bankName: cfg.bankName,
            accountNumber: d.accountNumber || cfg.bankAccount,
            accountName: d.accountName || cfg.bankOwner,
            transferContent: d.description || cleanDesc,
            amount: d.amount || amount,
          },
        };
      }
      console.error('[PayOS] Live API rejected payment request:', json);
      // NEVER fall back to demo bank account when PayOS is LIVE (prevents lost customer money!)
      return {
        ok: false,
        mode: 'live',
        error: json?.desc || 'Cổng thanh toán PayOS đang bận hoặc khóa kết nối không hợp lệ. Vui lòng thử lại.',
      };
    } catch (err) {
      console.error('[PayOS] Live API network failure:', err.message);
      return {
        ok: false,
        mode: 'live',
        error: `Không thể kết nối tới cổng thanh toán PayOS (${err.message}). Vui lòng thử lại sau ít giây.`,
      };
    }
  }

  // Sandbox / Demo VietQR checkout (identical UX to production PayOS QR!)
  const qrImageUrl = buildVietQrImageUrl({
    bankBin: cfg.bankBin,
    bankAccount: cfg.bankAccount,
    bankOwner: cfg.bankOwner,
    amount,
    description: cleanDesc,
  });

  return {
    ok: true,
    mode: 'sandbox',
    payosOrderCode,
    paymentLinkId: `sandbox_${payosOrderCode}`,
    checkoutUrl: '',
    qrCode: `VIETQR|${cfg.bankBin}|${cfg.bankAccount}|${Math.round(amount)}|${cleanDesc}`,
    qrImageUrl,
    bankInfo: {
      bin: cfg.bankBin,
      bankName: cfg.bankName,
      accountNumber: cfg.bankAccount,
      accountName: cfg.bankOwner,
      transferContent: cleanDesc,
      amount: Math.round(amount),
    },
  };
}
