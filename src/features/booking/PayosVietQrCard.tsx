import { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { AlertTriangle, Check, Clock, Download, Image as ImageIcon, Lightbulb, Lock, X, Zap } from 'lucide-react';
import {
  canvasToJpegBlob,
  saveImageBlobToPhotos,
  type PreparedJpegPhoto,
} from '@/utils/saveImageToPhotos';
import type { BookingOrder, PayOSPaymentInfo } from '@/types/venue';

interface PayosVietQrCardProps {
  order: BookingOrder;
  payment: PayOSPaymentInfo;
  remainingTimer: string;
  remainingMs: number;
  cancelling: boolean;
  simulating: boolean;
  onCancel: () => void;
  onSimulatePaid: () => void;
}

const FULL_BANK_NAMES: Record<string, { full: string; short: string }> = {
  '970422': { full: 'Ngân hàng TMCP Quân đội', short: 'MB' },
  '970436': { full: 'Ngân hàng TMCP Ngoại thương Việt Nam', short: 'VCB' },
  '970407': { full: 'Ngân hàng TMCP Kỹ thương Việt Nam', short: 'TCB' },
  '970415': { full: 'Ngân hàng TMCP Công thương Việt Nam', short: 'ICB' },
  '970418': { full: 'Ngân hàng TMCP Đầu tư và Phát triển VN', short: 'BIDV' },
  '970416': { full: 'Ngân hàng TMCP Á Châu', short: 'ACB' },
  '970432': { full: 'Ngân hàng TMCP Việt Nam Thịnh Vượng', short: 'VPBank' },
  '970423': { full: 'Ngân hàng TMCP Tiên Phong', short: 'TPBank' },
  '970403': { full: 'Ngân hàng TMCP Sài Gòn Thương Tín', short: 'STB' },
  '970441': { full: 'Ngân hàng TMCP Quốc tế Việt Nam', short: 'VIB' },
};

function formatCommas(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

/** Crisp crimson VietQR "V" ribbon emblem used in header & centered inside Level-H QR */
function VietQrMarkSvg({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 30" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="vqr-red" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#EF2B2D" />
          <stop offset="100%" stopColor="#B81118" />
        </linearGradient>
      </defs>
      <path
        d="M3.2 4.6C2.3 2.7 3.7 0.8 5.8 0.8h4.9c1.3 0 2.5.8 3.1 2l4.2 9.4 4.2-9.4c.6-1.2 1.8-2 3.1-2h4.9c2.1 0 3.5 1.9 2.6 3.8L21.3 27.2c-1.1 2.4-4.5 2.4-5.6 0L3.2 4.6z"
        fill="url(#vqr-red)"
      />
      <path
        d="M14.2 21.8l4.1-9.2 4.1 9.2-2.6 5.5c-.6 1.2-2.4 1.2-3 0l-2.6-5.5z"
        fill="#FFFFFF"
        fillOpacity="0.22"
      />
    </svg>
  );
}

/** Official-style VietQR wordmark above the QR frame */
function VietQrWordmark() {
  return (
    <div className="inline-flex items-center gap-0.5 select-none" aria-label="VietQR">
      <VietQrMarkSvg className="w-8 h-7 -mr-0.5" />
      <span className="text-[22px] font-black tracking-tight leading-none text-[#DC1F26]">IET</span>
      <span className="text-[22px] font-black tracking-tight leading-none text-[#1A3673]">QR</span>
    </div>
  );
}

/** MB Bank 8-point star emblem (rendered for BIN 970422) */
function MbStarSvg({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path
        d="M16 2.5l2.6 8.3 8.5-.4-6.9 5 2.9 8.2-7.1-4.8-7.1 4.8 2.9-8.2-6.9-5 8.5.4z"
        fill="#E51937"
      />
      <circle cx="16" cy="15.5" r="3" fill="#FFFFFF" />
    </svg>
  );
}

/**
 * Official PayOS-inspired VietQR Payment Card:
 * - Pure crisp white card matching official PayOS layout (VietQR header, deep-navy framed
 *   Level-H QR with centered crimson V mark, napas 247 | MB partner strip, and clean copyable
 *   bank details + 1-tap branded VietQR PNG download for mobile banking apps).
 */
export function PayosVietQrCard({
  order,
  payment,
  remainingTimer,
  remainingMs,
  cancelling,
  simulating,
  onCancel,
  onSimulatePaid,
}: PayosVietQrCardProps) {
  const isQrExpired = remainingMs <= 0;
  const isLowTime = remainingMs > 0 && remainingMs <= 60_000;
  const qrWindow = (() => {
    const endMs = payment.expiresAt;
    if (!Number.isFinite(endMs) || endMs <= 0) {
      return { fromTime: '', untilTime: '', dateText: '', minutes: 10, rangeLabel: '', fullLabel: '' };
    }
    const createdParsed = order.createdAt ? Date.parse(order.createdAt) : NaN;
    const rawDiff = Number.isFinite(createdParsed) ? endMs - createdParsed : NaN;
    const startMs =
      Number.isFinite(rawDiff) && rawDiff >= 60_000 && rawDiff <= 30 * 60_000
        ? createdParsed
        : endMs - 10 * 60_000;
    const minutes = Math.max(1, Math.round((endMs - startMs) / 60_000));
    const pad = (n: number) => String(n).padStart(2, '0');
    const s = new Date(startMs);
    const e = new Date(endMs);
    const fromTime = `${pad(s.getHours())}:${pad(s.getMinutes())}`;
    const untilTime = `${pad(e.getHours())}:${pad(e.getMinutes())}`;
    const dateText = `${pad(e.getDate())}/${pad(e.getMonth() + 1)}/${e.getFullYear()}`;
    const rangeLabel = `từ ${fromTime} đến ${untilTime} (${dateText})`;
    const fullLabel = `${minutes} phút: ${rangeLabel}`;
    return { fromTime, untilTime, dateText, minutes, rangeLabel, fullLabel };
  })();
  const [highResQrUrl, setHighResQrUrl] = useState<string>(payment.qrImageUrl || '');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [mobilePhotoPreviewUrl, setMobilePhotoPreviewUrl] = useState<string | null>(null);
  const preparedQrRef = useRef<PreparedJpegPhoto | null>(null);

  // Upgrade raw EMVCo QR string to retina-sharp 520px Level-H QR (30% error recovery -> 100% instant scan with centered V badge)
  useEffect(() => {
    let active = true;
    const raw = (payment.qrCode || '').trim();
    if (!raw || /^https?:\/\//i.test(raw) || raw.startsWith('data:image/')) {
      setHighResQrUrl(payment.qrImageUrl || raw);
      return;
    }
    void QRCode.toDataURL(raw, {
      width: 520,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: { dark: '#000000', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setHighResQrUrl(url);
      })
      .catch(() => {
        if (active) setHighResQrUrl(payment.qrImageUrl || '');
      });
    return () => {
      active = false;
    };
  }, [payment.qrCode, payment.qrImageUrl]);

  const bin = (payment.bankInfo.bin || '970422').trim();
  const bankMeta = FULL_BANK_NAMES[bin];
  const fullBankName = bankMeta?.full ?? payment.bankInfo.bankName;
  const shortBankName = bankMeta?.short ?? 'BANK';
  const isMbBank = bin === '970422';

  const copyText = (val: string, key: string) => {
    void navigator.clipboard?.writeText(val);
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const buildBrandedQrPhoto = useCallback(async (): Promise<PreparedJpegPhoto | null> => {
    if (!highResQrUrl) return null;
    const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = highResQrUrl;
    });
    const W = 680;
    const H = 915;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // White card background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);

    // Header: VietQR
    ctx.textAlign = 'center';
    ctx.font = '900 46px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillStyle = '#DC1F26';
    ctx.fillText('VIET', W / 2 - 42, 74);
    ctx.fillStyle = '#1A3673';
    ctx.fillText('QR', W / 2 + 52, 74);

    // Deep navy QR border frame
    const frameSize = 480;
    const fx = (W - frameSize) / 2;
    const fy = 104;
    ctx.strokeStyle = '#1D3C78';
    ctx.lineWidth = 4;
    ctx.strokeRect(fx, fy, frameSize, frameSize);

    // QR bitmap
    ctx.drawImage(qrImg, fx + 14, fy + 14, frameSize - 28, frameSize - 28);

    // Centered white badge + crisp red V emblem
    const badge = 66;
    const bx = W / 2 - badge / 2;
    const by = fy + frameSize / 2 - badge / 2;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(bx, by, badge, badge);
    ctx.fillStyle = '#DC1F26';
    ctx.beginPath();
    ctx.moveTo(W / 2 - 20, by + 16);
    ctx.lineTo(W / 2 - 9, by + 16);
    ctx.lineTo(W / 2, by + 39);
    ctx.lineTo(W / 2 + 9, by + 16);
    ctx.lineTo(W / 2 + 20, by + 16);
    ctx.lineTo(W / 2 + 4, by + 51);
    ctx.lineTo(W / 2 - 4, by + 51);
    ctx.closePath();
    ctx.fill();

    // Partner strip: napas 247 | MB
    const py = fy + frameSize + 48;
    ctx.font = 'italic 800 28px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillStyle = '#005BAA';
    ctx.textAlign = 'right';
    ctx.fillText('napas', W / 2 - 64, py);
    ctx.fillStyle = '#00AEEF';
    ctx.textAlign = 'left';
    ctx.fillText('247', W / 2 - 58, py);

    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W / 2 + 12, py - 24);
    ctx.lineTo(W / 2 + 12, py + 8);
    ctx.stroke();

    ctx.font = '900 30px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillStyle = '#1A3673';
    ctx.textAlign = 'left';
    ctx.fillText(shortBankName, W / 2 + 34, py);

    // Account Holder, Amount & Transfer Content footer (NO Account Number printed!)
    ctx.textAlign = 'center';
    ctx.fillStyle = '#111827';
    ctx.font = '700 24px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText(payment.bankInfo.accountName, W / 2, py + 58);
    ctx.fillStyle = '#DC1F26';
    ctx.font = '800 32px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText(`${formatCommas(payment.bankInfo.amount)} vnd`, W / 2, py + 104);
    ctx.fillStyle = '#475569';
    ctx.font = '600 20px monospace';
    ctx.fillText(`ND: ${payment.bankInfo.transferContent}`, W / 2, py + 140);

    if (qrWindow.fromTime && qrWindow.untilTime) {
      ctx.fillStyle = '#FEF2F2';
      ctx.fillRect(36, py + 164, W - 72, 74);
      ctx.strokeStyle = '#FECACA';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(36, py + 164, W - 72, 74);
      ctx.fillStyle = '#B91C1C';
      ctx.font = '800 20px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
      ctx.fillText(
        `QR HIỆU LỰC ${qrWindow.minutes} PHÚT: TỪ ${qrWindow.fromTime} ĐẾN ${qrWindow.untilTime} (${qrWindow.dateText})`,
        W / 2,
        py + 195,
      );
      ctx.fillStyle = '#991B1B';
      ctx.font = '600 16px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
      ctx.fillText('QUÁ GIỜ MÃ TỰ HỦY — VUI LÒNG KHÔNG CHUYỂN KHOẢN', W / 2, py + 224);
    }

    return canvasToJpegBlob(canvas, 0.96, `VietQR-MoMang-${order.orderCode}.jpg`);
  }, [
    highResQrUrl,
    shortBankName,
    payment.bankInfo.accountName,
    payment.bankInfo.amount,
    payment.bankInfo.transferContent,
    order.orderCode,
    qrWindow.fromTime,
    qrWindow.untilTime,
    qrWindow.dateText,
    qrWindow.minutes,
  ]);

  // Pre-render branded VietQR JPEG ahead of time so iOS Safari `navigator.share({ files })` runs
  // synchronously inside the click gesture (never losing transient user activation!).
  useEffect(() => {
    let active = true;
    preparedQrRef.current = null;
    if (!highResQrUrl) return;
    void buildBrandedQrPhoto()
      .then((photo) => {
        if (active && photo) {
          preparedQrRef.current = photo;
        }
      })
      .catch(() => {
        // Fallback builds on click if pre-render failed
      });
    return () => {
      active = false;
    };
  }, [highResQrUrl, buildBrandedQrPhoto]);

  // Export clean branded VietQR JPEG straight toward mobile Photos library / Gallery
  const handleDownloadQrPng = async () => {
    if (!highResQrUrl || downloading) return;
    setDownloading(true);
    try {
      const prepared = preparedQrRef.current ?? (await buildBrandedQrPhoto());
      if (!prepared) return;
      preparedQrRef.current = prepared;

      const saved = await saveImageBlobToPhotos({
        blob: prepared.blob,
        dataUrl: prepared.dataUrl,
        file: prepared.file,
        fileName: `VietQR-MoMang-${order.orderCode}.jpg`,
        title: `Mã VietQR Mơ Màng Show — ${order.orderCode}`,
        text: `Quét mã VietQR để thanh toán đơn ${order.orderCode} (${formatCommas(payment.bankInfo.amount)}đ)`,
      });

      if (saved.method === 'preview') {
        setMobilePhotoPreviewUrl(saved.dataUrl);
      } else if (saved.method === 'share') {
        setSaveFeedback('Chọn "Lưu hình ảnh" để lưu thẳng vào thư mục Ảnh');
        window.setTimeout(() => setSaveFeedback(null), 4000);
      } else if (saved.method === 'download') {
        setSaveFeedback('Đã lưu ảnh VietQR (.jpg) vào thư mục Ảnh / Tải về');
        window.setTimeout(() => setSaveFeedback(null), 4000);
      }
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Official Pure-White PayOS VietQR Payment Sheet */}
      <div className="rounded-2xl bg-white text-[#111827] shadow-2xl border border-slate-200/90 overflow-hidden">
        {/* Top Lightbulb Instruction Strip + Live Countdown */}
        <div className="px-4 sm:px-6 py-3 bg-[#F8FAFC] border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[12px] sm:text-[13px] text-slate-700 leading-snug">
            {isQrExpired ? (
              <Lock className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-red-600 shrink-0" />
            ) : (
              <Lightbulb className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-slate-800 shrink-0" />
            )}
            <span>
              {isQrExpired ? (
                <strong className="font-bold text-red-700">
                  Mã VietQR đã hết hạn — Mã đã tự động khóa, vui lòng KHÔNG chuyển khoản!
                </strong>
              ) : (
                <>
                  Mở App Ngân hàng bất kỳ để <strong className="font-bold text-slate-950">quét mã VietQR</strong> bên
                  dưới để thanh toán tự động
                </>
              )}
            </span>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-xs font-bold shrink-0 ${
              isQrExpired
                ? 'bg-red-100 border-red-300 text-red-700'
                : isLowTime
                  ? 'bg-red-50 border-red-400 text-red-700 animate-pulse'
                  : 'bg-amber-50 border-amber-300/80 text-amber-800'
            }`}
          >
            <Clock className={`w-3.5 h-3.5 ${isQrExpired || isLowTime ? 'text-red-600' : 'text-amber-600'}`} />
            {isQrExpired ? 'Hết giờ (00:00)' : remainingTimer}
          </span>
        </div>

        {/* Explicit 10-minute QR Validity Window Strip (From HH:mm -> Until HH:mm) */}
        {!isQrExpired && qrWindow.fromTime && qrWindow.untilTime && (
          <div
            className={`px-4 sm:px-6 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-[12px] ${
              isLowTime
                ? 'bg-red-50 border-red-200 text-red-800'
                : 'bg-amber-50/90 border-amber-200/80 text-amber-950'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold">
              {isLowTime ? (
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
              ) : (
                <Clock className="w-4 h-4 shrink-0 text-amber-700" />
              )}
              <span>
                Mã QR có hiệu lực <strong className="font-extrabold">{qrWindow.minutes} phút</strong>:{' '}
                <strong className="font-extrabold text-red-700">
                  từ {qrWindow.fromTime} đến {qrWindow.untilTime}
                </strong>{' '}
                <span className="text-slate-600 font-medium">({qrWindow.dateText})</span>
              </span>
            </div>
            <span className="text-[11px] font-semibold text-red-700">
              {isLowTime ? 'Còn dưới 1 phút — quá giờ mã tự khóa!' : 'Quá giờ mã tự hủy'}
            </span>
          </div>
        )}

        {/* Main 2-Column PayOS Body (OR Hard-Locked Expired Notice when 00:00) */}
        {isQrExpired ? (
          <div className="p-6 sm:p-8 text-center space-y-4 bg-gradient-to-b from-red-50/50 to-white">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center">
              <Lock className="w-7 h-7" />
            </div>
            <div className="space-y-1.5 max-w-md mx-auto">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                Mã QR thanh toán đã hết hiệu lực
              </h3>
              <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed">
                Hết thời gian {qrWindow.minutes} phút thanh toán
                {qrWindow.fromTime && qrWindow.untilTime
                  ? ` (từ ${qrWindow.fromTime} đến ${qrWindow.untilTime})`
                  : ''}{' '}
                cho đơn <strong className="font-mono text-slate-900">{order.orderCode}</strong>. Mã QR đã tự động vô
                hiệu hóa để tránh chuyển nhầm. Nếu bạn <strong>vừa bấm chuyển tiền trước khi về 00:00</strong>, hãy chờ
                vài giây để hệ thống nhận xác nhận từ ngân hàng.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={cancelling}
                onClick={onCancel}
                className="rounded-xl bg-[#C2410C] hover:bg-[#9A3412] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition cursor-pointer disabled:opacity-50"
              >
                {cancelling ? 'Đang đóng đơn...' : 'Quay lại chọn ghế & tạo mã mới'}
              </button>
            </div>
          </div>
        ) : (
        <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-[240px_1fr] gap-6 items-center">
          {/* LEFT: Iconic Branded VietQR Frame */}
          <div className="flex flex-col items-center">
            <VietQrWordmark />

            {/* Deep-Navy Framed Level-H QR with Centered Crimson V Badge */}
            <div className="mt-2.5 relative p-2 bg-white border-[2px] border-[#1D3C78] rounded-[4px] shadow-sm">
              {highResQrUrl ? (
                <img
                  src={highResQrUrl}
                  alt={`Mã VietQR PayOS ${order.orderCode}`}
                  className="w-[206px] h-[206px] block"
                  style={{ imageRendering: 'pixelated' }}
                />
              ) : (
                <div className="w-[206px] h-[206px] flex items-center justify-center bg-slate-100 text-xs text-slate-500">
                  Đang tạo mã VietQR...
                </div>
              )}

              {/* Center VietQR V Mark (covers <2.5% area, well inside 30% Level-H recovery!) */}
              {highResQrUrl && (
                <div
                  className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-[6px] bg-white flex items-center justify-center shadow-[0_0_0_3px_#FFFFFF]"
                  aria-hidden="true"
                >
                  <VietQrMarkSvg className="w-6 h-5" />
                </div>
              )}
            </div>

            {/* Partner Logos: napas 247 | MB */}
            <div className="mt-3 flex items-center justify-center gap-3 select-none">
              <div className="inline-flex items-baseline gap-0.5 italic font-extrabold tracking-tight leading-none">
                <span className="text-[15px] text-[#005BAA]">napas</span>
                <span className="text-[15px] text-[#00AEEF]">247</span>
              </div>
              <span className="h-5 w-[1px] bg-[#1D3C78]/35" aria-hidden="true" />
              <div className="inline-flex items-center gap-1 leading-none">
                {isMbBank && <MbStarSvg className="w-4 h-4" />}
                <span className="text-[16px] font-black tracking-tight text-[#1A3673]">{shortBankName}</span>
              </div>
            </div>

            {/* 1-Tap Save Branded VietQR JPEG directly to Customer Photos Library */}
            <button
              type="button"
              disabled={!highResQrUrl || downloading}
              onClick={() => void handleDownloadQrPng()}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[#1D3C78]/25 bg-[#EFF6FF] hover:bg-[#DBEAFE] px-3.5 py-2 text-[12px] font-bold text-[#1D3C78] transition cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-[#1D3C78]" />
              <span>{downloading ? 'Đang tạo ảnh QR...' : 'Lưu mã VietQR vào Ảnh'}</span>
            </button>
            {saveFeedback && (
              <p className="mt-1.5 max-w-[230px] text-center text-[11px] font-medium text-emerald-700 leading-snug">
                {saveFeedback}
              </p>
            )}
          </div>

          {/* RIGHT: Clean Official PayOS Bank Transfer Details */}
          <div className="space-y-3.5 text-[13px]">
            {/* Bank Header */}
            <div className="flex items-center gap-3 pb-1">
              <div className="w-10 h-10 rounded-full bg-[#142B8A] flex items-center justify-center shrink-0 shadow-sm">
                {isMbBank ? (
                  <MbStarSvg className="w-6 h-6" />
                ) : (
                  <span className="text-[11px] font-black text-white">{shortBankName.slice(0, 3)}</span>
                )}
              </div>
              <div className="min-w-0">
                <div className="text-[12px] text-slate-500 leading-tight">Ngân hàng</div>
                <div className="text-[14px] font-bold text-slate-950 leading-snug">{fullBankName}</div>
              </div>
            </div>

            {/* Account Holder */}
            <div>
              <div className="text-[12px] text-slate-500 leading-tight">Chủ tài khoản:</div>
              <div className="mt-0.5 text-[13.5px] font-bold text-slate-950 uppercase tracking-[0.01em]">
                {payment.bankInfo.accountName}
              </div>
            </div>

            {/* Amount + Copy */}
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[12px] text-slate-500 leading-tight">Số tiền:</div>
                <div className="mt-0.5 text-[15px] font-extrabold text-slate-950 tabular-nums">
                  {formatCommas(payment.bankInfo.amount)} vnd
                </div>
                {order.discount > 0 && (
                  <div className="mt-0.5 text-[11px] font-semibold text-emerald-700">
                    Đã trừ ưu đãi {order.voucherCode ? `${order.voucherCode} ` : ''}(-{formatCommas(order.discount)} vnd)
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => copyText(String(payment.bankInfo.amount), 'amt')}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-[12px] font-semibold transition cursor-pointer inline-flex items-center gap-1 ${
                  copiedKey === 'amt'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#E6F4EE] hover:bg-[#D5ECE1] text-[#137333]'
                }`}
              >
                {copiedKey === 'amt' ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> Đã chép
                  </>
                ) : (
                  'Sao chép'
                )}
              </button>
            </div>

            {/* Transfer Content + Copy */}
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[12px] text-slate-500 leading-tight">Nội dung:</div>
                <div className="mt-0.5 font-mono text-[14px] font-bold text-slate-950 break-all">
                  {payment.bankInfo.transferContent}
                </div>
              </div>
              <button
                type="button"
                onClick={() => copyText(payment.bankInfo.transferContent, 'desc')}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-[12px] font-semibold transition cursor-pointer inline-flex items-center gap-1 ${
                  copiedKey === 'desc'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#E6F4EE] hover:bg-[#D5ECE1] text-[#137333]'
                }`}
              >
                {copiedKey === 'desc' ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> Đã chép
                  </>
                ) : (
                  'Sao chép'
                )}
              </button>
            </div>

            {/* Exact Amount & Validity Window Note */}
            <div className="pt-2 border-t border-slate-100 text-[12px] text-slate-600 leading-relaxed">
              Quét trực tiếp mã VietQR bằng App Ngân hàng — giữ nguyên số tiền{' '}
              <strong className="font-bold text-slate-950">{formatCommas(payment.bankInfo.amount)}đ</strong> và nội
              dung chuyển khoản.
              {qrWindow.fromTime && qrWindow.untilTime && (
                <div className="mt-1.5 rounded-lg bg-amber-50 border border-amber-200/80 px-2.5 py-1.5 text-[11.5px] font-semibold text-amber-900">
                  Hiệu lực <strong className="text-red-700">{qrWindow.minutes} phút</strong>:{' '}
                  <strong className="text-red-700">
                    từ {qrWindow.fromTime} đến {qrWindow.untilTime}
                  </strong>{' '}
                  ({qrWindow.dateText}). Quá giờ mã tự động hủy.
                </div>
              )}
            </div>
          </div>
        </div>
        )}

        {/* Clean Bottom Action Bar inside the Card (Trang PayOS link hidden so VA STK stays private) */}
        <div className="px-4 sm:px-6 py-3 bg-[#F8FAFC] border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            disabled={cancelling}
            onClick={onCancel}
            className="rounded-lg border border-slate-300 bg-white hover:bg-slate-100 px-4 py-1.5 text-[12.5px] font-semibold text-slate-700 transition cursor-pointer disabled:opacity-50"
          >
            {cancelling ? 'Đang hủy...' : isQrExpired ? 'Đóng & chọn lại ghế' : 'Hủy'}
          </button>

          <div className="flex items-center gap-1.5 text-[11.5px] text-slate-500">
            <span className={`w-2 h-2 rounded-full animate-pulse ${isQrExpired ? 'bg-amber-500' : 'bg-emerald-500'}`} />
            <span>
              {isQrExpired
                ? 'Đang kiểm tra giao dịch chuyển trước giờ hết hạn...'
                : 'Tự động xuất vé sau 3–10 giây khi nhận tiền'}
            </span>
          </div>
        </div>
      </div>

      {/* Dev/Sandbox Simulation Button (hidden automatically in LIVE PayOS mode) */}
      {payment.allowSimulation && (
        <button
          type="button"
          disabled={simulating}
          onClick={onSimulatePaid}
          className="gold-cta w-full py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Zap className="w-4 h-4" />
          {simulating ? 'Đang xử lý Webhook PayOS...' : 'Mô phỏng PayOS báo đã thanh toán (Test tự động)'}
        </button>
      )}

      {/* Fallback Long-Press Save-to-Photos Lightbox for iOS / Zalo / Facebook WebViews */}
      {mobilePhotoPreviewUrl && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
          onClick={() => setMobilePhotoPreviewUrl(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white p-4 text-center shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1D3C78]">
                <ImageIcon className="w-4 h-4" /> Lưu ảnh mã VietQR vào Thư viện Ảnh
              </div>
              <button
                type="button"
                onClick={() => setMobilePhotoPreviewUrl(null)}
                aria-label="Đóng"
                className="p-1.5 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11.5px] font-semibold text-amber-900 leading-snug">
              Nhấn giữ trực tiếp vào ảnh mã VietQR bên dưới → chọn{' '}
              <strong>&quot;Lưu vào Ảnh&quot; (Save to Photos)</strong> để mở App Ngân hàng quét ngay.
            </div>
            <img
              src={mobilePhotoPreviewUrl}
              alt={`Ảnh VietQR ${order.orderCode}`}
              className="mx-auto max-h-[62dvh] w-auto rounded-xl border border-slate-200 shadow-sm"
            />
            <button
              type="button"
              onClick={() => setMobilePhotoPreviewUrl(null)}
              className="w-full rounded-xl bg-[#1D3C78] py-2.5 text-xs font-bold text-white cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
